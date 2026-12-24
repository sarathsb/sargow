import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/live_api.dart';

import '../../../core/ui/loading.dart';
/// Pays for a held seat. Returns true once the server confirms the payment.
///
/// The seat is held for 10 minutes. On a development server (stub payments)
/// the student can complete a test payment; in-app Razorpay checkout is not
/// wired yet, so on a live server the sheet says so instead of pretending.
Future<bool> showPaymentSheet(
  BuildContext context,
  WidgetRef ref,
  Map<String, dynamic> checkout,
) async {
  final paid = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: VmColors.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
    ),
    builder: (_) => _PaymentSheet(checkout: checkout),
  );
  return paid ?? false;
}

class _PaymentSheet extends ConsumerStatefulWidget {
  const _PaymentSheet({required this.checkout});
  final Map<String, dynamic> checkout;

  @override
  ConsumerState<_PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends ConsumerState<_PaymentSheet> {
  Timer? _tick;
  bool _busy = false;
  String? _error;

  DateTime? get _expires => widget.checkout['holdExpiresAt'] == null
      ? null
      : parseTime(widget.checkout['holdExpiresAt']);

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _testPay() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(liveApiProvider)
          .completeTestPayment(widget.checkout['paymentId'] as String);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final left = _expires?.difference(DateTime.now());
    final expired = left != null && left.isNegative;
    final stub = widget.checkout['stub'] == true;
    final mm = left == null || expired
        ? '0:00'
        : '${left.inMinutes}:${(left.inSeconds % 60).toString().padLeft(2, '0')}';
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              s.t('Complete payment', 'പണമടയ്ക്കുക'),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 6),
            Text(
              rupees(widget.checkout['amountInPaise'] as num? ?? 0),
              style: TextStyle(
                fontSize: 30,
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              expired
                  ? s.t(
                      'Your hold has ended. Please book again.',
                      'നിങ്ങളുടെ ഹോൾഡ് അവസാനിച്ചു. വീണ്ടും ബുക്ക് ചെയ്യൂ.',
                    )
                  : s.t(
                      'Your seat is held for $mm minutes.',
                      'നിങ്ങളുടെ സീറ്റ് $mm മിനിറ്റ് കൂടി മാറ്റിവച്ചിരിക്കുന്നു.',
                    ),
              style: TextStyle(
                color: expired ? VmColors.danger : VmColors.tealText,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 14),
            if (stub) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: VmColors.accentSoft,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Text(
                  s.t(
                    'Test server: no real money is charged.',
                    'ടെസ്റ്റ് സെർവർ: യഥാർത്ഥ പണം ഈടാക്കില്ല.',
                  ),
                  style: TextStyle(
                    color: VmColors.marigoldText,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _busy || expired ? null : _testPay,
                child: VmBusy(busy: _busy, child: Text(
                  _busy
                      ? s.t('Confirming…', 'സ്ഥിരീകരിക്കുന്നു…')
                      : s.t(
                          'Complete test payment',
                          'ടെസ്റ്റ് പേയ്മെന്റ് പൂർത്തിയാക്കുക',
                        ),
                )),
              ),
            ] else
              Text(
                s.t(
                  'UPI and card payment inside the app is coming in the next update. Your seat stays held until the timer ends.',
                  'ആപ്പിനുള്ളിൽ UPI, കാർഡ് പേയ്മെന്റ് അടുത്ത അപ്ഡേറ്റിൽ വരും. ടൈമർ തീരുന്നത് വരെ സീറ്റ് മാറ്റിവച്ചിരിക്കും.',
                ),
                style: TextStyle(color: VmColors.inkSoft),
              ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(s.t('Pay later', 'പിന്നീട് പണമടയ്ക്കാം')),
            ),
          ],
        ),
      ),
    );
  }
}
