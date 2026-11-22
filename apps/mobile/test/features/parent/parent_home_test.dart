import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/home/presentation/home_shell.dart';
import 'package:sargow/features/parent/data/parent_api.dart';
import 'package:sargow/features/parent/presentation/child_day_card.dart';
import 'package:sargow/features/parent/presentation/parent_home_screen.dart';
import 'package:sargow/features/parent/presentation/week_strip.dart';
import 'package:sargow/features/today/data/today_api.dart';

import '../family/fakes.dart';

const _en = AppStrings(ml: false);
final _now = DateTime(2026, 11, 22, 21);

ChildToday childToday({
  String name = 'Anu',
  int streak = 3,
  int minutes = 0,
  int due = 0,
  int done = 0,
  List<TodayTask> tasks = const [],
  List<PendingHomework> homework = const [],
  List<WeakTopic> weak = const [],
}) => ChildToday(
  studentUserId: 's1',
  displayName: name,
  date: '2026-11-22',
  streak: streak,
  log: DailyLog(activeMinutes: minutes, tasksDue: due, tasksDone: done),
  tasks: tasks,
  pendingHomework: homework,
  weakTopics: weak,
);

List<DayLog> weekOf(List<int> minutes) => [
  for (var i = 0; i < minutes.length; i++)
    DayLog(date: '2026-11-${16 + i}', activeMinutes: minutes[i]),
];

class FakeParentApi implements ParentApi {
  final today = <String, Object>{}; // a ChildToday or an error to throw
  final week = <String, Object>{};
  final todayCalls = <String>[];
  final weekCalls = <String>[];

  @override
  Future<ChildToday> childToday(String id) async {
    todayCalls.add(id);
    final r = today[id]!;
    if (r is ChildToday) return r;
    throw r;
  }

  @override
  Future<List<DayLog>> childWeek(String id) async {
    weekCalls.add(id);
    final r = week[id] ?? weekOf([0, 0, 0, 0, 0, 0, 0]);
    if (r is List<DayLog>) return r;
    throw r;
  }
}

Widget childCard(ChildToday data, {bool ml = false}) => MaterialApp(
  home: Scaffold(
    body: SingleChildScrollView(
      child: ChildDayCard(data: data, s: AppStrings(ml: ml), now: _now),
    ),
  ),
);

ParentOf kid(String id, String name) =>
    ParentOf(studentUserId: id, displayName: name, className: 'Class 8');

