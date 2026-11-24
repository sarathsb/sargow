import 'dart:async';

import 'package:flutter/widgets.dart';

typedef StudyTickSender = Future<void> Function(int seconds, String? topicId);
typedef PeriodicTimerFactory =
    Timer Function(Duration period, void Function(Timer) callback);

/// Posts one 60-second study-time tick per minute while the owner is mounted,
/// the app is resumed and [isEligible] (signed in, not demo) holds.
/// The server allows 4 requests a minute, so there is never a retry or burst.
class StudyTimeTracker with WidgetsBindingObserver {
  StudyTimeTracker({
    required this.send,
    required this.isEligible,
    this.topicId,
    this.timerFactory = Timer.periodic,
  });

  static const tickSeconds = 60;
  static const _period = Duration(seconds: tickSeconds);

  final StudyTickSender send;
  final bool Function() isEligible;
  final String? topicId;
  final PeriodicTimerFactory timerFactory;

  Timer? _timer;
  bool _started = false;
  bool _resumed = true;
  bool _inFlight = false;

  void start() {
    if (_started) return;
    _started = true;
    final state = WidgetsBinding.instance.lifecycleState;
    _resumed = state == null || state == AppLifecycleState.resumed;
    WidgetsBinding.instance.addObserver(this);
    _sync();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _resumed = state == AppLifecycleState.resumed;
    _sync();
  }

  void _sync() {
    if (_started && _resumed) {
      _timer ??= timerFactory(_period, _onTick);
    } else {
      _timer?.cancel();
      _timer = null;
    }
  }

  Future<void> _onTick(Timer _) async {
    if (!_started || !_resumed || _inFlight || !isEligible()) return;
    _inFlight = true;
    try {
      await send(tickSeconds, topicId);
    } catch (e) {
      debugPrint('Study time tick failed: $e');
    } finally {
      _inFlight = false;
    }
  }

  void dispose() {
    _started = false;
    _timer?.cancel();
    _timer = null;
    WidgetsBinding.instance.removeObserver(this);
  }
}

/// True while [context]'s route is the visible top route (no quiz or viewer
/// pushed over it); false once unmounted.
bool isRouteCurrent(BuildContext context) =>
    context.mounted && (ModalRoute.of(context)?.isCurrent ?? true);
