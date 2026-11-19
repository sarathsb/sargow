import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../application/plan_features.dart';

class PremiumScreen extends ConsumerStatefulWidget {
  const PremiumScreen({super.key});

  @override
  ConsumerState<PremiumScreen> createState() => _PremiumScreenState();
}

class _PremiumScreenState extends ConsumerState<PremiumScreen> {
  List<Map<String, dynamic>> _plans = const [];
  Map<String, dynamic>? _mine;
  bool _loading = true;
  String? _error;
  String? _message;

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
        _plans = demoRepository.subscriptionPlans();
        _mine = {
          'status': 'ACTIVE',
          'plan': {'code': 'PREMIUM_MONTHLY', 'name': {'en': 'Premium Monthly'}},
        };
        _loading = false;
      });
      return;
    }
    try {
      final api = ref.read(apiClientProvider);
      final plansRes = await api.get('/subscription/plans');
      final mineRes = await api.get('/subscription');
      final plansData = plansRes['data'];
      final planList = plansData is List
          ? plansData
          : ((plansData as Map?)?['items'] as List? ?? []);
      setState(() {
        _plans = planList
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _mine = mineRes['data'] == null
            ? null
            : Map<String, dynamic>.from(mineRes['data'] as Map);
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Unable to load plans.';
        _loading = false;
      });
    }
  }

  Future<void> _subscribe(String planCode) async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() => _message = 'Demo mode — checkout is disabled.');
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).post(
        '/subscription/create',
        data: {'planCode': planCode},
      );
      final data = Map<String, dynamic>.from(res['data'] as Map? ?? {});
      setState(() {
        _message =
            'Checkout created${data['providerOrderId'] != null ? ': ${data['providerOrderId']}' : ''}. Complete payment in Razorpay when keys are configured.';
      });
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not start checkout.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final strings = ref.watch(appStringsProvider);
    String titleOf(dynamic value) =>
        localizedText(value, strings, fallback: 'Plan');
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Premium')),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _plans.isEmpty,
        emptyTitle: 'No plans published',
        emptyMessage: 'Ask an admin to seed subscription plans.',
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (session.isDemo) const DemoBanner(),
            Text(
              'Unlock mocks & premium notes',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 8),
            if (_mine != null)
              VmChip(
                'Current: ${titleOf((_mine?['plan'] as Map?)?['name'] ?? _mine?['status'])}',
              ),
            if (_message != null) ...[
              const SizedBox(height: 10),
              VmChip(_message!, accent: true),
            ],
            const SizedBox(height: 16),
            ..._plans.map((plan) {
              final code = plan['code']?.toString() ?? '';
              final pricePaise = plan['priceInPaise'] as num? ??
                  plan['priceInr'] as num? ??
                  0;
              final price = pricePaise > 1000
                  ? (pricePaise / 100).round()
                  : pricePaise.round();
              final features = planFeatureLabels(plan['features'], strings);
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: VmColors.line),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        titleOf(plan['name']),
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 18,
                          color: VmColors.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        price == 0 ? 'Free' : '₹$price',
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                      const SizedBox(height: 8),
                      ...features.map(
                        (f) => Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Text('• $f'),
                        ),
                      ),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: code.isEmpty || code == 'FREE'
                            ? null
                            : () => _subscribe(code),
                        child: Text(code == 'FREE' ? 'Current free tier' : 'Subscribe'),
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
