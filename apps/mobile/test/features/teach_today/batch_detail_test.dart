import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';
import 'package:sargow/features/teach_today/presentation/batch_detail_screen.dart';

import 'fakes.dart';

FakeTeachApi apiWithOneTask() {
  return FakeTeachApi()
    ..today[orgA] = TeacherToday(
      batches: [
        TeacherBatchToday(
          id: batchA1,
          name: 'Class 8 A',
          tasks: [task(taskT1, 'Fractions quiz')],
        ),
      ],
    )
    ..rosters[batchA1] = BatchRoster(
      students: [
        student('p-done', 'Dina', {taskT1: 'DONE'}, scores: {taskT1: 85}),
        student('p-stuck', 'Sana', {taskT1: 'STUCK'}),
        student('p-ns', 'Nair', {taskT1: 'NOT_STARTED'}),
        student('p-over', 'Omar', {taskT1: 'OVERDUE'}),
        student('p-ip', 'Ines', {taskT1: 'IN_PROGRESS'}),
      ],
    );
}

Future<void> show(WidgetTester tester, FakeTeachApi api) async {
  FlutterSecureStorage.setMockInitialValues({});
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        teachTodayApiProvider.overrideWithValue(api),
        rolesProvider.overrideWith((ref) async => teacherRoles()),
      ],
      child: const MaterialApp(
        home: BatchDetailScreen(orgId: orgA, batchId: batchA1),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

double top(WidgetTester tester, String key) =>
    tester.getTopLeft(find.byKey(Key(key))).dy;

void main() {
  testWidgets('groups students by status in order with counts and scores', (
    tester,
  ) async {
    final api = apiWithOneTask();
    await show(tester, api);
    expect(find.text('Class 8 A'), findsWidgets);
    expect(find.text('Stuck (1)'), findsOneWidget);
    expect(find.text('Not started (2)'), findsOneWidget);
    expect(find.text('In progress (1)'), findsOneWidget);
    expect(find.text('Done (1)'), findsOneWidget);
    expect(top(tester, 'group-STUCK'), lessThan(top(tester, 'group-NOT_STARTED')));
    expect(
      top(tester, 'group-NOT_STARTED'),
      lessThan(top(tester, 'group-IN_PROGRESS')),
    );
    expect(top(tester, 'group-IN_PROGRESS'), lessThan(top(tester, 'group-DONE')));
    expect(find.text('85%'), findsOneWidget);
    // Overdue sits with the not-started group.
    expect(
      top(tester, 'student-p-over'),
      lessThan(top(tester, 'group-IN_PROGRESS')),
    );
    expect(api.rosterCalls, [(orgA, batchA1)]);
  });

  testWidgets('a batch with several tasks shows a selector and regroups', (
    tester,
  ) async {
    final api = apiWithOneTask()
      ..today[orgA] = TeacherToday(
        batches: [
          TeacherBatchToday(
            id: batchA1,
            name: 'Class 8 A',
            tasks: [task(taskT1, 'Fractions quiz'), task(taskT2, 'Homework')],
          ),
        ],
      )
      ..rosters[batchA1] = BatchRoster(
        students: [
          student('p1', 'Dina', {taskT1: 'DONE', taskT2: 'STUCK'}),
        ],
      );
    await show(tester, api);
    expect(find.byKey(Key('task-chip-$taskT1')), findsOneWidget);
    expect(find.byKey(Key('task-chip-$taskT2')), findsOneWidget);
    expect(find.text('Done (1)'), findsOneWidget);
    await tester.tap(find.byKey(Key('task-chip-$taskT2')));
    await tester.pumpAndSettle();
    expect(find.text('Stuck (1)'), findsOneWidget);
    expect(find.text('Done (0)'), findsNothing);
  });

  testWidgets('nudge sends once on double tap to all non-done students', (
    tester,
  ) async {
    final api = apiWithOneTask()..delay = const Duration(milliseconds: 200);
    await show(tester, api);
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.tap(
      find.byKey(const Key('nudge-button')),
      warnIfMissed: false,
    );
    await tester.pumpAndSettle();
    expect(api.nudges, [(orgA, taskT1, null)]);
    expect(find.text('Sent 2, skipped 1'), findsWidgets);
    // Off for this task after a successful nudge.
    expect(
      tester
          .widget<FilledButton>(find.byKey(const Key('nudge-button')))
          .onPressed,
      isNull,
    );
  });

  testWidgets('nudge is back on after switching task or refreshing', (
    tester,
  ) async {
    final api = apiWithOneTask()
      ..today[orgA] = TeacherToday(
        batches: [
          TeacherBatchToday(
            id: batchA1,
            name: 'Class 8 A',
            tasks: [task(taskT1, 'Fractions quiz'), task(taskT2, 'Homework')],
          ),
        ],
      )
      ..rosters[batchA1] = BatchRoster(
        students: [
          student('p1', 'Dina', {taskT1: 'STUCK', taskT2: 'STUCK'}),
        ],
      );
    await show(tester, api);
    bool enabled() =>
        tester
            .widget<FilledButton>(find.byKey(const Key('nudge-button')))
            .onPressed !=
        null;
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.pumpAndSettle();
    expect(enabled(), isFalse);
    await tester.tap(find.byKey(Key('task-chip-$taskT2')));
    await tester.pump(const Duration(seconds: 6)); // snackbar times out
    await tester.pumpAndSettle();
    expect(enabled(), isTrue);
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.pumpAndSettle();
    expect(enabled(), isFalse);
    // Pull to refresh reloads the roster and re-enables it.
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).first, const Offset(0, 400));
    await tester.pumpAndSettle();
    expect(enabled(), isTrue);
  });

  testWidgets('re-tapping the selected task keeps Nudge off', (tester) async {
    final api = apiWithOneTask()
      ..today[orgA] = TeacherToday(
        batches: [
          TeacherBatchToday(
            id: batchA1,
            name: 'Class 8 A',
            tasks: [task(taskT1, 'Fractions quiz'), task(taskT2, 'Homework')],
          ),
        ],
      )
      ..rosters[batchA1] = BatchRoster(
        students: [
          student('p1', 'Dina', {taskT1: 'STUCK', taskT2: 'STUCK'}),
        ],
      );
    await show(tester, api);
    bool enabled() =>
        tester
            .widget<FilledButton>(find.byKey(const Key('nudge-button')))
            .onPressed !=
        null;
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    expect(enabled(), isFalse);
    await tester.tap(find.byKey(Key('task-chip-$taskT1')));
    await tester.pumpAndSettle();
    expect(enabled(), isFalse);
    await tester.tap(find.byKey(Key('task-chip-$taskT2')));
    await tester.pumpAndSettle();
    expect(enabled(), isTrue);
  });

  testWidgets('nudge goes only to the ticked students', (tester) async {
    final api = apiWithOneTask();
    await show(tester, api);
    await tester.tap(find.byKey(const Key('check-p-stuck')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.pumpAndSettle();
    expect(api.nudges.single.$3, ['p-stuck']);
    expect(find.byKey(const Key('check-p-done')), findsNothing);
  });

  testWidgets('quiet hours: friendly message and the button stays off', (
    tester,
  ) async {
    final api = apiWithOneTask()
      ..nudgeError = apiError(409, code: 'QUIET_HOURS');
    await show(tester, api);
    await tester.tap(find.byKey(const Key('nudge-button')));
    await tester.pumpAndSettle();
    expect(find.text('Nudges pause from 10 PM to 7 AM'), findsWidgets);
    expect(
      tester
          .widget<FilledButton>(find.byKey(const Key('nudge-button')))
          .onPressed,
      isNull,
    );
    expect(api.nudges, hasLength(1));
  });

  testWidgets('a batch with no tasks today explains and still offers a quiz', (
    tester,
  ) async {
    final api = FakeTeachApi()
      ..today[orgA] = const TeacherToday(batches: [])
      ..rosters[batchA1] = const BatchRoster(students: []);
    await show(tester, api);
    expect(find.text('No tasks for today yet'), findsOneWidget);
    expect(find.byKey(const Key('batch-assign-quiz')), findsOneWidget);
    expect(find.byKey(const Key('nudge-button')), findsNothing);
  });

  testWidgets('a failed load shows an error with retry, no data', (
    tester,
  ) async {
    final api = _FailingApi();
    await show(tester, api);
    expect(find.byKey(const Key('teach-retry')), findsOneWidget);
    expect(find.byKey(const Key('nudge-button')), findsNothing);
  });
}

class _FailingApi extends FakeTeachApi {
  @override
  Future<BatchRoster> roster(String orgId, String batchId) =>
      Future.error(apiError(500));
}
