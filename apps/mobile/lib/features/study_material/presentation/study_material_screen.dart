import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ui/motion.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

class StudyMaterialScreen extends ConsumerStatefulWidget {
  const StudyMaterialScreen({super.key, this.isHome = false});

  final bool isHome;

  @override
  ConsumerState<StudyMaterialScreen> createState() =>
      _StudyMaterialScreenState();
}

class _StudyMaterialScreenState extends ConsumerState<StudyMaterialScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _items = demoRepository.studyMaterials();
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/study-materials');
      final data = res['data'] as Map<String, dynamic>?;
      final items = ((data?['items'] as List?) ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Unable to load study materials.';
        _loading = false;
      });
    }
  }

  String _titleOf(dynamic value) {
    if (value is Map) {
      return (value['en'] ?? value.values.first ?? '').toString();
    }
    return value?.toString() ?? 'Material';
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(widget.isHome ? 'Sargow' : 'Study'),
        actions: [
          IconButton(
            onPressed: () => context.push('/blogs'),
            icon: const Icon(CupertinoIcons.doc_text),
          ),
          IconButton(
            onPressed: () => context.push('/bookmarks'),
            icon: const Icon(CupertinoIcons.bookmark),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: AsyncStateView(
          loading: _loading,
          error: _error,
          onRetry: _load,
          isEmpty: !_loading && _error == null && _items.isEmpty,
          emptyTitle: 'No materials published',
          emptyMessage: 'Check back after content is published.',
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              if (session.isDemo) const DemoBanner(),
              Text(
                'Study library',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const SizedBox(height: 8),
              Text(
                'Open a note or PDF. Bookmark from the detail screen.',
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              const SizedBox(height: 16),
              ...vmStagger(_items.map((item) {
                final id = item['id']?.toString() ?? '';
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: VmActionTile(
                    icon: CupertinoIcons.book,
                    title: _titleOf(item['title']),
                    subtitle:
                        '${item['materialType'] ?? item['tag'] ?? 'NOTES'}${item['isPremium'] == true ? ' · Premium' : ''}',
                    onTap: () {
                      if (id.isNotEmpty) context.push('/materials/$id');
                    },
                  ),
                );
              })),
            ],
          ),
        ),
      ),
    );
  }
}
