import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

class MockTestsScreen extends ConsumerStatefulWidget {
  const MockTestsScreen({super.key});

  @override
  ConsumerState<MockTestsScreen> createState() => _MockTestsScreenState();
}

class _MockTestsScreenState extends ConsumerState<MockTestsScreen> {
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
        _items = demoRepository.mockTests();
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/mock-tests');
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
        _error = 'Unable to load mock tests.';
        _loading = false;
      });
    }
  }

  String _titleOf(dynamic value) {
    if (value is Map) return (value['en'] ?? value.values.first ?? '').toString();
    return value?.toString() ?? 'Mock test';
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Mock tests')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: AsyncStateView(
          loading: _loading,
          error: _error,
          onRetry: _load,
          isEmpty: !_loading && _error == null && _items.isEmpty,
          emptyTitle: 'No mock tests yet',
          emptyMessage: 'Published mocks will appear here.',
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              if (session.isDemo) const DemoBanner(),
              Text(
                'Exam-day rehearsal',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              const SizedBox(height: 8),
              Text(
                'Start a timed mock. Scoring runs on the server.',
                style: Theme.of(context).textTheme.bodyLarge,
              ),
              const SizedBox(height: 16),
              ..._items.map((item) {
                final id = item['id']?.toString() ?? '';
                final duration = item['durationSec'] as int? ?? 0;
                final mins = (duration / 60).round();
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
                        Wrap(
                          spacing: 8,
                          children: [
                            if (item['isPremium'] == true)
                              const VmChip('Premium', accent: true),
                            VmChip('$mins min'),
                            VmChip('${item['totalMarks'] ?? '—'} marks'),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          _titleOf(item['title']),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 16,
                            color: VmColors.ink,
                          ),
                        ),
                        const SizedBox(height: 10),
                        FilledButton(
                          onPressed: id.isEmpty
                              ? null
                              : () => context.push('/mock-test/$id'),
                          child: Text(
                            session.isDemo
                                ? 'View (live attempt needs sign-in)'
                                : 'Open instructions',
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }
}
