import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/auth/data/password_reset_api.dart';
import 'package:sargow/features/auth/presentation/forgot_password_screen.dart';

class _FakeApi implements PasswordResetApi {
  final asked = <String>[];
  final resets = <(String, String, String)>[];
  Future<void> Function()? reply;

  @override
  Future<void> requestCode(String email) async {
    asked.add(email);
    await reply?.call();
  }

  @override
  Future<void> reset(String email, String code, String password) async {
    resets.add((email, code, password));
    await reply?.call();
  }
}

Future<_FakeApi> _open(WidgetTester tester) async {
  tester.view.physicalSize = const Size(800, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _FakeApi();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        passwordResetApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: const MaterialApp(home: ForgotPasswordScreen()),
    ),
  );
  return api;
}

Finder _field(String label) => find.widgetWithText(TextField, label);

void main() {
  testWidgets('asks for email, then code and new password', (tester) async {
    final api = await _open(tester);
    await tester.enterText(_field('Email'), ' a@b.test ');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    expect(api.asked, ['a@b.test']);

    await tester.enterText(_field('6-digit code'), '123456');
    await tester.enterText(_field('New password'), 'new-password-1');
    await tester.tap(find.text('Set password'));
    await tester.pumpAndSettle();
    expect(api.resets, [('a@b.test', '123456', 'new-password-1')]);
    expect(find.textContaining('Password changed'), findsOneWidget);
  });

  testWidgets('shows an error and keeps the email', (tester) async {
    final api = await _open(tester);
    api.reply = () => Future.error(Exception('down'));
    await tester.enterText(_field('Email'), 'a@b.test');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Could not'), findsOneWidget);
    expect(find.text('a@b.test'), findsOneWidget);
    expect(_field('6-digit code'), findsNothing);
  });

  testWidgets('sends once while a request runs', (tester) async {
    final api = await _open(tester);
    final gate = Completer<void>();
    api.reply = () => gate.future;
    await tester.enterText(_field('Email'), 'a@b.test');
    await tester.tap(find.text('Send code'));
    await tester.pump();
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    expect(api.asked.length, 1);
    gate.complete();
    await tester.pumpAndSettle();
  });
}
