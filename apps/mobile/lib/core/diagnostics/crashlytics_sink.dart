import 'dart:async';

import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart';

import 'crash_reporter.dart';

/// Needs Firebase to be initialised. No user id or custom keys are ever set:
/// learners include children (DPDP).
Future<CrashSink?> crashlyticsSink() async {
  final mobile =
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);
  if (!mobile) return null;
  try {
    final crashlytics = FirebaseCrashlytics.instance;
    // Developer builds would drown out real crashes.
    await crashlytics.setCrashlyticsCollectionEnabled(!kDebugMode);
    return _CrashlyticsSink(crashlytics);
  } catch (e) {
    debugPrint('Crash reporting unavailable: $e');
    return null;
  }
}

class _CrashlyticsSink implements CrashSink {
  _CrashlyticsSink(this._crashlytics);
  final FirebaseCrashlytics _crashlytics;

  @override
  void record(
    Object error,
    StackTrace? stack, {
    required bool fatal,
    String? reason,
  }) {
    unawaited(
      _crashlytics.recordError(error, stack, fatal: fatal, reason: reason),
    );
  }
}
