import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

class BlogsScreen extends ConsumerStatefulWidget {
  const BlogsScreen({super.key});

  @override
  ConsumerState<BlogsScreen> createState() => _BlogsScreenState();
}

class _BlogsScreenState extends ConsumerState<BlogsScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    if (session.isDemo) {
      setState(() {
        _items = PresentationData.blogs
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _presentation = true;
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/blogs');
      final data = res['data'] as Map<String, dynamic>?;
      final items = ((data?['items'] as List?) ?? [])
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (!mounted) return;
      setState(() {
        _items = items;
        _presentation = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _items = const [];
        _presentation = false;
        _loading = false;
        _error = 'Could not load blogs.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Blogs')),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _items.isEmpty,
        emptyTitle: 'No blogs yet',
        emptyMessage: 'Published articles will appear here.',
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (_presentation) const DemoBanner(),
            VmChip(
              _presentation ? 'Demo · sample posts' : 'Editorial feed',
              accent: _presentation,
            ),
            const SizedBox(height: 12),
            Text(
              'Guidance that travels with you',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 16),
            ..._items.map((item) {
              final title =
                  ((item['title'] as Map?)?['en'] ?? 'Article').toString();
              final excerpt =
                  (item['excerpt'] ?? 'Read the full article in-app.').toString();
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                    boxShadow: VmShadows.card,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 17,
                          color: VmColors.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        excerpt,
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}
