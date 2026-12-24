import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../classes/presentation/classes_screen.dart';
import '../data/live_api.dart';
import 'live_widgets.dart';
import 'payment_sheet.dart';

import '../../../core/ui/loading.dart';
/// A group class or webinar: details, enrol, pay and join.
class LiveClassScreen extends ConsumerStatefulWidget {
  const LiveClassScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<LiveClassScreen> createState() => _LiveClassScreenState();
}

class _LiveClassScreenState extends ConsumerState<LiveClassScreen> {
  Map<String, dynamic>? _c;
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final c = await ref.read(liveApiProvider).liveClass(widget.id);
      if (mounted) setState(() => _c = c);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _enroll() async {
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      final res = await ref.read(liveApiProvider).enroll(widget.id);
      final checkout = res['checkout'];
      if (checkout is Map && mounted) {
        final paid = await showPaymentSheet(
          context,
          ref,
          Map<String, dynamic>.from(checkout),
        );
        if (paid && mounted) {
          showMessage(context, s.t("You're enrolled", 'നിങ്ങൾ ചേർന്നു'));
        }
      } else if (mounted) {
        showMessage(
          context,
          s.t(
            "You're enrolled. We'll remind you an hour before.",
            'നിങ്ങൾ ചേർന്നു. ഒരു മണിക്കൂർ മുമ്പ് ഓർമ്മിപ്പിക്കും.',
          ),
        );
      }
      await _load();
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _join() async {
    setState(() => _busy = true);
    try {
      final res = await ref.read(liveApiProvider).join(widget.id);
      final opened = await openRoom(res['url'] as String);
      if (!opened && mounted) {
        showMessage(
          context,
          ref
              .read(appStringsProvider)
              .t(
                'Could not open the class. Install a browser and try again.',
                'ക്ലാസ് തുറക്കാനായില്ല. ബ്രൗസർ ഉണ്ടോ എന്ന് നോക്കൂ.',
              ),
        );
      }
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final c = _c;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Live class', 'ലൈവ് ക്ലാസ്'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: c == null
            ? const SizedBox.shrink()
            : VmGuard(
onRetry: _load,
builder: () => ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
                children: [
                  Wrap(
                    spacing: 6,
                    children: [
                      VmChip(kindLabels[c['kind']] ?? 'Class'),
                      if (c['subject'] != null)
                        VmChip(c['subject'] as String, accent: true),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    c['title'] as String,
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  const SizedBox(height: 14),
                  InfoLine(CupertinoIcons.calendar, whenLabel(c['startsAt'])),
                  InfoLine(
                    CupertinoIcons.timer,
                    '${parseTime(c['endsAt']).difference(parseTime(c['startsAt'])).inMinutes} ${s.t('minutes', 'മിനിറ്റ്')}',
                  ),
                  InfoLine(CupertinoIcons.person, teacherName(c)),
                  InfoLine(
                    CupertinoIcons.ticket,
                    s.t(
                      '${c['seatsLeft']} of ${c['capacity']} seats left',
                      '${c['capacity']} സീറ്റിൽ ${c['seatsLeft']} ബാക്കി',
                    ),
                  ),
                  InfoLine(
                    CupertinoIcons.creditcard,
                    rupees(c['priceInPaise'] as num? ?? 0),
                  ),
                  if (c['description'] != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      c['description'] as String,
                      style: TextStyle(
                        height: 1.5,
                        color: VmColors.inkSoft,
                      ),
                    ),
                  ],
                  if (c['status'] == 'CANCELLED') ...[
                    const SizedBox(height: 12),
                    Text(
                      s.t('This class was cancelled.', 'ഈ ക്ലാസ് റദ്ദാക്കി.'),
                      style: TextStyle(
                        color: VmColors.danger,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  Text(
                    s.t(
                      "Join from 10 minutes before the start. Don't share phone numbers or other contact details in class.",
                      'തുടങ്ങുന്നതിന് 10 മിനിറ്റ് മുമ്പ് മുതൽ ചേരാം. ക്ലാസിൽ ഫോൺ നമ്പറോ മറ്റ് ബന്ധപ്പെടാനുള്ള വിവരങ്ങളോ പങ്കിടരുത്.',
                    ),
                    style: TextStyle(fontSize: 12, color: VmColors.muted),
                  ),
                ],
              ),
),
      ),
      bottomNavigationBar: c == null || c['status'] != 'SCHEDULED'
          ? null
          : VmGuard(
fallback: const SizedBox.shrink(),
builder: () => _actionBar(s, c),
),
    );
  }

  Widget _actionBar(AppStrings s, Map<String, dynamic> c) {
    final mine = c['myBooking'] as Map?;
    final status = mine?['status'] as String?;
    final join = c['join'] as Map? ?? const {};
    Widget button;
    if (status == 'CONFIRMED') {
      button = FilledButton.icon(
        onPressed: _busy || join['open'] != true ? null : _join,
        icon: const Icon(CupertinoIcons.videocam),
        label: VmBusy(busy: _busy, child: Text(
          join['open'] == true
              ? s.t('Join class', 'ക്ലാസിൽ ചേരുക')
              : s.t(
                  'Join opens ${timeLabel(parseTime(join['opensAt']))}',
                  '${timeLabel(parseTime(join['opensAt']))} മുതൽ ചേരാം',
                ),
        )),
      );
    } else if (status == 'HOLD') {
      button = FilledButton(
        onPressed: _busy
            ? null
            : () async {
                try {
                  final res = await ref
                      .read(liveApiProvider)
                      .checkout(mine!['id'] as String);
                  if (res['checkout'] is Map && mounted) {
                    await showPaymentSheet(
                      context,
                      ref,
                      Map<String, dynamic>.from(res['checkout'] as Map),
                    );
                  }
                } catch (e) {
                  if (mounted) showMessage(context, apiMessage(e));
                }
                _load();
              },
        child: VmBusy(busy: _busy, child: Text(s.t('Complete payment', 'പണമടയ്ക്കുക'))),
      );
    } else if ((c['seatsLeft'] as int? ?? 0) == 0) {
      button = FilledButton(
        onPressed: null,
        child: Text(s.t('Class is full', 'സീറ്റുകൾ തീർന്നു')),
      );
    } else {
      final price = c['priceInPaise'] as num? ?? 0;
      button = FilledButton(
        onPressed: _busy ? null : _enroll,
        child: VmBusy(busy: _busy, child: Text(
          price == 0
              ? s.t('Enrol for free', 'സൗജന്യമായി ചേരുക')
              : s.t('Enrol · ${rupees(price)}', 'ചേരുക · ${rupees(price)}'),
        )),
      );
    }
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            button,
            if (mine != null)
              TextButton(
                onPressed: () => context.push('/classes/booking/${mine['id']}'),
                child: Text(s.t('Manage booking', 'ബുക്കിംഗ് നോക്കുക')),
              ),
          ],
        ),
      ),
    );
  }
}
