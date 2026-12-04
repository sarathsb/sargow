import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/ui/loading.dart';
import 'package:sargow/core/config/app_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/features/institute/presentation/institute_exams_screen.dart';
import 'package:sargow/core/session/session_provider.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/home/presentation/home_shell.dart';
import 'package:sargow/features/parent/application/parent_providers.dart';
import 'package:sargow/features/parent/data/parent_api.dart';
import 'package:sargow/features/parent/presentation/child_day_card.dart';
import 'package:sargow/features/parent/presentation/parent_home_screen.dart';
import 'package:sargow/features/parent/presentation/week_strip.dart';
import 'package:sargow/features/today/data/today_api.dart';
import 'package:sargow/features/today/presentation/task_widgets.dart';

import 'package:sargow/features/auth/presentation/login_screen.dart';
import 'package:sargow/features/family/presentation/family_screen.dart';
import 'package:sargow/features/more/presentation/more_screens.dart';
import 'package:sargow/features/notifications/data/notifications_repository.dart';

import '../family/fakes.dart';
import '../notifications/fakes.dart';

const _en = AppStrings(ml: false);
// 21:00 IST on 22 Nov, as a UTC instant so the tests do not depend on the
// device's time zone.
final _now = DateTime.utc(2026, 11, 22, 15, 30);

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
        childCard(
          childToday(
            streak: 4,
            minutes: 25,
            tasks: [
              for (final (i, st) in ['DONE', 'DONE', 'TODO'].indexed)
                TodayTask(
                  id: '$i',
                  kind: 'HOMEWORK',
                  title: 'T$i',
                  status: st,
                  route: '/planner',
                ),
            ],
          ),
        ),
      );
      expect(find.text('Anu'), findsOneWidget);
      expect(find.text('4'), findsOneWidget);
      expect(find.text('25 min today'), findsOneWidget);
      expect(find.text('2/3 tasks'), findsOneWidget);
      expect(find.text('No study today'), findsNothing);
    });

    testWidgets('fraction comes from the tasks list, not the log counters', (
      tester,
    ) async {
      TodayTask task(String id, String status, {String kind = 'HOMEWORK'}) =>
          TodayTask(
            id: id,
            kind: kind,
            title: 'T$id',
            status: status,
            route: '/planner',
          );
      // The log says 2 done of 1 due; the list says 1 of 3.
      await tester.pumpWidget(
        childCard(
          childToday(
            minutes: 5,
            due: 1,
            done: 2,
            tasks: [
              task('a', 'DONE'),
              task('b', 'TODO'),
              task('c', 'OVERDUE'),
              task('d', 'TODO', kind: 'SUGGESTED'),
            ],
          ),
        ),
      );
      expect(find.text('1/3 tasks'), findsOneWidget);
      expect(find.text('2/1 tasks'), findsNothing);
    });

    test('taskProgress counts non-suggested tasks; done never exceeds due', () {
      TodayTask task(String status, String kind) => TodayTask(
        id: status + kind,
        kind: kind,
        title: 't',
        status: status,
        route: '',
      );
      final p = taskProgress([
        task('DONE', 'TEST'),
        task('DONE', 'PLANNER'),
        task('TODO', 'HOMEWORK'),
        task('DONE', 'SUGGESTED'),
      ]);
      expect(p.due, 3);
      expect(p.done, 2);
      expect(taskProgress(const []).due, 0);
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
      expect(
        tester
            .widgetList<InkWell>(find.byType(InkWell))
            .where((w) => w.onTap != null),
        isEmpty,
      );
    });

    testWidgets('pending homework has relative due labels', (tester) async {
      PendingHomework hw(String t, DateTime? due) =>
          PendingHomework(id: t, title: t, dueAt: due?.toIso8601String());
      await tester.pumpWidget(
        childCard(
          childToday(
            homework: [
              hw('Today hw', DateTime.utc(2026, 11, 22, 17, 30)),
              hw('Tomorrow hw', DateTime.utc(2026, 11, 23, 2, 30)),
              hw('Later hw', DateTime.utc(2026, 11, 26, 2, 30)),
              hw('Late hw', DateTime.utc(2026, 11, 20, 2, 30)),
              hw('Yesterday hw', DateTime.utc(2026, 11, 21, 2, 30)),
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

    testWidgets('due days are counted on the IST calendar, not the device calendar', (
      tester,
    ) async {
      // 19:00 UTC on 22 Nov is 00:30 IST on 23 Nov (a parent in Dubai or the
      // US still sees 22 Nov locally).
      final nowUtc = DateTime.utc(2026, 11, 22, 19);
      PendingHomework hw(String t, String due) =>
          PendingHomework(id: t, title: t, dueAt: due);
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ChildDayCard(
                data: childToday(
                  homework: [
                    hw('A', '2026-11-23T10:00:00+05:30'), // IST 23rd: today
                    hw('B', '2026-11-24T10:00:00+05:30'), // tomorrow
                    hw('C', '2026-11-22T20:00:00+05:30'), // IST 22nd: overdue
                  ],
                ),
                s: _en,
                now: nowUtc,
              ),
            ),
          ),
        ),
      );
      expect(find.text('due today'), findsOneWidget);
      expect(find.text('due tomorrow'), findsOneWidget);
      expect(find.text('overdue 1 day'), findsOneWidget);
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

    testWidgets('initialChildId focuses a linked child', (tester) async {
      final parent = FakeParentApi()
        ..today['s1'] = childToday(name: 'Anu', minutes: 20)
        ..today['s2'] = childToday(name: 'Binu', minutes: 45);
      final family = FakeFamilyApi(
        roles: MyRoles(
          student: false,
          parentOf: [kid('s1', 'Anu'), kid('s2', 'Binu')],
        ),
      );
      final router = GoRouter(
        initialLocation: '/parent/child/s2',
        routes: [
          GoRoute(
            path: '/parent/child/:id',
            builder: (_, state) =>
                ParentHomeScreen(initialChildId: state.pathParameters['id']),
          ),
        ],
      );
      await tester.pumpWidget(screen(parent, family, router: router));
      await tester.pumpAndSettle();
      expect(find.text('45 min today'), findsOneWidget);
      expect(parent.todayCalls, ['s2']);
    });

    testWidgets('an unlinked initialChildId never reaches the API', (
      tester,
    ) async {
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 20);
      final family = FakeFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      final router = GoRouter(
        initialLocation: '/parent/child/stranger',
        routes: [
          GoRoute(
            path: '/parent/child/:id',
            builder: (_, state) =>
                ParentHomeScreen(initialChildId: state.pathParameters['id']),
          ),
        ],
      );
      await tester.pumpWidget(screen(parent, family, router: router));
      await tester.pumpAndSettle();
      expect(find.text('20 min today'), findsOneWidget);
      expect(parent.todayCalls, ['s1']);
      expect(parent.weekCalls, ['s1']);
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

  test('the selected child is forgotten on sign-out', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final container = ProviderContainer();
    addTearDown(container.dispose);
    await container
        .read(sessionProvider.notifier)
        .setAuthenticated(accessToken: 'a', refreshToken: 'r');
    container.read(selectedChildIdProvider.notifier).state = 's2';
    await container.read(sessionProvider.notifier).signOut();
    expect(container.read(selectedChildIdProvider), isNull);
  });

  group('router (real rolesProvider)', () {
    late FakeNotificationsRepository notifications;
    setUp(() => notifications = FakeNotificationsRepository());

    Future<ProviderContainer> boot(
      WidgetTester tester,
      GatedFamilyApi api,
    ) async {
      FlutterSecureStorage.setMockInitialValues({});
      final parent = FakeParentApi()..today['s1'] = childToday(minutes: 7);
      final container = ProviderContainer(
        overrides: [
          // Like the real chain (familyApi -> apiClient -> dio), the client
          // depends on the active organisation.
          familyApiProvider.overrideWith((ref) {
            ref.watch(activeOrganizationIdProvider);
            return api;
          }),
          parentApiProvider.overrideWithValue(parent),
          notificationsRepositoryProvider.overrideWithValue(notifications),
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
      return container;
    }

    String path(ProviderContainer c) =>
        c.read(routerProvider).routeInformationProvider.value.uri.path;

    testWidgets('parent-only: splash while roles load, never HomeShell', (
      tester,
    ) async {
      final gate = Completer<void>();
      final api = GatedFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      )..gate = gate.future;
      await boot(tester, api);
      var sawShell = false;
      for (var i = 0; i < 4; i++) {
        await tester.pump();
        sawShell |= find.byType(HomeShell).evaluate().isNotEmpty;
      }
      expect(sawShell, isFalse);
      expect(find.byType(VmLoading), findsWidgets);
      expect(find.byType(ParentHomeScreen), findsNothing);

      gate.complete();
      for (var i = 0; i < 6; i++) {
        await tester.pump();
        sawShell |= find.byType(HomeShell).evaluate().isNotEmpty;
      }
      await tester.pumpAndSettle();
      expect(sawShell, isFalse);
      expect(find.byType(ParentHomeScreen), findsOneWidget);
      expect(find.text('7 min today'), findsOneWidget);
    });

    testWidgets('student-only: waits on splash, then lands on /home', (
      tester,
    ) async {
      final gate = Completer<void>();
      final api = GatedFamilyApi()..gate = gate.future;
      final c = await boot(tester, api);
      for (var i = 0; i < 4; i++) {
        await tester.pump();
      }
      expect(find.byType(HomeShell), findsNothing);
      gate.complete();
      await tester.pumpAndSettle();
      expect(find.byType(HomeShell), findsOneWidget);
      expect(path(c), '/home');
    });

    testWidgets('a student who is also a parent is not bounced', (
      tester,
    ) async {
      final api = GatedFamilyApi(
        roles: MyRoles(parentOf: [kid('s1', 'Anu')]),
      );
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      expect(find.byType(HomeShell), findsOneWidget);
      expect(find.byType(ParentHomeScreen), findsNothing);
      expect(path(c), '/home');
    });

    testWidgets('a roles load error falls back to /home', (tester) async {
      final api = GatedFamilyApi()..rolesError = dioError(500);
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      expect(path(c), '/home');
      expect(find.byType(HomeShell), findsOneWidget);
      expect(find.byType(ParentHomeScreen), findsNothing);
    });

    testWidgets('switching the organisation on /home does not show the splash', (
      tester,
    ) async {
      final c = await boot(tester, GatedFamilyApi());
      await tester.pumpAndSettle();
      expect(find.byType(HomeShell), findsOneWidget);

      await c.read(activeOrganizationIdProvider.notifier).setOrganizationId('o1');
      for (var i = 0; i < 4; i++) {
        await tester.pump();
      }
      expect(find.byType(HomeShell), findsOneWidget);
      expect(path(c), '/home');
      // Let the dashboard's real (failing) HTTP calls time out.
      await tester.pump(const Duration(seconds: 30));
    });

    testWidgets('set org then push /institute/exams ends on the institute route', (
      tester,
    ) async {
      final c = await boot(tester, GatedFamilyApi());
      await tester.pumpAndSettle();
      await c.read(activeOrganizationIdProvider.notifier).setOrganizationId('o1');
      c.read(routerProvider).push('/institute/exams');
      for (var i = 0; i < 6; i++) {
        await tester.pump();
      }
      expect(find.byType(InstituteExamsScreen), findsOneWidget);
      await tester.pump(const Duration(seconds: 30));
    });

    testWidgets('a manual roles refresh on /home does not show the splash', (
      tester,
    ) async {
      final api = GatedFamilyApi();
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      expect(find.byType(HomeShell), findsOneWidget);

      api.gate = Completer<void>().future; // the refresh never finishes
      c.invalidate(rolesProvider);
      for (var i = 0; i < 4; i++) {
        await tester.pump();
      }
      expect(find.byType(HomeShell), findsOneWidget);
      expect(path(c), '/home');
    });

    testWidgets('parent-only: app bar offers Family, Settings and Sign out', (
      tester,
    ) async {
      final api = GatedFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      expect(find.byType(ParentHomeScreen), findsOneWidget);
      for (final k in ['family', 'notifications', 'settings', 'signout']) {
        expect(find.byKey(Key('home-action-$k')), findsOneWidget);
      }

      await tester.tap(find.byKey(const Key('home-action-family')));
      await tester.pumpAndSettle();
      expect(find.byType(FamilyScreen), findsOneWidget);
      c.read(routerProvider).go('/parent');
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const Key('home-action-settings')));
      await tester.pumpAndSettle();
      expect(find.byType(SettingsScreen), findsOneWidget);
      c.read(routerProvider).go('/parent');
      await tester.pumpAndSettle();

      // Sign out asks first; Cancel keeps the session.
      await tester.tap(find.byKey(const Key('home-action-signout')));
      await tester.pumpAndSettle();
      await tester.tap(find.text(_en.cancel));
      await tester.pumpAndSettle();
      expect(c.read(sessionProvider).status, AppSessionStatus.authenticated);

      await tester.tap(find.byKey(const Key('home-action-signout')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('sign-out-confirm')));
      await tester.pumpAndSettle();
      expect(c.read(sessionProvider).status, AppSessionStatus.unauthenticated);
      expect(notifications.unregisterCalls, 1);
      expect(find.byType(LoginScreen), findsOneWidget);
      expect(c.read(activeRoleProvider), isNull);
    });

    testWidgets('a parent who loses the parent role is sent from /parent home', (
      tester,
    ) async {
      final api = GatedFamilyApi(
        roles: MyRoles(parentOf: [kid('s1', 'Anu')]),
      );
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      c.read(routerProvider).go('/parent/child/s1');
      await tester.pumpAndSettle();
      expect(find.byType(ParentHomeScreen), findsOneWidget);

      api.roles = const MyRoles(); // the link was revoked: student only
      c.invalidate(rolesProvider);
      await tester.pumpAndSettle();
      expect(path(c), '/home');
      expect(find.byType(ParentHomeScreen), findsNothing);
      await tester.pump(const Duration(seconds: 30));
    });

    testWidgets('a parent-only user is not bounced off /parent while roles refresh', (
      tester,
    ) async {
      final api = GatedFamilyApi(
        roles: MyRoles(student: false, parentOf: [kid('s1', 'Anu')]),
      );
      final c = await boot(tester, api);
      await tester.pumpAndSettle();
      expect(path(c), '/parent');
      api.gate = Completer<void>().future; // the refresh never finishes
      c.invalidate(rolesProvider);
      for (var i = 0; i < 4; i++) {
        await tester.pump();
      }
      expect(path(c), '/parent');
    });
  });
}

/// FakeFamilyApi whose roles call waits on [gate] and can fail.
class GatedFamilyApi extends FakeFamilyApi {
  GatedFamilyApi({super.roles});
  Future<void> gate = Future<void>.value();
  Object? rolesError;

  @override
  Future<MyRoles> myRoles() async {
    await gate;
    if (rolesError != null) throw rolesError!;
    return roles;
  }
}
