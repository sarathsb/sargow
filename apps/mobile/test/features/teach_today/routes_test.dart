import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';
import 'package:sargow/features/teach_today/presentation/batch_detail_screen.dart';
import 'package:sargow/features/teach_today/presentation/teach_today_screen.dart';

import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/notifications/data/notifications_repository.dart';

import '../family/fakes.dart';
import '../notifications/fakes.dart';
import 'fakes.dart';

late FakeFamilyApi family;

Future<ProviderContainer> boot(WidgetTester tester, FakeTeachApi api) async {
  FlutterSecureStorage.setMockInitialValues({});
  family = FakeFamilyApi(roles: teacherRoles());
  final container = ProviderContainer(
    overrides: [
      familyApiProvider.overrideWith((ref) {
        // Like the real chain, the client follows the active organisation.
        ref.watch(activeOrganizationIdProvider);
        return family;
      }),
      teachTodayApiProvider.overrideWithValue(api),
      learnRepositoryProvider.overrideWithValue(FakeLearn()),
      notificationsRepositoryProvider.overrideWithValue(
        FakeNotificationsRepository(),
      ),
    ],
  );
  addTearDown(container.dispose);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: Consumer(
        builder: (context, ref, _) =>
            MaterialApp.router(routerConfig: ref.watch(routerProvider)),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await container
      .read(sessionProvider.notifier)
      .setAuthenticated(accessToken: 'a', refreshToken: 'r');
  await tester.pumpAndSettle();
  return container;
}

void main() {
  testWidgets('a teacher-only user lands on the teacher Today', (tester) async {
    final api = FakeTeachApi();
    await boot(tester, api);
    expect(find.byType(TeachTodayScreen), findsOneWidget);
  });

  testWidgets('teacher-only: app bar offers Family, Settings and Sign out', (
    tester,
  ) async {
    await boot(tester, FakeTeachApi());
    expect(find.byType(TeachTodayScreen), findsOneWidget);
    for (final k in ['family', 'notifications', 'settings', 'signout']) {
      expect(find.byKey(Key('home-action-$k')), findsOneWidget);
    }
  });

  testWidgets('a teacher whose membership ends is sent from /teach-today home', (
    tester,
  ) async {
    final c = await boot(tester, FakeTeachApi());
    c.read(routerProvider).go('/teach-today/$orgA/batch/$batchA1');
    await tester.pumpAndSettle();
    expect(find.byType(BatchDetailScreen), findsOneWidget);

    family.roles = const MyRoles(); // student only now
    c.invalidate(rolesProvider);
    await tester.pumpAndSettle();
    expect(
      c.read(routerProvider).routeInformationProvider.value.uri.path,
      '/home',
    );
    expect(find.byType(TeachTodayScreen), findsNothing);
    expect(find.byType(BatchDetailScreen), findsNothing);
    await tester.pump(const Duration(seconds: 30));
  });

  testWidgets('batch route opens the batch for a known org and batch', (
    tester,
  ) async {
    final api = FakeTeachApi();
    final c = await boot(tester, api);
    c.read(routerProvider).go('/teach-today/$orgA/batch/$batchA1');
    await tester.pumpAndSettle();
    expect(find.byType(BatchDetailScreen), findsOneWidget);
    expect(find.text('Class 8 A'), findsWidgets);
    expect(api.rosterCalls, [(orgA, batchA1)]);
  });

  testWidgets('a batch from another centre is not found, no API call', (
    tester,
  ) async {
    final api = FakeTeachApi();
    final c = await boot(tester, api);
    // batchB1 belongs to orgB, not orgA.
    c.read(routerProvider).go('/teach-today/$orgA/batch/$batchB1');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('teach-not-found')), findsOneWidget);
    expect(api.rosterCalls, isEmpty);
  });

  testWidgets('malformed or unknown ids are not found, no API call', (
    tester,
  ) async {
    final api = FakeTeachApi();
    final c = await boot(tester, api);
    c.read(routerProvider).go('/teach-today/not-a-uuid/batch/nope');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('teach-not-found')), findsOneWidget);
    c.read(routerProvider).go(
      '/teach-today/99999999-9999-4999-8999-999999999999/batch/$batchA1',
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('teach-not-found')), findsOneWidget);
    expect(api.rosterCalls, isEmpty);
  });

  test('the temporary role placeholder file is gone', () {
    expect(
      File('lib/features/family/presentation/role_home_placeholders.dart')
          .existsSync(),
      isFalse,
    );
  });
}
