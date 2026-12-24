import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../classes/presentation/classes_screen.dart';
import '../data/live_api.dart';
import 'live_widgets.dart';
import 'payment_sheet.dart';

import '../../../core/ui/loading.dart';
/// One of the student's bookings: join, pay, cancel or rate.
class BookingScreen extends ConsumerStatefulWidget {
  const BookingScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<BookingScreen> createState() => _BookingScreenState();
}

class _BookingScreenState extends ConsumerState<BookingScreen> {
  Map<String, dynamic>? _b;
  bool _loading = true;
  bool _busy = false;
  String? _error;
  int _rating = 0;
  final _comment = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final b = await ref.read(liveApiProvider).booking(widget.id);
      if (mounted) setState(() => _b = b);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) {
        showMessage(
          context,
          ref.read(appStringsProvider).ageBlockMessage(e) ?? apiMessage(e),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    await _load();
  }

  Future<void> _join(AppStrings s) => _run(() async {
    final res = await ref
        .read(liveApiProvider)
        .join(_b!['sessionId'] as String);
    final opened = await openRoom(res['url'] as String);
    if (!opened && mounted) {
      showMessage(
        context,
        s.t('Could not open the class.', 'ക്ലാസ് തുറക്കാനായില്ല.'),
      );
    }
  });

  Future<void> _cancel(AppStrings s) async {
    final terms = _b!['cancel'] as Map;
    final refund = terms['refundInPaise'] as num? ?? 0;
    final paid =
        _b!['status'] == 'CONFIRMED' && (_b!['priceInPaise'] as num? ?? 0) > 0;
    final ok = await confirmDialog(
      context,
      title: s.t('Cancel this class?', 'ഈ ക്ലാസ് റദ്ദാക്കണോ?'),
      message: paid
          ? s.t(
              '${rupees(refund)} will be refunded to the account you paid from.',
              'നിങ്ങൾ പണമടച്ച അക്കൗണ്ടിലേക്ക് ${rupees(refund)} തിരികെ ലഭിക്കും.',
            )
          : s.t(
              'Your place will be given to someone else.',
              'നിങ്ങളുടെ സ്ഥാനം മറ്റൊരാൾക്ക് നൽകും.',
            ),
      confirm: s.t('Cancel class', 'റദ്ദാക്കുക'),
      cancel: s.t('Keep it', 'വേണ്ട'),
    );
    if (!ok) return;
    await _run(() async {
      await ref.read(liveApiProvider).cancel(widget.id);
      if (mounted) {
        showMessage(context, s.t('Class cancelled', 'ക്ലാസ് റദ്ദാക്കി'));
      }
    });
  }

  Future<void> _pay() => _run(() async {
    final res = await ref.read(liveApiProvider).checkout(widget.id);
    if (res['checkout'] is Map && mounted) {
      await showPaymentSheet(
        context,
        ref,
        Map<String, dynamic>.from(res['checkout'] as Map),
      );
    }
  });

  Future<void> _review(AppStrings s) => _run(() async {
    await ref.read(liveApiProvider).review(widget.id, _rating, _comment.text);
    if (mounted) {
      showMessage(
        context,
        s.t('Thanks for your review', 'അഭിപ്രായത്തിന് നന്ദി'),
      );
    }
  });

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final b = _b;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('My class', 'എന്റെ ക്ലാസ്'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: b == null ? const SizedBox.shrink() : VmGuard(
onRetry: _load,
builder: () => _body(s, b),
),
      ),
    );
  }

  Widget _body(AppStrings s, Map<String, dynamic> b) {
    final session = Map<String, dynamic>.from(b['session'] as Map);
    final status = b['status'] as String;
    final join = b['join'] as Map? ?? const {};
    final cancel = b['cancel'] as Map? ?? const {};
    final review = b['review'] as Map?;
    final minutes = parseTime(
      session['endsAt'],
    ).difference(parseTime(session['startsAt'])).inMinutes;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        Row(
          children: [
            VmChip(kindLabels[session['kind']] ?? 'Class'),
            const SizedBox(width: 8),
            StatusPill.forBooking(status, s.t),
          ],
        ),
        const SizedBox(height: 10),
        Text(
          session['title'] as String,
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const SizedBox(height: 14),
        InfoLine(CupertinoIcons.calendar, whenLabel(session['startsAt'])),
        InfoLine(
          CupertinoIcons.timer,
          '$minutes ${s.t('minutes', 'മിനിറ്റ്')}',
        ),
        InfoLine(CupertinoIcons.person, teacherName(session)),
        InfoLine(
          CupertinoIcons.creditcard,
          rupees(b['priceInPaise'] as num? ?? 0),
        ),
        if (session['status'] == 'CANCELLED' || status == 'CANCELLED')
          InfoLine(
            CupertinoIcons.info_circle,
            '${s.t('Cancelled', 'റദ്ദാക്കി')}${b['cancelReason'] != null ? ': ${b['cancelReason']}' : ''}',
          ),
        if ((b['refundInPaise'] as num? ?? 0) > 0)
          InfoLine(
            Icons.currency_rupee,
            b['refundStatus'] == 'PROCESSED'
                ? s.t(
                    '${rupees(b['refundInPaise'] as num)} refunded',
                    '${rupees(b['refundInPaise'] as num)} തിരികെ നൽകി',
                  )
                : s.t(
                    '${rupees(b['refundInPaise'] as num)} refund in progress',
                    '${rupees(b['refundInPaise'] as num)} തിരികെ നൽകുന്നു',
                  ),
          ),
        const SizedBox(height: 16),
        if (b['canJoin'] == true) ...[
          FilledButton.icon(
            onPressed: _busy || join['open'] != true ? null : () => _join(s),
            icon: const Icon(CupertinoIcons.videocam),
            label: VmBusy(busy: _busy, child: Text(
              join['open'] == true
                  ? s.t('Join class', 'ക്ലാസിൽ ചേരുക')
                  : s.t(
                      'Join opens ${timeLabel(parseTime(join['opensAt']))}',
                      '${timeLabel(parseTime(join['opensAt']))} മുതൽ ചേരാം',
                    ),
            )),
          ),
          const SizedBox(height: 6),
          Text(
            s.t(
              "The class opens in your browser or the Jitsi Meet app. We'll remind you an hour before.",
              'ക്ലാസ് ബ്രൗസറിലോ Jitsi Meet ആപ്പിലോ തുറക്കും. ഒരു മണിക്കൂർ മുമ്പ് ഓർമ്മിപ്പിക്കും.',
            ),
            style: TextStyle(fontSize: 12, color: VmColors.muted),
          ),
        ],
        if (status == 'HOLD')
          FilledButton(
            onPressed: _busy ? null : _pay,
            child: VmBusy(busy: _busy, child: Text(s.t('Complete payment', 'പണമടയ്ക്കുക'))),
          ),
        if (cancel['allowed'] == true) ...[
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _busy ? null : () => _cancel(s),
            child: VmBusy(busy: _busy, child: Text(s.t('Cancel class', 'ക്ലാസ് റദ്ദാക്കുക'))),
          ),
        ] else if (cancel['reason'] != null && status == 'CONFIRMED') ...[
          const SizedBox(height: 8),
          Text(
            cancel['reason'] as String,
            style: TextStyle(fontSize: 12, color: VmColors.muted),
          ),
        ],
        if (review != null) ...[
          const SizedBox(height: 20),
          Text(
            s.t('Your review', 'നിങ്ങളുടെ അഭിപ്രായം'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 4),
          Text(
            '★' * (review['rating'] as int),
            style: const TextStyle(color: VmColors.marigold, fontSize: 18),
          ),
          if (review['comment'] != null) Text(review['comment'] as String),
          if (review['teacherReply'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                '${s.t('Teacher replied', 'അധ്യാപകന്റെ മറുപടി')}: ${review['teacherReply']}',
                style: TextStyle(color: VmColors.tealText),
              ),
            ),
        ] else if (b['canReview'] == true) ...[
          const SizedBox(height: 20),
          Text(
            s.t('How was the class?', 'ക്ലാസ് എങ്ങനെയുണ്ടായിരുന്നു?'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              for (var i = 1; i <= 5; i++)
                IconButton(
                  tooltip: '$i',
                  onPressed: () => setState(() => _rating = i),
                  icon: Icon(
                    i <= _rating
                        ? CupertinoIcons.star_fill
                        : CupertinoIcons.star,
                    color: VmColors.marigold,
                    size: 32,
                  ),
                ),
            ],
          ),
          TextField(
            controller: _comment,
            maxLength: 1000,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: s.t(
                'What helped? What could be better?',
                'എന്താണ് സഹായിച്ചത്? എന്ത് മെച്ചപ്പെടുത്താം?',
              ),
            ),
          ),
          FilledButton(
            onPressed: _busy || _rating == 0 ? null : () => _review(s),
            child: VmBusy(busy: _busy, child: Text(s.t('Submit review', 'അഭിപ്രായം അയയ്ക്കുക'))),
          ),
        ],
      ],
    );
  }
}
