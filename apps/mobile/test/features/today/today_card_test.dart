import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/features/today/application/today_provider.dart';
import 'package:sargow/features/today/data/today_api.dart';
import 'package:sargow/features/today/presentation/today_card.dart';

TodayTask task(
  String id,
  String kind,
  String status, {
  String? title,
  String route = '/planner',
  String? orgId,
}) => TodayTask(
  id: id,
  kind: kind,
  title: title ?? 'Task $id',
  status: status,
  route: route,
  orgId: orgId,
);

DailyLog log({int due = 0, int done = 0, int minutes = 0}) =>
    DailyLog(activeMinutes: minutes, tasksDue: due, tasksDone: done);

Widget app(
  Future<TodayData> Function() loader, {
  bool ml = false,
  void Function(String route)? onOpen,
  List<String>? events,
}) {
  FlutterSecureStorage.setMockInitialValues({
    if (ml) kPreferMalayalamKey: '1',
  });
  return ProviderScope(
    key: UniqueKey(),
    overrides: [
      todayProvider.overrideWith((ref) => loader()),
      if (events != null)
        activeOrganizationIdProvider.overrideWith(
          (ref) => RecordingOrg(events),
        ),
    ],
    child: MaterialApp(
      home: Scaffold(body: TodayCard(onOpenRoute: onOpen)),
    ),
  );
}

void main() {
  orgNavigationTests();
  testWidgets('progress counts the tasks list, not the log counters', (
    tester,
  ) async {
    final data = TodayData(
      date: '2026-11-22',
      streak: 1,
      log: log(due: 1, done: 2, minutes: 12),
      tasks: [
        task('a', 'TEST', 'DONE'),
        task('b', 'HOMEWORK', 'TODO'),
        task('c', 'HOMEWORK', 'OVERDUE'),
      ],
    );
    await tester.pumpWidget(app(() async => data));
    await tester.pumpAndSettle();
    expect(find.text('1/3 tasks · 12 min'), findsOneWidget);
  });

  testWidgets('today card renders tasks with status chips and streak', (
    tester,
  ) async {
    final data = TodayData(
      date: '2026-11-22',
      streak: 5,
      log: log(due: 3, done: 1, minutes: 12),
      tasks: [
        task('a', 'TEST', 'DONE', title: 'Unit test'),
        task('b', 'HOMEWORK', 'OVERDUE', title: 'Algebra sheet'),
        task('c', 'PLANNER', 'IN_PROGRESS', title: 'Read ch 2'),
        task('d', 'HOMEWORK', 'TODO', title: 'Poem'),
      ],
    );
    await tester.pumpWidget(app(() async => data));
    await tester.pumpAndSettle();

    expect(find.text('Today'), findsOneWidget);
    expect(find.byKey(const Key('today-streak')), findsOneWidget);
    expect(find.text('5'), findsOneWidget);
    expect(find.text('1/4 tasks · 12 min'), findsOneWidget);
    expect(find.text('Unit test'), findsOneWidget);
    expect(find.text('Done'), findsOneWidget);
    expect(find.text('Overdue'), findsOneWidget);
    expect(find.text('In progress'), findsOneWidget);
    expect(find.text('To do'), findsOneWidget);
  });

  testWidgets('suggested row shows only when nothing is due', (tester) async {
    final suggestedOnly = TodayData(
      date: '2026-11-22',
      streak: 0,
      log: log(),
      tasks: [
        task('s', 'SUGGESTED', 'TODO', title: '10 questions: Fractions'),
      ],
    );
    await tester.pumpWidget(app(() async => suggestedOnly));
    await tester.pumpAndSettle();
    expect(find.text("No tasks today — here's a suggestion"), findsOneWidget);
    expect(find.text('10 questions: Fractions'), findsOneWidget);
    expect(find.textContaining('NaN'), findsNothing);
    expect(find.textContaining('0/0'), findsNothing);

    final mixed = TodayData(
      date: '2026-11-22',
      streak: 1,
      log: log(due: 1, done: 0),
      tasks: [
        task('a', 'HOMEWORK', 'TODO', title: 'Real one'),
        task('s', 'SUGGESTED', 'TODO', title: '10 questions: Fractions'),
      ],
    );
    await tester.pumpWidget(app(() async => mixed));
    await tester.pumpAndSettle();
    expect(find.text('Real one'), findsOneWidget);
    expect(find.text('10 questions: Fractions'), findsNothing);
    expect(find.text('0/1 tasks · 0 min'), findsOneWidget);
  });

  testWidgets('suggested title is localised for Malayalam when parseable', (
    tester,
  ) async {
    final data = TodayData(
      date: '2026-11-22',
      streak: 0,
      log: log(),
      tasks: [
        task('s', 'SUGGESTED', 'TODO', title: '10 questions: Fractions'),
        task('t', 'SUGGESTED', 'TODO', title: 'Revise something'),
      ],
    );
    await tester.pumpWidget(app(() async => data, ml: true));
    await tester.pumpAndSettle();
    expect(find.text('Fractions — 10 ചോദ്യങ്ങൾ'), findsOneWidget);
    expect(find.text('Revise something'), findsOneWidget);
  });

  testWidgets('error state with retry on API failure (no mock)', (
    tester,
  ) async {
    var calls = 0;
    await tester.pumpWidget(
      app(() async {
        calls++;
        if (calls == 1) throw Exception('boom');
        return TodayData(
          date: '2026-11-22',
          streak: 2,
          log: log(due: 1),
          tasks: [task('a', 'TEST', 'TODO', title: 'Loaded task')],
        );
      }),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('today-error')), findsOneWidget);
    expect(find.text('Loaded task'), findsNothing);

    await tester.tap(find.byKey(const Key('today-retry')));
    await tester.pumpAndSettle();
    expect(calls, 2);
    expect(find.text('Loaded task'), findsOneWidget);
    expect(find.byKey(const Key('today-error')), findsNothing);
  });

  testWidgets('shows a placeholder while loading', (tester) async {
    await tester.pumpWidget(
      app(
        () => Future<TodayData>.delayed(
          const Duration(seconds: 1),
          () => TodayData(date: 'd', streak: 0, log: log(), tasks: const []),
        ),
      ),
    );
    await tester.pump();
    expect(find.byKey(const Key('today-loading')), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    expect(find.byKey(const Key('today-loading')), findsNothing);
  });

  testWidgets('tapping a task opens its route', (tester) async {
    final opened = <String>[];
    final data = TodayData(
      date: '2026-11-22',
      streak: 0,
      log: log(due: 1),
      tasks: [task('a', 'TEST', 'TODO', title: 'Go', route: '/quiz/q1')],
    );
    await tester.pumpWidget(app(() async => data, onOpen: opened.add));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Go'));
    expect(opened, ['/quiz/q1']);
  });

  test('resolveTaskRoute keeps registered routes and falls back otherwise', () {
    expect(resolveTaskRoute('/quiz/abc'), '/quiz/abc');
    expect(resolveTaskRoute('/chapter/class-9/t1'), '/chapter/class-9/t1');
    expect(resolveTaskRoute('/institute/exams'), '/institute/exams');
    expect(resolveTaskRoute('/institute'), '/institute');
    expect(resolveTaskRoute('/planner'), '/planner');
    expect(resolveTaskRoute('/nonsense/x'), '/learn');
  });
}

