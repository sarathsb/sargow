import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/report/data/report_api.dart';
import 'package:sargow/features/report/presentation/report_sheet.dart';

class _FakeApi implements ReportApi {
  final sent = <(String, String, String?)>[];
  Future<bool> Function()? reply;

  @override
  Future<bool> send(String questionId, String reason, String? details) {
    sent.add((questionId, reason, details));
    return reply?.call() ?? Future.value(false);
  }
}

Future<_FakeApi> _open(WidgetTester tester, {bool enabled = true}) async {
  tester.view.physicalSize = const Size(800, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _FakeApi();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        reportApiProvider.overrideWithValue(api),
        reportEnabledProvider.overrideWithValue(enabled),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: const MaterialApp(
        home: Scaffold(body: ReportQuestionButton(questionId: 'q1')),
      ),
    ),
  );
  if (enabled) {
    await tester.tap(find.text('Report'));
    await tester.pumpAndSettle();
  }
  return api;
}

Finder get _send => find.widgetWithText(FilledButton, 'Send report');

/// Lets the toast finish so no timer is left behind.
Future<void> _drain(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 8));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('a withdrawn question says so instead of retry', (tester) async {
    final api = await _open(tester);
    final request = RequestOptions(path: '/');
    api.reply = () => Future.error(DioException(
      requestOptions: request,
      response: Response(requestOptions: request, statusCode: 404),
    ));
    await tester.tap(find.text('Wrong answer'));
    await tester.pump();
    await tester.tap(_send);
    await tester.pumpAndSettle();
    expect(find.text('This question is no longer available.'), findsOneWidget);
    expect(find.text('Could not send. Try again.'), findsNothing);
  });

  testWidgets('send stays disabled until a reason is chosen', (tester) async {
    await _open(tester);
    expect(tester.widget<FilledButton>(_send).onPressed, isNull);
    await tester.tap(find.text('Wrong answer'));
    await tester.pump();
    expect(tester.widget<FilledButton>(_send).onPressed, isNotNull);
  });

  testWidgets('sends the chosen reason and note', (tester) async {
    final api = await _open(tester);
    await tester.tap(find.text('Spelling mistake'));
    await tester.enterText(find.byType(TextField), '  B is right  ');
    await tester.pump();
    await tester.tap(_send);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(api.sent, [('q1', 'TYPO', 'B is right')]);
    expect(find.text("Thanks, we'll check it"), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('shows already reported', (tester) async {
    final api = await _open(tester);
    api.reply = () async => true;
    await tester.tap(find.text('Other'));
    await tester.pump();
    await tester.tap(_send);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text("You've already reported this"), findsOneWidget);
    await _drain(tester);
  });

  testWidgets('keeps the note and shows an error on failure', (tester) async {
    final api = await _open(tester);
    api.reply = () async => throw Exception('offline');
    await tester.tap(find.text('Other'));
    await tester.enterText(find.byType(TextField), 'keep me');
    await tester.pump();
    await tester.tap(_send);
    await tester.pumpAndSettle();
    expect(find.text('Could not send. Try again.'), findsOneWidget);
    expect(find.text('keep me'), findsOneWidget);
    expect(tester.widget<FilledButton>(_send).onPressed, isNotNull);
  });

  testWidgets('limits the note to 500 characters', (tester) async {
    await _open(tester);
    expect(tester.widget<TextField>(find.byType(TextField)).maxLength, 500);
  });

  testWidgets('sends once on double tap', (tester) async {
    final api = await _open(tester);
    final pending = Completer<bool>();
    api.reply = () => pending.future;
    await tester.tap(find.text('Other'));
    await tester.pump();
    await tester.tap(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    await tester.tap(find.byType(FilledButton));
    expect(api.sent, hasLength(1));
    pending.complete(false);
    await tester.pump();
    await _drain(tester);
  });

  testWidgets('is hidden in demo mode', (tester) async {
    await _open(tester, enabled: false);
    expect(find.text('Report'), findsNothing);
  });
}
