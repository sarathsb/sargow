import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/institute_repository.dart';
import '../../../core/ui/loading.dart';

class InstituteFeesScreen extends ConsumerStatefulWidget {
  const InstituteFeesScreen({super.key});

  @override
  ConsumerState<InstituteFeesScreen> createState() =>
      _InstituteFeesScreenState();
}

class _InstituteFeesScreenState extends ConsumerState<InstituteFeesScreen> {
  List<Map<String, dynamic>> _assignments = const [];
  List<Map<String, dynamic>> _receipts = const [];
  String? _error;
  String? _message;
  bool _loading = true;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    final orgId = ref.read(activeOrganizationIdProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    if (orgId == null || orgId == 'demo-org') {
      if (session.isDemo) {
        _applyPresentation();
      } else {
        if (!mounted) return;
        setState(() {
          _assignments = const [];
          _receipts = const [];
          _presentation = false;
          _loading = false;
          _error = orgId == null
              ? 'Select an institute from the hub.'
              : null;
        });
      }
      return;
    }
    try {
      final repo = ref.read(instituteRepositoryProvider);
      final assignments = await repo.feeAssignments(orgId);
      List<Map<String, dynamic>> receipts = const [];
      try {
        receipts = await repo.receipts(orgId);
      } catch (_) {
        receipts = const [];
      }
      if (!mounted) return;
      setState(() {
        _assignments = assignments;
        _receipts = receipts;
        _presentation = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      if (session.isDemo) {
        _applyPresentation();
      } else {
        setState(() {
          _assignments = const [];
          _receipts = const [];
          _presentation = false;
          _loading = false;
          _error = e.toString();
        });
      }
    }
  }

  void _applyPresentation() {
    final fee = PresentationData.feeSummary;
    setState(() {
      _presentation = true;
      _loading = false;
      _assignments = [
        {
          'status': 'ACTIVE',
          'netAmountInPaise': 5000000,
          'paidAmountInPaise': 4100000,
          'feePlan': {'name': fee['planName']},
          'installments': [
            {
              'id': 'inst-1',
              'sequence': 1,
              'amountInPaise': 2500000,
              'paidAmountInPaise': 2500000,
              'dueDate': '2026-04-15',
              'status': 'PAID',
            },
            {
              'id': 'inst-2',
              'sequence': 2,
              'amountInPaise': 2500000,
              'paidAmountInPaise': 1600000,
              'dueDate': fee['nextDueDate'],
              'status': 'PARTIAL',
            },
          ],
        },
      ];
      _receipts = [
        {
          'receiptNumber': 'RCP-2026-0142',
          'amountInPaise': 2500000,
          'method': 'UPI',
        },
        {
          'receiptNumber': 'RCP-2026-0118',
          'amountInPaise': 1600000,
          'method': 'CASH',
        },
      ];
    });
  }

  String _inr(num paise) =>
      '₹${(paise / 100).toStringAsFixed(paise % 100 == 0 ? 0 : 2)}';

  int _pendingInPaise() {
    if (_presentation) {
      return PresentationData.feeSummary['pendingInPaise'] as int;
    }
    var total = 0;
    for (final a in _assignments) {
      final installments =
          (a['installments'] as List?)?.whereType<Map>() ?? const [];
      for (final i in installments) {
        final remaining = (i['amountInPaise'] as num? ?? 0) -
            (i['paidAmountInPaise'] as num? ?? 0);
        if (remaining > 0) total += remaining.round();
      }
    }
    return total;
  }

  String _nextDueDisplay() {
    if (_presentation) {
      return (PresentationData.feeSummary['nextDueDate'] as String)
          .substring(5);
    }
    DateTime? earliest;
    for (final a in _assignments) {
      final installments =
          (a['installments'] as List?)?.whereType<Map>() ?? const [];
      for (final i in installments) {
        final remaining = (i['amountInPaise'] as num? ?? 0) -
            (i['paidAmountInPaise'] as num? ?? 0);
        if (remaining <= 0) continue;
        final raw = i['dueDate']?.toString();
        if (raw == null || raw.length < 10) continue;
        final d = DateTime.tryParse(raw.substring(0, 10));
        if (d != null && (earliest == null || d.isBefore(earliest))) {
          earliest = d;
        }
      }
    }
    if (earliest == null) return '—';
    return '${earliest.month.toString().padLeft(2, '0')}-${earliest.day.toString().padLeft(2, '0')}';
  }

  Future<void> _checkout(String installmentId) async {
    if (_presentation) {
      setState(() => _message = 'Demo mode — connect API for live checkout.');
      return;
    }
    final orgId = ref.read(activeOrganizationIdProvider);
    if (orgId == null) return;
    setState(() => _message = null);
    try {
      final checkout = await ref
          .read(instituteRepositoryProvider)
          .checkout(orgId, installmentId);
      if (!mounted) return;
      setState(() {
        _message =
            'Checkout ready: ${checkout['providerOrderId']} (${_inr(checkout['amountInPaise'] as num)})';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final pending = _pendingInPaise();
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Fees & receipts')),
      body: _loading
          ? const VmLoading()
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  if (_presentation)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 12),
                      child: VmChip('Presentation mode · sample ledger', accent: true),
                    ),
                  if (_error != null)
                    Text(_error!, style: TextStyle(color: VmColors.danger)),
                  if (_message != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: VmChip(_message!, accent: true),
                    ),
                  Row(
                    children: [
                      Expanded(
                        child: VmStatTile(
                          label: 'Pending',
                          value: _inr(pending),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: VmStatTile(
                          label: 'Next due',
                          value: _nextDueDisplay(),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  const VmSectionHeader(title: 'Assignments'),
                  const SizedBox(height: 10),
                  if (_assignments.isEmpty)
                    const Text('No fee assignments yet.')
                  else
                    ..._assignments.map((a) {
                      final plan = a['feePlan'] as Map?;
                      final installments =
                          (a['installments'] as List?)?.whereType<Map>() ??
                              const [];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: VmColors.card,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                            boxShadow: VmShadows.card,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                plan?['name']?.toString() ?? 'Fee plan',
                                style: TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: VmColors.ink,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                '${a['status']} · net ${_inr(a['netAmountInPaise'] as num)} · paid ${_inr(a['paidAmountInPaise'] as num)}',
                                style: Theme.of(context).textTheme.bodyMedium,
                              ),
                              const SizedBox(height: 8),
                              ...installments.map((i) {
                                final remaining = (i['amountInPaise'] as num) -
                                    (i['paidAmountInPaise'] as num);
                                final status = i['status']?.toString() ?? '';
                                return ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  dense: true,
                                  title: Text(
                                    '#${i['sequence']} · ${_inr(i['paidAmountInPaise'] as num)}/${_inr(i['amountInPaise'] as num)}',
                                  ),
                                  subtitle: Text(
                                    'Due ${i['dueDate']?.toString().substring(0, 10) ?? '-'} · $status',
                                  ),
                                  trailing: remaining > 0 &&
                                          status != 'CANCELLED' &&
                                          status != 'WAIVED'
                                      ? TextButton(
                                          onPressed: () =>
                                              _checkout(i['id'] as String),
                                          child: const Text('Pay'),
                                        )
                                      : Icon(CupertinoIcons.checkmark_circle_fill,
                                          color: VmColors.brand),
                                );
                              }),
                            ],
                          ),
                        ),
                      );
                    }),
                  const SizedBox(height: 8),
                  const VmSectionHeader(title: 'Receipts'),
                  const SizedBox(height: 10),
                  if (_receipts.isEmpty)
                    const Text('No receipts yet.')
                  else
                    ..._receipts.map(
                      (r) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          tileColor: VmColors.card,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                            side: BorderSide(color: VmColors.line),
                          ),
                          title: Text(r['receiptNumber']?.toString() ?? 'Receipt'),
                          subtitle: Text(
                            '${_inr(r['amountInPaise'] as num)} · ${r['method'] ?? '-'}',
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
    );
  }
}