class RecordingOrg extends ActiveOrganizationNotifier {
  RecordingOrg(this.events) : super(const FlutterSecureStorage());
  final List<String> events;

  @override
  Future<void> setOrganizationId(String? id) async {
    events.add('org:$id');
    await super.setOrganizationId(id);
  }
}

void orgNavigationTests() {
  Future<List<String>> tap(
    WidgetTester tester,
    TodayTask t,
  ) async {
    final events = <String>[];
    final data = TodayData(
      date: 'd',
      streak: 0,
      log: log(due: 1),
      tasks: [t],
    );
    await tester.pumpWidget(
      app(() async => data, events: events, onOpen: (r) => events.add('push:$r')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text(t.title));
    await tester.pumpAndSettle();
    return events;
  }

  testWidgets('institute task switches to its org before pushing', (
    tester,
  ) async {
    final events = await tap(
      tester,
      task('a', 'HOMEWORK', 'TODO',
          title: 'HW', route: '/institute', orgId: 'org-2'),
    );
    // Homework opens its own page in that institute.
    expect(events, ['org:org-2', 'push:/institute/homework/org-2/a']);
  });

  testWidgets('no org change without orgId or for non-institute routes', (
    tester,
  ) async {
    var events = await tap(
      tester,
      task('a', 'HOMEWORK', 'TODO', title: 'HW', route: '/institute/exams'),
    );
    expect(events, ['push:/institute/exams']);
    events = await tap(
      tester,
      task('b', 'PLANNER', 'TODO',
          title: 'Plan', route: '/planner', orgId: 'org-2'),
    );
    expect(events, ['push:/planner']);
  });
}
