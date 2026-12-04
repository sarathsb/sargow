import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../live/data/live_api.dart' show apiMessage, rupees, whenLabel;
import '../data/billing_api.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/loading.dart';

/// The learner's own payments with downloadable receipts.
class PaymentsScreen extends ConsumerStatefulWidget {
  const PaymentsScreen({super.key});

  @override
  ConsumerState<PaymentsScreen> createState() => _PaymentsScreenState();
}

class _PaymentsScreenState extends ConsumerState<PaymentsScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;
  String? _downloading;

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
    try {
      final items = await ref.read(billingApiProvider).myPayments();
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = apiMessage(e, fallback: 'Unable to load your payments.');
        _loading = false;
      });
    }
  }

  Future<void> _receipt(Map<String, dynamic> p) async {
    final s = ref.read(appStringsProvider);
    final number = p['receiptNumber'] as String;
    setState(() => _downloading = p['id'] as String);
    try {
      final file = await ref.read(billingApiProvider).downloadReceipt(p['id'] as String, number);
      await SharePlus.instance.share(
        ShareParams(files: [XFile(file.path, mimeType: 'application/pdf')], title: number),
      );
    } catch (_) {
      if (mounted) {
        VmToast.show(
        context,
        s.t('Could not download the receipt.', 'രസീത് ഡൗൺലോഡ് ചെയ്യാനായില്ല.'),
        type: VmToastType.error,
      );
      }
    } finally {
      if (mounted) setState(() => _downloading = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(s.t('Payments', 'പേയ്മെന്റുകൾ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _items.isEmpty,
        emptyTitle: s.t('No payments yet', 'പേയ്മെന്റുകൾ ഇല്ല'),
        emptyMessage: s.t('Your premium and class payments will show here.', 'നിങ്ങളുടെ പ്രീമിയം, ക്ലാസ് പേയ്മെന്റുകൾ ഇവിടെ കാണാം.'),
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: _items.length,
            separatorBuilder: (_, _) => const SizedBox(height: 10),
            itemBuilder: (context, i) => VmGuard(
              fallback: const SizedBox.shrink(),
              builder: () {
              final p = _items[i];
              final status = p['status']?.toString();
              final refunded = (p['refundedInPaise'] as num?) ?? 0;
              final what = p['purpose'] == 'LIVE_CLASS'
                  ? s.t('Live class', 'ലൈവ് ക്ലാസ്')
                  : (p['planName'] as String?) ?? s.t('Premium', 'പ്രീമിയം');
              final receipt = p['receiptNumber'] as String?;
              return Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: VmColors.card,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                  boxShadow: VmShadows.card,
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Expanded(
                        child: Text(what, style: TextStyle(fontWeight: FontWeight.w600, color: VmColors.ink)),
                      ),
                      Text(rupees((p['amountInPaise'] as num?) ?? 0), style: const TextStyle(fontWeight: FontWeight.w600)),
                    ]),
                    const SizedBox(height: 4),
                    Text(whenLabel(p['paidAt'] ?? p['createdAt'])),
                    const SizedBox(height: 6),
                    Wrap(spacing: 6, runSpacing: 6, children: [
                      VmChip(switch (status) {
                        'SUCCESS' => s.t('Paid', 'അടച്ചു'),
                        'REFUNDED' => s.t('Refunded', 'തിരികെ നൽകി'),
                        _ => s.t('Failed', 'പരാജയപ്പെട്ടു'),
                      }),
                      if (p['autopay'] == true) VmChip(s.t('Auto-pay', 'ഓട്ടോ-പേ')),
                      if (refunded > 0 && status != 'REFUNDED') VmChip(s.t('${rupees(refunded)} refunded', '${rupees(refunded)} തിരികെ നൽകി')),
                    ]),
                    if (receipt != null) ...[
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: _downloading == null ? () => _receipt(p) : null,
                        icon: _downloading == p['id']
                            ? const SizedBox(width: 16, height: 16, child: VmDots())
                            : const Icon(CupertinoIcons.doc_plaintext, size: 18),
                        label: Text(s.t('Receipt $receipt', 'രസീത് $receipt')),
                      ),
                    ],
                  ],
                ),
              );
            },
            ),
          ),
        ),
      ),
    );
  }
}