Widget screen(FakeParentApi parent, FakeFamilyApi family, {GoRouter? router}) {
  FlutterSecureStorage.setMockInitialValues({});
  return ProviderScope(
    key: UniqueKey(),
    overrides: [
      familyApiProvider.overrideWithValue(family),
      parentApiProvider.overrideWithValue(parent),
      rolesProvider.overrideWith((ref) async => family.roles),
    ],
    child: router != null
        ? MaterialApp.router(routerConfig: router)
        : const MaterialApp(home: ParentHomeScreen()),
  );
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  group('ChildDayCard', () {
    testWidgets('shows name, streak, minutes and done/due when due > 0', (
      tester,
    ) async {
      await tester.pumpWidget(
        childCard(childToday(streak: 4, minutes: 25, due: 3, done: 2)),
      );
      expect(find.text('Anu'), findsOneWidget);
      expect(find.text('4'), findsOneWidget);
      expect(find.text('25 min today'), findsOneWidget);
      expect(find.text('2/3 tasks'), findsOneWidget);
      expect(find.text('No study today'), findsNothing);
    });

    testWidgets('hides the fraction when nothing is due', (tester) async {
      await tester.pumpWidget(childCard(childToday(minutes: 10)));
      expect(find.text('10 min today'), findsOneWidget);
      expect(find.textContaining('/'), findsNothing);
    });

    testWidgets('zero day shows "No study today", never blank', (tester) async {
      await tester.pumpWidget(childCard(childToday()));
      expect(find.text('No study today'), findsOneWidget);
      expect(find.text('0 min today'), findsNothing);
    });

    testWidgets('lists tasks read-only with status chips', (tester) async {
      await tester.pumpWidget(
        childCard(
          childToday(
            due: 2,
            tasks: const [
              TodayTask(
                id: 'a',
                kind: 'TEST',
                title: 'Unit test',
                status: 'DONE',
                route: '/quiz/1',
              ),
              TodayTask(
                id: 'b',
                kind: 'HOMEWORK',
                title: 'Algebra sheet',
                status: 'OVERDUE',
                route: '/institute',
              ),
            ],
          ),
        ),
      );
      expect(find.text('Unit test'), findsOneWidget);
      expect(find.text('Done'), findsOneWidget);
      expect(find.text('Overdue'), findsOneWidget);
      for (final w in tester.widgetList<InkWell>(find.byType(InkWell))) {
        expect(w.onTap, isNull);
      }
    });

    testWidgets('pending homework has relative due labels', (tester) async {
      PendingHomework hw(String t, DateTime? due) =>
          PendingHomework(id: t, title: t, dueAt: due?.toIso8601String());
      await tester.pumpWidget(
        childCard(
          childToday(
            homework: [
              hw('Today hw', DateTime(2026, 11, 22, 23)),
              hw('Tomorrow hw', DateTime(2026, 11, 23, 8)),
              hw('Later hw', DateTime(2026, 11, 26, 8)),
              hw('Late hw', DateTime(2026, 11, 20, 8)),
              hw('Yesterday hw', DateTime(2026, 11, 21, 8)),
              hw('Open hw', null),
            ],
          ),
        ),
      );
      expect(find.text('Pending homework'), findsOneWidget);
      expect(find.text('due today'), findsOneWidget);
      expect(find.text('due tomorrow'), findsOneWidget);
      expect(find.text('due in 4 days'), findsOneWidget);
      expect(find.text('overdue 2 days'), findsOneWidget);
      expect(find.text('overdue 1 day'), findsOneWidget);
      expect(find.text('Open hw'), findsOneWidget);
    });

    testWidgets('weak chapters show as "Needs practice" chips', (tester) async {
      await tester.pumpWidget(
        childCard(
          childToday(
            weak: const [
              WeakTopic(id: 't1', name: 'Fractions'),
              WeakTopic(id: 't2', name: 'Algebra'),
            ],
          ),
        ),
      );
      expect(find.text('Needs practice'), findsOneWidget);
      expect(find.text('Fractions'), findsOneWidget);
      expect(find.text('Algebra'), findsOneWidget);
    });

    testWidgets('Malayalam strings are used when ml is on', (tester) async {
      await tester.pumpWidget(childCard(childToday(), ml: true));
      expect(find.text(const AppStrings(ml: true).parentNoStudy), findsOneWidget);
      expect(find.text('No study today'), findsNothing);
    });
  });

  group('WeekStrip', () {
    Widget strip(List<DayLog> days) =>
        MaterialApp(home: Scaffold(body: WeekStrip(days: days, s: _en)));

    testWidgets('renders 7 cells with weekday initials', (tester) async {
      // 2026-11-16 is a Monday ... 2026-11-22 a Sunday.
      await tester.pumpWidget(strip(weekOf([0, 5, 20, 40, 90, 0, 12])));
      for (var i = 0; i < 7; i++) {
        expect(find.byKey(Key('week-cell-$i')), findsOneWidget);
      }
      expect(find.text('M'), findsOneWidget);
      expect(find.text('T'), findsNWidgets(2));
      expect(find.text('S'), findsNWidgets(2));
    });

    test('bucket boundaries', () {
      expect(weekBucket(0), 0);
      expect(weekBucket(1), 1);
      expect(weekBucket(14), 1);
      expect(weekBucket(15), 2);
      expect(weekBucket(29), 2);
      expect(weekBucket(30), 3);
      expect(weekBucket(59), 3);
      expect(weekBucket(60), 4);
      expect(weekBucket(600), 4);
    });

    testWidgets('cells carry exact minutes in semantics; last is today', (
      tester,
    ) async {
      await tester.pumpWidget(strip(weekOf([0, 5, 20, 40, 90, 0, 12])));
      final handle = tester.ensureSemantics();
      expect(find.bySemanticsLabel(RegExp(r'.*: 90 min$')), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp(r'.*: 12 min$')), findsOneWidget);
      handle.dispose();
      final today = tester.widget<Container>(
        find.byKey(const Key('week-cell-box-6')),
      );
      final other = tester.widget<Container>(
        find.byKey(const Key('week-cell-box-5')),
      );
      expect((today.decoration! as BoxDecoration).border, isNotNull);
      expect((other.decoration! as BoxDecoration).border, isNull);
    });

    testWidgets('cell height grows with the bucket', (tester) async {
      await tester.pumpWidget(strip(weekOf([0, 5, 20, 40, 90, 0, 0])));
      double h(int i) =>
          tester.getSize(find.byKey(Key('week-cell-box-$i'))).height;
      expect(h(0), lessThan(h(1)));
      expect(h(1), lessThan(h(2)));
      expect(h(2), lessThan(h(3)));
      expect(h(3), lessThan(h(4)));
    });
  });

  group('ParentHomeScreen', () {
    testWidgets('shows a card for the selected child and switches child', (
      tester,
    ) async {
      final parent = FakeParentApi()
        ..today['s1'] = childToday(name: 'Anu', minutes: 20)
        ..today['s2'] = childToday(name: 'Binu', minutes: 45);
      final family = FakeFamilyApi(
        roles: MyRoles(
          student: false,
          parentOf: [kid('s1', 'Anu'), kid('s2', 'Binu')],
        ),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('child-chip-s1')), findsOneWidget);
      expect(find.byKey(const Key('child-chip-s2')), findsOneWidget);
      expect(find.text('20 min today'), findsOneWidget);
      expect(parent.todayCalls, ['s1']);
      expect(parent.weekCalls, ['s1']);

      await tester.tap(find.byKey(const Key('child-chip-s2')));
      await tester.pumpAndSettle();
      expect(find.text('45 min today'), findsOneWidget);
      expect(find.text('20 min today'), findsNothing);
      expect(parent.todayCalls, ['s1', 's2']);
      expect(find.byKey(const Key('week-strip')), findsOneWidget);
    });

    testWidgets('one child shows no chips', (tester) async {
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 5);
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('child-chip-s1')), findsNothing);
      expect(find.text('5 min today'), findsOneWidget);
    });

    testWidgets('404 shows the link-removed state and refreshes roles', (
      tester,
    ) async {
      final parent = FakeParentApi()..today['s1'] = dioError(404);
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      expect(find.text('This link was removed'), findsOneWidget);
      expect(find.byKey(const Key('parent-retry')), findsNothing);

      family.roles = const MyRoles(student: false);
      await tester.tap(find.byKey(const Key('link-removed-refresh')));
      await tester.pumpAndSettle();
      expect(find.text('This link was removed'), findsNothing);
      expect(find.byKey(const Key('parent-empty')), findsOneWidget);
    });

    testWidgets('other errors show an error row with Retry', (tester) async {
      final parent = FakeParentApi()..today['s1'] = dioError(500);
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('parent-error')), findsOneWidget);

      parent.today['s1'] = childToday(minutes: 33);
      await tester.tap(find.byKey(const Key('parent-retry')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('parent-error')), findsNothing);
      expect(find.text('33 min today'), findsOneWidget);
    });

    testWidgets('empty state offers Enter a code, which opens /family', (
      tester,
    ) async {
      final router = GoRouter(
        routes: [
          GoRoute(path: '/', builder: (_, _) => const ParentHomeScreen()),
          GoRoute(
            path: '/family',
            builder: (_, _) => const Scaffold(body: Text('family-route')),
          ),
        ],
      );
      final family = FakeFamilyApi(roles: const MyRoles(student: false));
      await tester.pumpWidget(screen(FakeParentApi(), family, router: router));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('parent-empty')), findsOneWidget);
      await tester.tap(find.text('Enter a code'));
      await tester.pumpAndSettle();
      expect(find.text('family-route'), findsOneWidget);
    });

    testWidgets('pending confirmations card shows with the child card', (
      tester,
    ) async {
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 5);
      final family = FakeFamilyApi(
        roles: MyRoles(
          student: false,
          parentOf: [kid('s1', 'Anu')],
          pendingConfirmations: const [
            PendingConfirmation(linkId: 'l1', studentDisplayName: 'Binu'),
          ],
        ),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      expect(find.byType(ChildDayCard), findsOneWidget);
      expect(find.byKey(const Key('confirm-l1')), findsOneWidget);
    });

    testWidgets('only pending confirmations: card, no empty state', (
      tester,
    ) async {
      final family = FakeFamilyApi(
        roles: const MyRoles(
          student: false,
          pendingConfirmations: [
            PendingConfirmation(linkId: 'l1', studentDisplayName: 'Binu'),
          ],
        ),
      );
      await tester.pumpWidget(screen(FakeParentApi(), family));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('confirm-l1')), findsOneWidget);
      expect(find.byKey(const Key('parent-empty')), findsNothing);
    });

    testWidgets('pull to refresh refetches both endpoints', (tester) async {
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 5);
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      await tester.fling(
        find.byType(ListView).first,
        const Offset(0, 400),
        1000,
      );
      await tester.pumpAndSettle();
      expect(parent.todayCalls.length, 2);
      expect(parent.weekCalls.length, 2);
    });

    testWidgets('birth-year sheet is shown for a parent-only user', (
      tester,
    ) async {
      final family = FakeFamilyApi(
        roles: MyRoles(
          student: false,
          needsBirthYear: true,
          parentOf: [kid('s1', 'Anu')],
        ),
      );
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 5);
      await tester.pumpWidget(screen(parent, family));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('birth-year-field')), findsOneWidget);
    });
  });

  group('router', () {
    testWidgets('parent-only user never renders HomeShell', (tester) async {
      final gate = Completer<void>();
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 7);
      FlutterSecureStorage.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          familyApiProvider.overrideWithValue(family),
          parentApiProvider.overrideWithValue(parent),
          rolesProvider.overrideWith((ref) async {
            await gate.future;
            return family.roles;
          }),
        ],
      );
      addTearDown(container.dispose);
      var sawShell = false;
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
      await tester.pump();
      await tester.pump();
      sawShell |= find.byType(HomeShell).evaluate().isNotEmpty;
      expect(find.byType(CircularProgressIndicator), findsWidgets);

      gate.complete();
      for (var i = 0; i < 5; i++) {
        await tester.pump();
        sawShell |= find.byType(HomeShell).evaluate().isNotEmpty;
      }
      await tester.pumpAndSettle();
      expect(sawShell, isFalse);
      expect(find.byType(ParentHomeScreen), findsOneWidget);
      expect(find.text('7 min today'), findsOneWidget);
    });

    testWidgets('a roles load error falls back to /home', (tester) async {
      final family = FakeFamilyApi();
      FlutterSecureStorage.setMockInitialValues({});
      final container = ProviderContainer(
        overrides: [
          familyApiProvider.overrideWithValue(family),
          rolesProvider.overrideWith((ref) async => throw dioError(500)),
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
      final router = container.read(routerProvider);
      expect(router.routeInformationProvider.value.uri.path, '/home');
      expect(find.byType(ParentHomeScreen), findsNothing);
    });
  });
}
