import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

/// Where reports go. Crashlytics in the app, a fake in tests.
abstract interface class CrashSink {
  void record(
    Object error,
    StackTrace? stack, {
    required bool fatal,
    String? reason,
  });
}

CrashSink? _sink;

/// Catches what nothing else did. Without a sink, errors are only printed.
void installCrashHandlers(CrashSink? sink) {
  _sink = sink;
  final present = FlutterError.onError;
  FlutterError.onError = (details) {
    present?.call(details);
    _send(details.exception, details.stack, fatal: !details.silent);
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    debugPrint('Uncaught: ${_scrub(error)}\n$stack');
    _send(error, stack, fatal: true);
    return true;
  };
}

/// For errors the app recovers from but we still want to hear about.
void reportError(Object error, StackTrace? stack, {String? reason}) {
  // A request cancelled on purpose (demo mode) is not a fault.
  if (error is DioException && error.type == DioExceptionType.cancel) return;
  debugPrint('${reason ?? 'Error'}: ${_scrub(error)}');
  _send(error, stack, fatal: false, reason: reason);
}

@visibleForTesting
void resetCrashSink() => _sink = null;

void _send(
  Object error,
  StackTrace? stack, {
  required bool fatal,
  String? reason,
}) {
  try {
    _sink?.record(_scrub(error), stack, fatal: fatal, reason: reason);
  } catch (e) {
    debugPrint('Crash report failed: $e');
  }
}

/// Learners include children (DPDP): drop request data and parsed input,
/// which can hold names, phone numbers or search words.
Object _scrub(Object error) {
  if (error is DioException) {
    final request = error.requestOptions;
    final path = request.path.split('?').first;
    return 'DioException ${error.type.name} ${request.method} $path '
        '${error.response?.statusCode ?? ''}';
  }
  if (error is FormatException) return 'FormatException: ${error.message}';
  return error;
}

/// Replaces the grey or red box a failed widget leaves in a release build.
Widget brokenWidget(FlutterErrorDetails details) => const Material(
  color: Colors.transparent,
  child: Center(
    child: Padding(
      padding: EdgeInsets.all(16),
      child: Text(
        'Something went wrong here.\nഇവിടെ ഒരു പിശക് സംഭവിച്ചു.',
        textAlign: TextAlign.center,
        textDirection: TextDirection.ltr,
      ),
    ),
  ),
);
