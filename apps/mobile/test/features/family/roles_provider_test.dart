import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/family/presentation/birth_year_sheet.dart';
import 'package:sargow/features/family/presentation/role_widgets.dart';

import 'fakes.dart';

const _parent = ParentOf(studentUserId: 's1', displayName: 'Anu');
const _teacher = TeacherIn(orgId: 'o1', orgName: 'Centre', batches: []);

Widget _app(Widget child, {required FakeFamilyApi api}) {
  return ProviderScope(
    overrides: [
      familyApiProvider.overrideWithValue(api),
      // The real provider only calls the API for a signed-in session.
      rolesProvider.overrideWith((ref) async => api.roles),
    ],
    child: MaterialApp(home: Scaffold(body: child)),
  );
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  group('MyRoles', () {
    test('homeRouteFor maps each role to its home', () {
      const roles = MyRoles();
      expect(roles.homeRouteFor(AppRole.student), '/home');
      expect(roles.homeRouteFor(AppRole.parent), '/parent');
      expect(roles.homeRouteFor(AppRole.teacher), '/teach-today');
    });

    test('availableRoles derives from the API payload', () {
      expect(const MyRoles(student: true).availableRoles, [AppRole.student]);
      expect(
        const MyRoles(student: true, parentOf: [_parent]).availableRoles,
        [AppRole.student, AppRole.parent],
      );
      expect(
        const MyRoles(
          student: false,
          pendingConfirmations: [
            PendingConfirmation(linkId: 'l', studentDisplayName: 'A'),
          ],
        ).availableRoles,
        [AppRole.parent],
      );
      expect(
        const MyRoles(
          student: true,
          parentOf: [_parent],
          teacherIn: [_teacher],
        ).availableRoles,
        [AppRole.student, AppRole.parent, AppRole.teacher],
      );
    });

    test('fromJson reads the /me/roles payload', () {
      final roles = MyRoles.fromJson({
        'student': false,
        'needsBirthYear': true,
        'limited': true,
        'parentOf': [
          {'studentUserId': 's1', 'displayName': 'Anu', 'className': null},
        ],
        'pendingConfirmations': [
          {'linkId': 'l1', 'studentDisplayName': 'Anu'},
        ],
        'teacherIn': [
          {
            'orgId': 'o',
            'orgName': 'Centre',
            'batches': [
              {'id': 'b', 'name': 'Batch A'},
            ],
          },
        ],
      });
      expect(roles.needsBirthYear, isTrue);
      expect(roles.limited, isTrue);
      expect(roles.parentOf.single.className, isNull);
      expect(roles.teacherIn.single.batches.single.name, 'Batch A');
    });

    test('resolveActiveRole prefers the stored role when still available', () {
      const available = [AppRole.student, AppRole.parent];
      expect(resolveActiveRole(AppRole.parent, available), AppRole.parent);
      expect(resolveActiveRole(AppRole.teacher, available), AppRole.student);
      expect(resolveActiveRole(null, available), AppRole.student);
      expect(resolveActiveRole(AppRole.student, const []), isNull);
    });
  });

  group('activeRoleProvider', () {
    test('persists the chosen role', () async {
      final container = ProviderContainer();
      addTearDown(container.dispose);
      await container.read(activeRoleProvider.notifier).set(AppRole.teacher);
      expect(container.read(activeRoleProvider), AppRole.teacher);
      const storage = FlutterSecureStorage();
      expect(await storage.read(key: kActiveRoleKey), 'teacher');
    });

    test('is cleared on sign-out', () async {
      final container = ProviderContainer();
      addTearDown(container.dispose);
      final session = container.read(sessionProvider.notifier);
      await session.setAuthenticated(accessToken: 'a', refreshToken: 'r');
      await container.read(activeRoleProvider.notifier).set(AppRole.parent);
      await session.signOut();
      await Future<void>.delayed(Duration.zero);
      expect(container.read(activeRoleProvider), isNull);
      expect(await const FlutterSecureStorage().read(key: kActiveRoleKey), isNull);
    });
  });

  group('RoleSwitcher', () {
    testWidgets('is hidden when only one role is available', (tester) async {
      final api = FakeFamilyApi(roles: const MyRoles(student: true));
      await tester.pumpWidget(_app(const RoleSwitcher(), api: api));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('role-switcher')), findsNothing);
    });

    testWidgets('shows every role when more than one is available', (
      tester,
    ) async {
      final api = FakeFamilyApi(
        roles: const MyRoles(student: true, parentOf: [_parent]),
      );
      await tester.pumpWidget(_app(const RoleSwitcher(), api: api));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('role-switcher')), findsOneWidget);
      expect(find.text('Student'), findsOneWidget);
      expect(find.text('Parent'), findsOneWidget);
    });
  });

  group('birth year', () {
    test('parseBirthYear accepts 1950..current year only', () {
      final now = DateTime(2026, 11, 22);
      expect(parseBirthYear('2010', now: now), 2010);
      expect(parseBirthYear('1950', now: now), 1950);
      expect(parseBirthYear('2026', now: now), 2026);
      expect(parseBirthYear('1949', now: now), isNull);
      expect(parseBirthYear('2027', now: now), isNull);
      expect(parseBirthYear('abc', now: now), isNull);
      expect(parseBirthYear('', now: now), isNull);
    });

    testWidgets('sheet is shown when needsBirthYear and rejects bad years', (
      tester,
    ) async {
      final api = FakeFamilyApi(roles: const MyRoles(needsBirthYear: true));
      await tester.pumpWidget(
        _app(const BirthYearGate(child: Text('home')), api: api),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('birth-year-field')), findsOneWidget);

      await tester.enterText(find.byKey(const Key('birth-year-field')), '1900');
      await tester.tap(find.byKey(const Key('birth-year-save')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('birth-year-field')), findsOneWidget);
      expect(find.textContaining('1950'), findsWidgets);
      expect(api.birthYears, isEmpty);

      await tester.enterText(find.byKey(const Key('birth-year-field')), '2011');
      await tester.tap(find.byKey(const Key('birth-year-save')));
      await tester.pumpAndSettle();
      expect(api.birthYears, [2011]);
      expect(find.byKey(const Key('birth-year-field')), findsNothing);
    });

    testWidgets('is not shown when the birth year is already known', (
      tester,
    ) async {
      final api = FakeFamilyApi(roles: const MyRoles(needsBirthYear: false));
      await tester.pumpWidget(
        _app(const BirthYearGate(child: Text('home')), api: api),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('birth-year-field')), findsNothing);
    });

    testWidgets('a locked birth year shows a friendly message', (tester) async {
      final api = FakeFamilyApi(
        roles: const MyRoles(needsBirthYear: true),
        birthYearError: dioError(409, code: 'BIRTH_YEAR_LOCKED'),
      );
      await tester.pumpWidget(
        _app(const BirthYearGate(child: Text('home')), api: api),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('birth-year-field')), '2011');
      await tester.tap(find.byKey(const Key('birth-year-save')));
      await tester.pumpAndSettle();
      expect(
        find.text(const AppStrings(ml: false).birthYearLocked),
        findsOneWidget,
      );
    });
  });

  group('familyFailureFrom', () {
    test('maps API status codes to friendly failures', () {
      expect(familyFailureFrom(dioError(410)), FamilyFailure.gone);
      expect(
        familyFailureFrom(dioError(409), call: FamilyCall.accept),
        FamilyFailure.tooManyParents,
      );
      expect(
        familyFailureFrom(dioError(409), call: FamilyCall.confirm),
        FamilyFailure.tooManyParents,
      );
      expect(
        familyFailureFrom(dioError(400), call: FamilyCall.accept),
        FamilyFailure.ownCode,
      );
      expect(familyFailureFrom(dioError(404)), FamilyFailure.notFound);
      expect(
        familyFailureFrom(dioError(409, code: 'BIRTH_YEAR_LOCKED')),
        FamilyFailure.birthYearLocked,
      );
      expect(familyFailureFrom(StateError('x')), FamilyFailure.other);
      expect(
        familyFailureFrom(
          DioException(requestOptions: RequestOptions(path: '/')),
        ),
        FamilyFailure.other,
      );
    });

    test('409 on create is too many open invites, not too many parents', () {
      expect(
        familyFailureFrom(dioError(409), call: FamilyCall.createInvite),
        FamilyFailure.tooManyInvites,
      );
    });

    test('unrelated 409 and 400 fall back to the generic failure', () {
      expect(familyFailureFrom(dioError(409)), FamilyFailure.other);
      expect(familyFailureFrom(dioError(400)), FamilyFailure.other);
      expect(
        familyFailureFrom(dioError(400), call: FamilyCall.confirm),
        FamilyFailure.other,
      );
      expect(
        familyFailureFrom(
          dioError(400, code: 'VALIDATION_ERROR'),
          call: FamilyCall.accept,
        ),
        FamilyFailure.other,
      );
    });

    test('PARENT_MUST_BE_ADULT is read from the error code, not the status', () {
      for (final call in FamilyCall.values) {
        expect(
          familyFailureFrom(
            dioError(403, code: 'PARENT_MUST_BE_ADULT'),
            call: call,
          ),
          FamilyFailure.parentMustBeAdult,
        );
      }
      expect(familyFailureFrom(dioError(403)), FamilyFailure.other);
    });

    test('every failure has an English and a Malayalam message', () {
      for (final f in FamilyFailure.values) {
        final en = const AppStrings(ml: false).familyFailure(f);
        final ml = const AppStrings(ml: true).familyFailure(f);
        expect(en, isNotEmpty);
        expect(ml, isNotEmpty);
        expect(ml, isNot(en));
      }
      const s = AppStrings(ml: false);
      expect(
        s.familyFailure(FamilyFailure.gone),
        isNot(s.familyFailure(FamilyFailure.tooManyParents)),
      );
    });
  });
}
