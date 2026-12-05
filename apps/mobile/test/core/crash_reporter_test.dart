import 'dart:ui';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/diagnostics/crash_reporter.dart';

class _Sink implements CrashSink {
  final reports = <({Object error, bool fatal, String? reason})>[];

  @override
  void record(
    Object error,
    StackTrace? stack, {
    required bool fatal,
    String? reason,
  }) => reports.add((error: error, fatal: fatal, reason: reason));
}

void main() {
  late FlutterExceptionHandler? previousFlutter;
  late ErrorCallback? previousPlatform;
  late _Sink sink;

  setUp(() {
    previousFlutter = FlutterError.onError;
    previousPlatform = PlatformDispatcher.instance.onError;
    FlutterError.onError = (_) {};
    sink = _Sink();
    installCrashHandlers(sink);
  });

  tearDown(() {
    FlutterError.onError = previousFlutter;
    PlatformDispatcher.instance.onError = previousPlatform;
    resetCrashSink();
  });

  test('records errors thrown inside the framework as fatal', () {
    FlutterError.onError!(FlutterErrorDetails(exception: StateError('build')));
    expect(sink.reports.single.fatal, isTrue);
  });

  test('records uncaught async errors and keeps the app running', () {
    final handled = PlatformDispatcher.instance.onError!(
      StateError('async'),
      StackTrace.current,
    );
    expect(handled, isTrue);
    expect(sink.reports.single.fatal, isTrue);
  });

  test('records a swallowed error as non-fatal', () {
    reportError(StateError('quiet'), StackTrace.current, reason: 'sync locale');
    expect(sink.reports.single.fatal, isFalse);
    expect(sink.reports.single.reason, 'sync locale');
  });

  test('keeps personal data out of reports', () {
    reportError(
      DioException(
        requestOptions: RequestOptions(
          path: '/search',
          method: 'GET',
          queryParameters: {'q': 'anu@example.com'},
          data: {'password': 'secret'},
        ),
        type: DioExceptionType.connectionTimeout,
      ),
      null,
    );
    reportError(const FormatException('Bad number', '9876543210'), null);
    final sent = sink.reports.map((r) => r.error.toString()).join(' ');
    expect(sent, contains('GET /search'));
    expect(sent, contains('Bad number'));
    expect(sent, isNot(matches('anu@|secret|9876543210')));
  });

  test('a failing sink never throws back into the app', () {
    installCrashHandlers(_Throws());
    expect(() => reportError(StateError('x'), null), returnsNormally);
  });
}

class _Throws implements CrashSink {
  @override
  void record(
    Object error,
    StackTrace? stack, {
    required bool fatal,
    String? reason,
  }) => throw StateError('sink');
}
