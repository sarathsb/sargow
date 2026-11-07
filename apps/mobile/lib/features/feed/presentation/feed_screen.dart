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

/// News, current affairs, GK and blogs. Only blogs have an API today; the others
/// (FR-NEWS, FR-CA, FR-GK) show sample data in demo mode and a notice otherwise.
class FeedScreen extends ConsumerStatefulWidget {
  const FeedScreen({super.key});

  @override
  ConsumerState<FeedScreen> createState() => _FeedScreenState();
}

class _FeedScreenState extends ConsumerState<FeedScreen> {
  int _tab = 0;
  List<Map<String, dynamic>> _blogs = const [];
  bool _blogsLoading = false;
  bool _blogsLoaded = false;
  String? _blogsError;
  final Set<int> _demoLiked = {};

  Future<void> _loadBlogs() async {
    setState(() {
      _blogsLoading = true;
      _blogsError = null;
    });
    if (ref.read(sessionProvider).isDemo) {
      setState(() {
        _blogs = PresentationData.blogs
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _blogsLoading = false;
        _blogsLoaded = true;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/blogs');
      final data = res['data'] as Map?;
      if (!mounted) return;
      setState(() {
        _blogs = ((data?['items'] as List?) ?? const [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _blogsLoading = false;
        _blogsLoaded = true;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _blogsError = ref
            .read(appStringsProvider)
            .t('Could not load blogs.', 'ബ്ലോഗുകൾ ലോഡ് ചെയ്യാനായില്ല.');
        _blogsLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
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
              onSelected: (i) {
                setState(() => _tab = i);
                if (i == 3 && !_blogsLoaded) _loadBlogs();
              },
            ),
          ),
          Expanded(
            child: switch (_tab) {
              0 => _demoOrSoon(isDemo, s, _newsList(s), Icons.newspaper_outlined,
                  s.t('News is coming soon', 'വാർത്തകൾ ഉടൻ വരുന്നു'),
                  s.t('World, Kerala and education headlines from licensed sources.',
                      'ലോകം, കേരളം, വിദ്യാഭ്യാസ വാർത്തകൾ.')),
              1 => _demoOrSoon(isDemo, s, _caList(), Icons.today_outlined,
                  s.t('Current affairs are coming soon', 'സമകാലികം ഉടൻ വരുന്നു'),
                  s.t('Daily updates with a quiz, tagged to your exams.',
                      'ക്വിസോടു കൂടിയ ദിവസേനയുള്ള അപ്ഡേറ്റുകൾ.')),
              2 => _demoOrSoon(isDemo, s, _gkList(s), Icons.lightbulb_outline,
                  s.t('General knowledge is coming soon', 'പൊതുവിജ്ഞാനം ഉടൻ വരുന്നു'),
                  s.t('Facts by topic, with a fact of the day and quizzes.',
                      'വിഷയം തിരിച്ചുള്ള വസ്തുതകളും ക്വിസുകളും.')),
              _ => _blogsTab(s, isDemo),
            },
          ),
        ],
      ),
    );
  }

  Widget _demoOrSoon(
    bool isDemo,
    AppStrings s,
    List<Widget> children,
    IconData icon,
    String title,
    String message,
  ) {
    if (!isDemo) {
      return Center(
        child: VmComingSoon(icon: icon, title: title, message: message),
      );
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
      children: [const DemoBanner(), ...children],
    );
  }

  List<Widget> _newsList(AppStrings s) => [
        for (final n in LearningDemoData.news)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: VmCard(
              radius: 16,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    n['tag']!,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                      color: VmColors.teal,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    n['title']!,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: VmColors.navy,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ];

  List<Widget> _caList() => [
        for (final c in LearningDemoData.currentAffairs)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: VmCard(
              radius: 16,
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  VmChip(c['category']!),
                  const SizedBox(height: 6),
                  Text(
                    c['title']!,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: VmColors.navy,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ];

  List<Widget> _gkList(AppStrings s) => [
        VmCard(
          color: VmColors.tealTint,
          borderColor: null,
          radius: 20,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.t('FACT OF THE DAY', 'ഇന്നത്തെ വസ്തുത'),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: VmColors.tealText,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                s.t(
                  'The Periyar is the longest river in Kerala.',
                  'കേരളത്തിലെ ഏറ്റവും നീളമുള്ള നദി പെരിയാറാണ്.',
                ),
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(fontSize: 19, height: 1.4),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        for (final g in LearningDemoData.gkCategories)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VmCard(
              radius: 16,
              padding: const EdgeInsets.all(14),
              child: Text(
                g,
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: VmColors.navy,
                ),
              ),
            ),
          ),
      ];

  Widget _blogsTab(AppStrings s, bool isDemo) {
    return AsyncStateView(
      loading: _blogsLoading,
      error: _blogsError,
      onRetry: _loadBlogs,
      isEmpty: _blogs.isEmpty,
      emptyTitle: s.t('No articles yet', 'ലേഖനങ്ങൾ ഇല്ല'),
      emptyMessage: s.t('New articles will appear here.', 'പുതിയ ലേഖനങ്ങൾ ഇവിടെ കാണാം.'),
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
        itemCount: _blogs.length,
        separatorBuilder: (_, _) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          final b = _blogs[i];
          final liked = _demoLiked.contains(i);
          return VmCard(
            radius: 18,
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  vmLocalized(b['title'], ml: s.ml),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: VmColors.navy,
                    height: 1.3,
                  ),
                ),
                if (b['excerpt'] != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    vmLocalized(b['excerpt'], ml: s.ml),
                    style: const TextStyle(fontSize: 13, color: VmColors.muted),
                  ),
                ],
                // Likes need the comments/likes API (FR-BLOG-02): demo only.
                if (isDemo)
                  IconButton(
                    tooltip: s.t('Like', 'ലൈക്ക്'),
                    onPressed: () => setState(() {
                      liked ? _demoLiked.remove(i) : _demoLiked.add(i);
                    }),
                    icon: Icon(
                      liked ? Icons.favorite : Icons.favorite_border,
                      color: VmColors.danger,
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}
