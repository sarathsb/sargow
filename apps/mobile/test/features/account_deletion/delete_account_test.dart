import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/account_deletion/data/account_deletion_api.dart';
import 'package:sargow/features/account_deletion/presentation/delete_account_screen.dart';
import 'package:sargow/features/account_deletion/presentation/pending_deletion_dialog.dart';
import 'package:sargow/features/auth/application/sign_out.dart';

class _FakeApi implements AccountDeletionApi {
  final requests = <(String?, String?)>[];
  var codes = 0;

  @override
  Future<void> sendCode() async => codes++;

  @override
  Future<DateTime> request({String? password, String? code}) async {
    requests.add((password, code));
    return DateTime.utc(2027, 1, 3, 6);
  }

  @override
  Future<void> cancel(String accessToken) async {}
}

var _signedOut = 0;

Future<_FakeApi> _open(WidgetTester tester, Widget home, {bool enabled = true}) async {
  tester.view.physicalSize = const Size(800, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  _signedOut = 0;
  final api = _FakeApi();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        accountDeletionApiProvider.overrideWithValue(api),
        accountDeletionEnabledProvider.overrideWithValue(enabled),
        signOutProvider.overrideWithValue(() async => _signedOut++),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: MaterialApp(home: Scaffold(body: home)),
    ),
  );
  return api;
}

FilledButton _delete(WidgetTester tester) => tester.widget<FilledButton>(
    find.widgetWithText(FilledButton, 'Delete my account'));

void main() {
  testWidgets('needs a password before the button works', (tester) async {
    await _open(tester, const DeleteAccountScreen());
    expect(_delete(tester).onPressed, isNull);
    await tester.enterText(find.byType(TextField), 'secret-pass');
    await tester.pump();
    expect(_delete(tester).onPressed, isNotNull);
  });

  testWidgets('shows the removal date, then signs out', (tester) async {
    final api = await _open(tester, const DeleteAccountScreen());
    await tester.enterText(find.byType(TextField), 'secret-pass');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Delete my account'));
    // The button's busy dots keep animating behind the dialog, so settle by time.
    await tester.pump(const Duration(milliseconds: 600));
    expect(api.requests, [('secret-pass', null)]);
    expect(find.textContaining('3 Jan 2027'), findsOneWidget);
    expect(_signedOut, 0);
    await tester.tap(find.text('OK'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(_signedOut, 1);
  });

  testWidgets('can use an emailed code instead', (tester) async {
    final api = await _open(tester, const DeleteAccountScreen());
    await tester.tap(find.text('No password? Email me a code'));
    await tester.pumpAndSettle();
    expect(api.codes, 1);
    await tester.enterText(find.byType(TextField), '123456');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Delete my account'));
    // The button's busy dots keep animating behind the dialog, so settle by time.
    await tester.pump(const Duration(milliseconds: 600));
    expect(api.requests, [(null, '123456')]);
  });

  testWidgets('the settings entry is hidden in demo mode', (tester) async {
    await _open(tester, const DeleteAccountTile(), enabled: false);
    expect(find.text('Delete account'), findsNothing);
  });

  testWidgets('asks to keep the account when deletion is pending', (tester) async {
    bool? keep;
    await _open(
      tester,
      Builder(
        builder: (context) => TextButton(
          onPressed: () async => keep = await askToKeepAccount(
            context,
            const AppStrings(ml: false),
            DateTime.utc(2027, 1, 3, 6),
          ),
          child: const Text('go'),
        ),
      ),
    );
    await tester.tap(find.text('go'));
    await tester.pumpAndSettle();
    expect(find.textContaining('3 Jan 2027'), findsOneWidget);
    await tester.tap(find.text('Keep my account'));
    await tester.pumpAndSettle();
    expect(keep, isTrue);
  });
}
