import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/auth/data/google_auth.dart';
import 'package:sargow/features/auth/presentation/google_button.dart';

class _FakeGoogle implements GoogleAuth {
  _FakeGoogle(this.reply);
  Future<String?> Function() reply;

  @override
  Future<String?> idToken() => reply();
}

Future<List<String>> _pump(
  WidgetTester tester, {
  GoogleAuth? google,
  Object? signInError,
}) async {
  final tokens = <String>[];
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        googleAuthProvider.overrideWithValue(google),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: GoogleButton(
            onToken: (token) async {
              tokens.add(token);
              if (signInError != null) throw signInError;
            },
          ),
        ),
      ),
    ),
  );
  return tokens;
}

Future<void> _tap(WidgetTester tester) async {
  await tester.tap(find.text('Continue with Google'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('hidden where Google sign-in is not available', (tester) async {
    await _pump(tester);
    expect(find.text('Continue with Google'), findsNothing);
  });

  testWidgets('passes the Google token on', (tester) async {
    final tokens = await _pump(tester, google: _FakeGoogle(() async => 'tok'));
    await _tap(tester);
    expect(tokens, ['tok']);
  });

  testWidgets('closing the account picker is not an error', (tester) async {
    final tokens = await _pump(tester, google: _FakeGoogle(() async => null));
    await _tap(tester);
    expect(tokens, isEmpty);
    expect(find.textContaining('did not work'), findsNothing);
  });

  testWidgets('a failure is shown', (tester) async {
    await _pump(tester, google: _FakeGoogle(() async => throw Exception('x')));
    await _tap(tester);
    expect(find.text('Google sign-in did not work. Try again.'), findsOneWidget);
  });

  testWidgets('an existing password account is told to use it', (tester) async {
    final request = RequestOptions(path: '/');
    await _pump(
      tester,
      google: _FakeGoogle(() async => 'tok'),
      signInError: DioException(
        requestOptions: request,
        response: Response(requestOptions: request, statusCode: 409),
      ),
    );
    await _tap(tester);
    expect(
      find.text('This email already has an account. Sign in with your password.'),
      findsOneWidget,
    );
  });
}
