import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/learning_demo_data.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';

const _feedKinds = ['NEWS', 'CURRENT_AFFAIRS', 'GK'];

/// News, current affairs and GK from `GET /feed`, plus blogs from `GET /blogs`.
class FeedScreen extends ConsumerStatefulWidget {
  const FeedScreen({super.key});

  @override
  ConsumerState<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends ConsumerState<FeedScreen> {
  int _tab = 0;
  final Map<int, List<Map<String, dynamic>>> _items = {};
  final Set<String> _liked = {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(() => _load(0));
  }

  List<Map<String, dynamic>> _demoItems(int tab) => switch (tab) {
        0 => [
              for (final n in LearningDemoData.news)
                {
                  'category': n['tag'],
                  'title': {'en': n['title']},
                },
            ],
        1 => [
              for (final c in LearningDemoData.currentAffairs)
                {
                  'category': c['category'],
                  'title': {'en': c['title']},
                },
            ],
        2 => [
              {
                'category': 'Kerala',
                'isHighlight': true,
                'title': {
                  'en': 'The Periyar is the longest river in Kerala.',
                  'ml': 'കേരളത്തിലെ ഏറ്റവും നീളമുള്ള നദി പെരിയാറാണ്.',
                },
              },
            ],
        _ => [
              for (final b in PresentationData.blogs)
                Map<String, dynamic>.from(b),
            ],
      };

  Future<void> _load(int tab) async {
    setState(() {
      _tab = tab;
      _error = null;
      _loading = !_items.containsKey(tab);
    });
    if (ref.read(sessionProvider).isDemo) {
      setState(() {
        _items[tab] = _demoItems(tab);
        _loading = false;
      });
      return;
    }
    try {
      final api = ref.read(apiClientProvider);
      final res = tab < _feedKinds.length
          ? await api.get('/feed', query: {'kind': _feedKinds[tab]})
          : await api.get('/blogs');
      final data = res['data'] as Map?;
      final items = ((data?['items'] as List?) ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (tab == 3) {
        final likes = await api.getList('/blogs/me/likes');
        _liked
          ..clear()
          ..addAll(likes.map((id) => id.toString()));
      }
      if (!mounted) return;
      setState(() {
        _items[tab] = items;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load this.', 'ഇത് ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  Future<void> _toggleLike(Map<String, dynamic> blog) async {
    final id = blog['id'].toString();
    final wasLiked = _liked.contains(id);
    final counts = Map<String, dynamic>.from(blog['_count'] as Map? ?? {});
    final before = (counts['likes'] as num?)?.toInt() ?? 0;
    void apply(bool liked, int count) {
      setState(() {
        liked ? _liked.add(id) : _liked.remove(id);
        blog['_count'] = {...counts, 'likes': count};
      });
    }

    apply(!wasLiked, before + (wasLiked ? -1 : 1));
    if (ref.read(sessionProvider).isDemo) return;
    try {
      final api = ref.read(apiClientProvider);
      if (wasLiked) {
        await api.delete('/blogs/$id/like');
      } else {
        await api.put('/blogs/$id/like');
      }
    } catch (_) {
      if (mounted) apply(wasLiked, before);
    }
  }

  void _openComments(Map<String, dynamic> blog) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: VmColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (_) => _CommentsSheet(
        blogId: blog['id'].toString(),
        onAdded: () => setState(() {
          final counts = Map<String, dynamic>.from(blog['_count'] as Map? ?? {});
          counts['comments'] = ((counts['comments'] as num?)?.toInt() ?? 0) + 1;
          blog['_count'] = counts;
        }),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    final items = _items[_tab] ?? const <Map<String, dynamic>>[];
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Today', 'ഇന്ന്'))),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: VmPillTabs(
              labels: [
                s.t('News', 'വാർത്ത'),
                s.t('Current affairs', 'സമകാലികം'),
                s.t('GK', 'പൊതുവിജ്ഞാനം'),
                s.t('Blogs', 'ബ്ലോഗുകൾ'),
              ],
              selected: _tab,
              onSelected: _load,
            ),
          ),
          Expanded(
            child: AsyncStateView(
              loading: _loading,
              error: _error,
              onRetry: () => _load(_tab),
              isEmpty: items.isEmpty,
              emptyTitle: s.t('Nothing here yet', 'ഇതുവരെ ഒന്നുമില്ല'),
              emptyMessage: s.t(
                'New items will appear here once they are published.',
                'പ്രസിദ്ധീകരിക്കുമ്പോൾ ഇവിടെ കാണാം.',
              ),
              child: RefreshIndicator(
                onRefresh: () => _load(_tab),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                  children: [
                    if (isDemo) const DemoBanner(),
                    for (final (i, item) in items.indexed)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: VmReveal(index: i, child: _tab == 3
                            ? _BlogCard(
                                blog: item,
                                liked: _liked.contains(item['id'].toString()),
                                strings: s,
                                onLike: item['id'] == null
                                    ? null
                                    : () => _toggleLike(item),
                                onComments: isDemo || item['id'] == null
                                    ? null
                                    : () => _openComments(item),
                              )
                            : _FeedCard(item: item, strings: s)),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FeedCard extends StatelessWidget {
  const _FeedCard({required this.item, required this.strings});
  final Map<String, dynamic> item;
  final AppStrings strings;

  @override
  Widget build(BuildContext context) {
    final highlight = item['isHighlight'] == true;
    final summary = vmLocalized(item['summary'], ml: strings.ml);
    final source = item['sourceName']?.toString();
    final url = item['sourceUrl']?.toString();
    final fg = highlight ? VmColors.paper : VmColors.ink;
    final muted = highlight ? VmColors.onNavyMuted : VmColors.muted;
    final category = (item['category'] ?? '').toString();
    return VmCard(
      radius: 16,
      gradient: highlight ? VmColors.heroGradient : null,
      borderColor: highlight ? null : VmColors.line,
      shadow: highlight ? VmShadows.glow : null,
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (category.isNotEmpty)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: highlight
                    ? Colors.white.withValues(alpha: 0.14)
                    : VmColors.brandSoft,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                category,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: highlight ? VmColors.cyan : VmColors.tealText,
                ),
              ),
            ),
          const SizedBox(height: 10),
          Text(
            vmLocalized(item['title'], ml: strings.ml),
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              height: 1.35,
              color: fg,
            ),
          ),
          if (summary.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              summary,
              style: TextStyle(fontSize: 13, height: 1.45, color: muted),
            ),
          ],
          if (source != null && source.isNotEmpty) ...[
            const SizedBox(height: 8),
            SelectableText(
              url == null || url.isEmpty ? source : '$source · $url',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: muted,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _BlogCard extends StatelessWidget {
  const _BlogCard({
    required this.blog,
    required this.liked,
    required this.strings,
    required this.onLike,
    required this.onComments,
  });

  final Map<String, dynamic> blog;
  final bool liked;
  final AppStrings strings;
  final VoidCallback? onLike;
  final VoidCallback? onComments;

  @override
  Widget build(BuildContext context) {
    final s = strings;
    final counts = blog['_count'] as Map?;
    final excerpt = vmLocalized(blog['excerpt'], ml: s.ml);
    return VmCard(
      radius: 14,
      padding: const EdgeInsets.fromLTRB(14, 14, 6, 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            vmLocalized(blog['title'], ml: s.ml),
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
              height: 1.3,
            ),
          ),
          if (excerpt.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              excerpt,
              style: TextStyle(fontSize: 13, color: VmColors.muted),
            ),
          ],
          Row(
            children: [
              TextButton.icon(
                onPressed: onLike,
                style: TextButton.styleFrom(
                  foregroundColor: VmColors.ink,
                  minimumSize: const Size(48, 44),
                ),
                icon: Icon(
                  liked ? CupertinoIcons.heart_fill : CupertinoIcons.heart,
                  color: VmColors.danger,
                  size: 20,
                ),
                label: Text('${counts?['likes'] ?? 0}'),
              ),
              TextButton.icon(
                onPressed: onComments,
                style: TextButton.styleFrom(
                  foregroundColor: VmColors.ink,
                  minimumSize: const Size(48, 44),
                ),
                icon: const Icon(CupertinoIcons.chat_bubble, size: 20),
                label: Text(
                  s.t(
                    '${counts?['comments'] ?? 0} comments',
                    '${counts?['comments'] ?? 0} കമന്റുകൾ',
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _CommentsSheet extends ConsumerStatefulWidget {
  const _CommentsSheet({required this.blogId, required this.onAdded});
  final String blogId;
  final VoidCallback onAdded;

  @override
  ConsumerState<_CommentsSheet> createState() => _CommentsSheetState();
}

class _CommentsSheetState extends ConsumerState<_CommentsSheet> {
  final _controller = TextEditingController();
  List<Map<String, dynamic>> _comments = const [];
  bool _loading = true;
  bool _sending = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final rows = await ref
          .read(apiClientProvider)
          .getList('/blogs/${widget.blogId}/comments');
      if (!mounted) return;
      setState(() {
        _comments = rows.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load comments.', 'കമന്റുകൾ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  Future<void> _send() async {
    final body = _controller.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).post(
        '/blogs/${widget.blogId}/comments',
        data: {'body': body},
      );
      if (!mounted) return;
      _controller.clear();
      widget.onAdded();
      setState(() {
        _comments = [
          Map<String, dynamic>.from(res['data'] as Map),
          ..._comments,
        ];
        _sending = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not post your comment.', 'കമന്റ് പോസ്റ്റ് ചെയ്യാനായില്ല.');
        _sending = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: SizedBox(
          height: MediaQuery.of(context).size.height * 0.6,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 8),
                child: Text(
                  s.t('Comments', 'കമന്റുകൾ'),
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              Expanded(
                child: AsyncStateView(
                  loading: _loading,
                  isEmpty: _comments.isEmpty,
                  emptyTitle: s.t('No comments yet', 'കമന്റുകളില്ല'),
                  emptyMessage: s.t('Be the first to comment.', 'ആദ്യം കമന്റ് ചെയ്യൂ.'),
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    itemCount: _comments.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (_, i) {
                      final c = _comments[i];
                      return VmCard(
                        radius: 14,
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              (c['user'] as Map?)?['displayName']?.toString() ??
                                  s.t('Learner', 'പഠിതാവ്'),
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: VmColors.ink,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              c['body'].toString(),
                              style: TextStyle(
                                fontSize: 14,
                                height: 1.4,
                                color: VmColors.inkSoft,
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
                  child: Text(
                    _error!,
                    style: TextStyle(color: VmColors.danger, fontSize: 13),
                  ),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _controller,
                        maxLength: 1000,
                        buildCounter: (
                          _, {
                          required currentLength,
                          required isFocused,
                          maxLength,
                        }) =>
                            null,
                        decoration: InputDecoration(
                          hintText: s.t('Write a comment', 'കമന്റ് എഴുതുക'),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      tooltip: s.t('Send', 'അയയ്ക്കുക'),
                      style: IconButton.styleFrom(
                        backgroundColor: VmColors.marigold,
                        foregroundColor: VmColors.ink,
                        minimumSize: const Size(48, 48),
                      ),
                      onPressed: _sending ? null : _send,
                      icon: const Icon(CupertinoIcons.paperplane),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
