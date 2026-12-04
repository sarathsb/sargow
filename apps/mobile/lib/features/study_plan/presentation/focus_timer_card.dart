import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../today/data/today_api.dart';

const focusSeconds = 25 * 60;

String formatClock(int seconds) {
  final m = (seconds ~/ 60).toString().padLeft(2, '0');
  final s = (seconds % 60).toString().padLeft(2, '0');
  return '$m:$s';
}

/// A 25 minute focus timer. Each full minute is added to today's study time, so it counts like reading.
class FocusTimerCard extends ConsumerStatefulWidget {
  const FocusTimerCard({super.key});

  @override
  ConsumerState<FocusTimerCard> createState() => _FocusTimerCardState();
}

class _FocusTimerCardState extends ConsumerState<FocusTimerCard> {
  int _left = focusSeconds;
  int _unreported = 0;
  Timer? _timer;

  bool get _running => _timer != null;

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _report(int seconds) async {
    if (seconds < 1) return;
    try {
      await ref.read(todayApiProvider).postStudyTime(seconds.clamp(1, 60));
    } catch (_) {
      // The learner keeps the timer; only today's total misses these seconds.
    }
  }

  void _start() {
    if (_left <= 0) _left = focusSeconds;
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return;
      setState(() {
        _left--;
        _unreported++;
      });
      if (_unreported >= 60) {
        final n = _unreported;
        _unreported = 0;
        _report(n);
      }
      if (_left <= 0) _finish();
    });
    setState(() {});
  }

  void _finish() {
    _timer?.cancel();
    _timer = null;
    final n = _unreported;
    _unreported = 0;
    _report(n);
    HapticFeedback.mediumImpact();
    final s = ref.read(appStringsProvider);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          s.t(
            '25 minutes done. Take a short break.',
            '25 മിനിറ്റ് കഴിഞ്ഞു. ചെറിയൊരു ഇടവേള എടുക്കൂ.',
          ),
        ),
      ),
    );
    setState(() => _left = focusSeconds);
  }

  void _pause() {
    _timer?.cancel();
    _timer = null;
    setState(() {});
  }

  void _reset() {
    _timer?.cancel();
    _timer = null;
    final n = _unreported;
    _unreported = 0;
    _report(n);
    setState(() => _left = focusSeconds);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    return VmCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.t('Focus timer', 'ഫോക്കസ് ടൈമർ'),
                  style: theme.textTheme.titleMedium,
                ),
                Text(
                  formatClock(_left),
                  style: theme.textTheme.headlineMedium?.copyWith(
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
                Text(
                  s.t(
                    "Counts toward today's study time",
                    'ഇന്നത്തെ പഠന സമയത്തിൽ കണക്കാക്കും',
                  ),
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          ),
          if (_left != focusSeconds || _running)
            IconButton(
              tooltip: s.t('Reset', 'റീസെറ്റ്'),
              onPressed: _reset,
              icon: const Icon(CupertinoIcons.arrow_counterclockwise),
            ),
          FilledButton(
            onPressed: _running ? _pause : _start,
            child: Text(
              _running ? s.t('Pause', 'പോസ്') : s.t('Start', 'തുടങ്ങുക'),
            ),
          ),
        ],
      ),
    );
  }
}
