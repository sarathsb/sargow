import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/presentation/family_screen.dart';

import 'fakes.dart';

const _one = [PendingConfirmation(linkId: 'l1', studentDisplayName: 'Anu')];
const _two = [
  PendingConfirmation(linkId: 'l1', studentDisplayName: 'Anu'),
  PendingConfirmation(linkId: 'l2', studentDisplayName: 'Manu'),
];

Widget _app(
  FakeFamilyApi api, {
  List<PendingConfirmation> pending = _one,
}) => ProviderScope(
  overrides: [
    familyApiProvider.overrideWithValue(api),
    rolesProvider.overrideWith((ref) async => api.roles),
  ],
  child: MaterialApp(
    home: Scaffold(
      body: SingleChildScrollView(
        child: PendingConfirmationsCard(pending: pending),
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

  testWidgets('consent is asked again for each child after a confirm', (
    tester,
  ) async {
    final api = FakeFamilyApi();
    await tester.pumpWidget(_app(api, pending: _two));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('consent-checkbox')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('confirm-l1')));
    await tester.pumpAndSettle();
    expect(api.confirmed, [('l1', familyConsentVersion)]);

    final box = tester.widget<CheckboxListTile>(
      find.byKey(const Key('consent-checkbox')),
    );
    expect(box.value, isFalse);
    expect(
      tester.widget<FilledButton>(find.byKey(const Key('confirm-l2'))).onPressed,
      isNull,
    );
  });

  testWidgets(
    'PARENT_MUST_BE_ADULT on confirm asks for the birth year and retries once',
    (tester) async {
      final api = FakeFamilyApi()
        ..confirmFailures.add(dioError(403, code: 'PARENT_MUST_BE_ADULT'));
      await tester.pumpWidget(_app(api));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('consent-checkbox')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('confirm-l1')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('birth-year-field')), findsOneWidget);
      await tester.enterText(find.byKey(const Key('birth-year-field')), '1985');
      await tester.tap(find.byKey(const Key('birth-year-save')));
      await tester.pumpAndSettle();

      expect(api.birthYears, [1985]);
      expect(api.confirmCalls, 2);
      expect(api.confirmed, [('l1', familyConsentVersion)]);
    },
  );

  testWidgets('a 409 on create says too many open invites', (tester) async {
    final api = FakeFamilyApi()..createInviteError = dioError(409);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          familyApiProvider.overrideWithValue(api),
          rolesProvider.overrideWith((ref) async => api.roles),
        ],
        child: const MaterialApp(home: FamilyScreen()),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('family-create-invite')));
    await tester.pumpAndSettle();
    const s = AppStrings(ml: false);
    expect(
      find.text(s.familyFailure(FamilyFailure.tooManyInvites)),
      findsOneWidget,
    );
    expect(
      find.text(s.familyFailure(FamilyFailure.tooManyParents)),
      findsNothing,
    );
    expect(
      s.familyFailure(FamilyFailure.tooManyInvites),
      'You already have 3 open invites — delete one first',
    );
  });
}
