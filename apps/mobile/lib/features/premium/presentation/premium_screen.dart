import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../live/data/live_api.dart' show apiMessage, rupees, parseTime, dayLabel;
import '../data/billing_api.dart';

import '../../../core/ui/loading.dart';
/// Plans, the learner's current subscription, and checkout: pay once for a
/// fixed period, or set up auto-pay (Razorpay mandate) that renews.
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
  bool _busy = false;
  final _coupon = TextEditingController();

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _coupon.dispose();
    super.dispose();
  }

  String _titleOf(dynamic value) {
    if (value is Map) {
      final ml = ref.read(appStringsProvider).ml;
      final picked = (ml ? value['ml'] : null) ?? value['en'];
      return (picked ?? (value.isEmpty ? 'Plan' : value.values.first) ?? '')
          .toString();
    }
    return value?.toString() ?? 'Plan';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    if (ref.read(sessionProvider).isDemo) {
      setState(() {
        _plans = demoRepository.subscriptionPlans();
        _mine = null;
        _loading = false;
      });
      return;
    }
    try {
      final api = ref.read(billingApiProvider);
      final results = await Future.wait([api.plans(), api.mine()]);
      setState(() {
        _plans = results[0] as List<Map<String, dynamic>>;
        _mine = results[1] as Map<String, dynamic>?;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = apiMessage(e, fallback: 'Unable to load plans.');
        _loading = false;
      });
    }
  }

  String _period(Map<String, dynamic> plan, AppStrings s) {
    switch (plan['interval']?.toString().toLowerCase()) {
      case 'year':
        return s.t('year', 'വർഷം');
      case 'quarter':
        return s.t('3 months', '3 മാസം');
      default:
        return s.t('month', 'മാസം');
    }
  }

  Future<void> _buy(Map<String, dynamic> plan, {required bool autopay}) async {
    final s = ref.read(appStringsProvider);
    if (ref.read(sessionProvider).isDemo) {
      setState(() => _message = s.t('Demo mode: checkout is off.', 'ഡെമോ മോഡ്: ചെക്ക്ഔട്ട് ഓഫാണ്.'));
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final api = ref.read(billingApiProvider);
      final co = await api.checkout(
        plan['code'].toString(),
        autopay: autopay,
        coupon: autopay ? null : _coupon.text,
      );
      final stub = co['stub'] == true;
      if (autopay) {
        final link = co['shortUrl']?.toString();
        if (link != null && link.isNotEmpty) {
          await launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication);
          _message = s.t(
            'Approve auto-pay in Razorpay. Premium starts as soon as the first payment goes through.',
            'Razorpay-യിൽ ഓട്ടോ-പേ അംഗീകരിക്കുക. ആദ്യ പേയ്മെന്റ് കഴിഞ്ഞാലുടൻ പ്രീമിയം തുടങ്ങും.',
          );
        } else {
          _message = stub
              ? s.t(
                  'Test server: auto-pay was set up, but test servers don’t charge, so premium won’t start. Use “Pay once” to try premium.',
                  'ടെസ്റ്റ് സെർവർ: ഓട്ടോ-പേ സജ്ജമാക്കി, പക്ഷേ ടെസ്റ്റ് സെർവർ പണം ഈടാക്കാത്തതിനാൽ പ്രീമിയം തുടങ്ങില്ല. പ്രീമിയം പരീക്ഷിക്കാൻ “ഒരിക്കൽ പണമടയ്ക്കുക” ഉപയോഗിക്കുക.',
                )
              : s.t('Check your SMS or email from Razorpay to approve auto-pay.', 'ഓട്ടോ-പേ അംഗീകരിക്കാൻ Razorpay-യുടെ SMS അല്ലെങ്കിൽ ഇമെയിൽ നോക്കുക.');
        }
      } else if (stub) {
        // Test servers accept a test payment; no real money moves.
        await api.completeTestPayment(co['paymentId'] as String);
        _message = s.t('Test payment done. Premium is on.', 'ടെസ്റ്റ് പേയ്മെന്റ് പൂർത്തിയായി. പ്രീമിയം ഓണാണ്.');
        _coupon.clear();
      } else {
        _message = s.t(
          'UPI and card payment inside the app is coming in the next update. Choose auto-pay to pay through Razorpay now.',
          'ആപ്പിനുള്ളിൽ UPI, കാർഡ് പേയ്മെന്റ് അടുത്ത അപ്ഡേറ്റിൽ വരും. ഇപ്പോൾ Razorpay വഴി പണമടയ്ക്കാൻ ഓട്ടോ-പേ തിരഞ്ഞെടുക്കുക.',
        );
      }
      await _load();
    } catch (e) {
      setState(() => _message = s.ageBlockMessage(e) ?? apiMessage(e, fallback: s.t('Could not start checkout.', 'ചെക്ക്ഔട്ട് തുടങ്ങാനായില്ല.')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _stopAutopay() async {
    final s = ref.read(appStringsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s.t('Stop auto-pay?', 'ഓട്ടോ-പേ നിർത്തണോ?')),
        content: Text(s.t(
          'You won’t be charged again. Premium stays on until the paid period ends.',
          'ഇനി പണം ഈടാക്കില്ല. പണമടച്ച കാലാവധി തീരുന്നത് വരെ പ്രീമിയം തുടരും.',
        )),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(s.t('Keep', 'തുടരട്ടെ'))),
          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(s.t('Stop auto-pay', 'നിർത്തുക'))),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(billingApiProvider).stopAutopay();
      setState(() => _message = s.t('Auto-pay stopped.', 'ഓട്ടോ-പേ നിർത്തി.'));
      await _load();
    } catch (e) {
      setState(() => _message = apiMessage(e));
    }
  }

  Widget _current(AppStrings s) {
    final m = _mine!;
    final status = m['status']?.toString();
    final autopay = m['mode'] == 'AUTOPAY';
    final renews = m['autoRenew'] == true;
    final ends = m['endsAt'] == null ? null : parseTime(m['endsAt']);
    final line = switch (status) {
      'PENDING' => s.t('Waiting for your first auto-pay payment', 'ആദ്യ ഓട്ടോ-പേ പേയ്മെന്റിനായി കാത്തിരിക്കുന്നു'),
      'PAST_DUE' => s.t('Auto-pay payment failed. Check your UPI or card.', 'ഓട്ടോ-പേ പേയ്മെന്റ് പരാജയപ്പെട്ടു. UPI അല്ലെങ്കിൽ കാർഡ് പരിശോധിക്കുക.'),
      _ => ends == null
          ? ''
          : autopay && renews
              ? s.t('Renews on ${dayLabel(ends)}', '${dayLabel(ends)}-ന് പുതുക്കും')
              : s.t('Premium until ${dayLabel(ends)}', '${dayLabel(ends)} വരെ പ്രീമിയം'),
    };
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: VmColors.accentSoft,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _titleOf((m['plan'] as Map?)?['name']),
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 17, color: VmColors.ink),
          ),
          const SizedBox(height: 4),
          Text(line, style: TextStyle(color: status == 'PAST_DUE' ? VmColors.danger : VmColors.ink)),
          if (autopay) ...[
            const SizedBox(height: 6),
            VmChip(renews ? s.t('Auto-pay on', 'ഓട്ടോ-പേ ഓൺ') : s.t('Auto-pay stopped', 'ഓട്ടോ-പേ നിർത്തി')),
          ],
          if (autopay && renews) ...[
            const SizedBox(height: 8),
            OutlinedButton(onPressed: _stopAutopay, child: Text(s.t('Stop auto-pay', 'ഓട്ടോ-പേ നിർത്തുക'))),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.t('Premium', 'പ്രീമിയം')),
        actions: [
          if (!session.isDemo)
            TextButton(
              onPressed: () => context.push('/premium/payments'),
              child: Text(s.t('Payments', 'പേയ്മെന്റുകൾ')),
            ),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _plans.isEmpty,
        emptyTitle: s.t('No plans yet', 'പ്ലാനുകൾ ഇല്ല'),
        emptyMessage: s.t('Plans will appear here soon.', 'പ്ലാനുകൾ ഉടൻ ഇവിടെ വരും.'),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (session.isDemo) const DemoBanner(),
            VmReveal(
              child: VmCard(
                gradient: VmColors.goldGradient,
                borderColor: null,
                radius: 18,
                shadow: VmShadows.lifted,
                padding: const EdgeInsets.all(22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        CupertinoIcons.star_circle_fill,
                        color: VmColors.gold,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      s.t(
                        'Unlock mocks and premium notes',
                        'മോക്കുകളും പ്രീമിയം നോട്ടുകളും തുറക്കൂ',
                      ),
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 24,
                        fontWeight: FontWeight.w600,
                        height: 1.2,
                        letterSpacing: -0.4,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (_plans.any((p) => p['purchasable'] == false)) ...[
              VmChip(s.t('Buying premium is not available yet.', 'പ്രീമിയം വാങ്ങാൻ ഇപ്പോൾ കഴിയില്ല.'), accent: true),
              const SizedBox(height: 12),
            ],
            if (_mine != null) ...[_current(s), const SizedBox(height: 12)],
            if (_message != null) ...[VmChip(_message!, accent: true), const SizedBox(height: 12)],
            TextField(
              controller: _coupon,
              textCapitalization: TextCapitalization.characters,
              decoration: InputDecoration(
                labelText: s.t('Coupon code (pay once only)', 'കൂപ്പൺ കോഡ് (ഒരിക്കൽ പണമടയ്ക്കാൻ മാത്രം)'),
              ),
            ),
            const SizedBox(height: 16),
            ..._plans.indexed.map((entry) {
              final plan = entry.$2;
              final price = (plan['priceInPaise'] as num?) ?? 0;
              final features = planFeatures(plan['features'], ml: s.ml);
              final canAutopay = plan['allowAutopay'] == true && plan['razorpayPlanId'] != null;
              final free = price == 0;
              return Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: VmReveal(
                  index: entry.$1 + 1,
                  child: VmCard(
                  radius: 16,
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _titleOf(plan['name']),
                        style: TextStyle(fontWeight: FontWeight.w600, fontSize: 18, color: VmColors.ink),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        free ? s.t('Free', 'സൗജന്യം') : '${rupees(price)} / ${_period(plan, s)}',
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                      if (plan['durationDays'] != null && !free)
                        Text(
                          s.t('${plan['durationDays']} days of premium per payment', 'ഓരോ പേയ്മെന്റിനും ${plan['durationDays']} ദിവസം പ്രീമിയം'),
                          style: TextStyle(color: VmColors.ink),
                        ),
                      const SizedBox(height: 8),
                      ...features.map(
                        (f) => Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Row(children: [
                            Container(
                              width: 20,
                              height: 20,
                              decoration: BoxDecoration(
                                color: VmColors.accentSoft,
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                CupertinoIcons.checkmark_alt,
                                size: 14,
                                color: VmColors.tealText,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(child: Text(f)),
                          ]),
                        ),
                      ),
                      if (!free) ...[
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _busy || plan['purchasable'] == false ? null : () => _buy(plan, autopay: false),
                          child: VmBusy(busy: _busy, child: Text(s.t('Pay once', 'ഒരിക്കൽ പണമടയ്ക്കുക'))),
                        ),
                        if (canAutopay) ...[
                          const SizedBox(height: 8),
                          OutlinedButton(
                            onPressed: _busy || plan['purchasable'] == false ? null : () => _buy(plan, autopay: true),
                            child: VmBusy(busy: _busy, child: Text(s.t('Auto-pay every ${_period(plan, s)}', 'ഓരോ ${_period(plan, s)} ഓട്ടോ-പേ'))),
                          ),
                        ],
                      ],
                    ],
                  ),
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
