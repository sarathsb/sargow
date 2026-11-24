import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import 'eye_care.dart';

/// The 20-20-20 rule: after 20 minutes of study on this screen, ask the
/// learner to look at something about 6 metres away for 20 seconds. The timer
/// only runs while the app is in the foreground and the setting is on; leaving
/// the screen resets it. The break is a nudge: it can always be skipped.
class EyeBreakGate extends ConsumerStatefulWidget {
  const EyeBreakGate({
    super.key,
    required this.child,
    this.interval = const Duration(minutes: 20),
    this.breakFor = const Duration(seconds: 20),
  });

  final Widget child;
  final Duration interval;
  final Duration breakFor;

  @override
  ConsumerState<EyeBreakGate> createState() => _EyeBreakGateState();
}

class _EyeBreakGateState extends ConsumerState<EyeBreakGate>
    with WidgetsBindingObserver {
  Timer? _timer;
  bool _showing = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Load the saved choice now, not when the first break is due.
    ref.read(eyeCareProvider);
    _arm();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _arm();
    } else {
      _timer?.cancel();
      _timer = null;
    }
  }

  void _arm() {
    _timer?.cancel();
    _timer = Timer(widget.interval, _fire);
  }

  Future<void> _fire() async {
    if (!mounted) return;
    if (!ref.read(eyeCareProvider).breaks || _showing) {
      _arm();
      return;
    }
    _showing = true;
    await showDialog<void>(
      context: context,
      builder: (context) => _BreakDialog(seconds: widget.breakFor.inSeconds),
    );
    _showing = false;
    if (mounted) _arm();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

class _BreakDialog extends ConsumerStatefulWidget {
  const _BreakDialog({required this.seconds});
  final int seconds;

  @override
  ConsumerState<_BreakDialog> createState() => _BreakDialogState();
}

class _BreakDialogState extends ConsumerState<_BreakDialog> {
  late int _left = widget.seconds;
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      setState(() => _left = _left > 0 ? _left - 1 : 0);
      if (_left == 0) t.cancel();
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return AlertDialog(
      title: Text(s.t('Eye break 👀', 'കണ്ണിന് ഒരു ഇടവേള 👀')),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            s.t(
              'Look at something about 6 metres away for 20 seconds.',
              '6 മീറ്റർ അകലെയുള്ള എന്തിലെങ്കിലും 20 സെക്കൻഡ് നോക്കൂ.',
            ),
          ),
          const SizedBox(height: 16),
          LinearProgressIndicator(
            key: const Key('eye-break-progress'),
            value: 1 - _left / widget.seconds,
          ),
        ],
      ),
      actions: [
        TextButton(
          key: const Key('eye-break-done'),
          onPressed: () => Navigator.pop(context),
          child: Text(
            _left == 0 ? s.t('Done', 'കഴിഞ്ഞു') : s.t('Skip', 'ഒഴിവാക്കുക'),
          ),
        ),
      ],
    );
  }
}
