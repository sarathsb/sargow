import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/presentation/family_screen.dart';

import 'fakes.dart';

Widget _app(FakeFamilyApi api) => ProviderScope(
  overrides: [
    familyApiProvider.overrideWithValue(api),
    rolesProvider.overrideWith((ref) async => api.roles),
  ],
  child: const MaterialApp(
    home: Scaffold(
      body: PendingConfirmationsCard(
        pending: [PendingConfirmation(linkId: 'l1', studentDisplayName: 'Anu')],
      ),
    ),
  ),
);

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('Confirm needs the consent box and sends one request', (
    tester,
  ) async {
    final api = FakeFamilyApi(delay: const Duration(milliseconds: 200));
    await tester.pumpWidget(_app(api));
    await tester.pumpAndSettle();

    final confirm = find.byKey(const Key('confirm-l1'));
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);

    await tester.tap(find.byKey(const Key('consent-checkbox')));
    await tester.pump();
    expect(tester.widget<FilledButton>(confirm).onPressed, isNotNull);

    await tester.tap(confirm);
    await tester.tap(confirm, warnIfMissed: false);
    await tester.pumpAndSettle();
    expect(api.confirmed, [('l1', familyConsentVersion)]);
  });
}
