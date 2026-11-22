import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';
import 'package:sargow/features/teach_today/presentation/teach_today_screen.dart';

import 'fakes.dart';

FakeTeachApi twoCentres() => FakeTeachApi()
  ..today[orgA] = TeacherToday(
    batches: [
      TeacherBatchToday(
        id: batchA1,
        name: 'Class 8 A',
        tasks: [task(taskT1, 'Fractions quiz', finished: 3, notStarted: 2, stuck: 1)],
      ),
    ],
  )
  ..today[orgB] = const TeacherToday(batches: []);

late ProviderContainer container;

Future<void> show(
  WidgetTester tester,
  FakeTeachApi api, {
  MyRoles? roles,
}) async {
  FlutterSecureStorage.setMockInitialValues({});
  container = ProviderContainer(
    overrides: [
      teachTodayApiProvider.overrideWithValue(api),
      learnRepositoryProvider.overrideWithValue(FakeLearn()),
      rolesProvider.overrideWith((ref) async => roles ?? teacherRoles()),
    ],
  );
  addTearDown(container.dispose);
  api.activeOrg = () => container.read(activeOrganizationIdProvider);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: const MaterialApp(home: TeachTodayScreen()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  failedSwitchTest();
  testWidgets('lists every batch, with counts, even ones with no tasks', (
    tester,
  ) async {
    final api = twoCentres();
    await show(tester, api);
    expect(find.byKey(Key('teach-batch-$batchA1')), findsOneWidget);
    expect(find.byKey(Key('teach-batch-$batchA2')), findsOneWidget);
    expect(find.text('Fractions quiz'), findsOneWidget);
    expect(find.text('3 done · 2 not started · 1 stuck'), findsOneWidget);
    // The batch with no tasks says so and still offers a quiz.
    expect(find.text('No tasks for today yet'), findsOneWidget);
    expect(find.byKey(Key('teach-assign-$batchA1')), findsOneWidget);
    expect(find.byKey(Key('teach-assign-$batchA2')), findsOneWidget);
    // Other centre's batch is not shown.
    expect(find.byKey(Key('teach-batch-$batchB1')), findsNothing);
  });

  testWidgets('zero counts render as zeros, never NaN', (tester) async {
    final api = FakeTeachApi()
      ..today[orgA] = TeacherToday(
        batches: [
          TeacherBatchToday(
            id: batchA1,
            name: 'Class 8 A',
            tasks: [task(taskT1, 'Empty')],
          ),
        ],
      );
    await show(tester, api);
    expect(find.text('0 done · 0 not started · 0 stuck'), findsOneWidget);
    expect(find.textContaining('NaN'), findsNothing);
  });

  testWidgets('switching centre sets the active org before loading it', (
    tester,
  ) async {
    final api = twoCentres();
    await show(tester, api);
    expect(container.read(activeOrganizationIdProvider), orgA);
    await tester.tap(find.byKey(const Key('teach-org-chip-$orgB')));
    await tester.pumpAndSettle();
    expect(container.read(activeOrganizationIdProvider), orgB);
    expect(api.todayCalls, containsAllInOrder([orgA, orgB]));
    // Every load saw its own centre as active.
    for (var i = 0; i < api.todayCalls.length; i++) {
      expect(api.activeAtTodayCall[i], api.todayCalls[i]);
    }
    // Centre A's students and batches are gone.
    expect(find.byKey(Key('teach-batch-$batchA1')), findsNothing);
    expect(find.text('Fractions quiz'), findsNothing);
    expect(find.byKey(Key('teach-batch-$batchB1')), findsOneWidget);
  });

  testWidgets('a single centre shows no chips', (tester) async {
    final api = twoCentres();
    await show(
      tester,
      api,
      roles: MyRoles(student: false, teacherIn: [teacherRoles().teacherIn.first]),
    );
    expect(find.byKey(const Key('teach-org-chip-$orgA')), findsNothing);
    expect(find.byKey(Key('teach-batch-$batchA1')), findsOneWidget);
  });

  testWidgets('a failed load shows an error with retry, not mock data', (
    tester,
  ) async {
    final api = _FailingApi();
    await show(tester, api);
    expect(find.byKey(const Key('teach-retry')), findsOneWidget);
    expect(find.text('Fractions quiz'), findsNothing);
  });

  testWidgets('assigning a quiz refreshes the batch data', (tester) async {
    final api = twoCentres()..syllabi[batchA1] = syllabusOf();
    await show(tester, api);
    final before = api.todayCalls.length;
    await tester.tap(find.byKey(Key('teach-assign-$batchA1')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Maths'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Fractions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('qq-assign')));
    await tester.pumpAndSettle();
    expect(api.assigns, hasLength(1));
    expect(find.text('Quiz assigned to Class 8 A'), findsOneWidget);
    expect(api.todayCalls.length, greaterThan(before));
  });
}

class _FailingApi extends FakeTeachApi {
  @override
  Future<TeacherToday> fetchToday(String orgId) => Future.error(apiError(500));
}

class _ThrowingOrg extends ActiveOrganizationNotifier {
  _ThrowingOrg() : super(const FlutterSecureStorage());
  @override
  Future<void> setOrganizationId(String? id) async =>
      throw StateError('storage unavailable');
}

void failedSwitchTest() {
  testWidgets('a failed org switch shows an error with retry, no spinner', (
    tester,
  ) async {
    FlutterSecureStorage.setMockInitialValues({});
    final api = twoCentres();
    final c = ProviderContainer(
      overrides: [
        teachTodayApiProvider.overrideWithValue(api),
        rolesProvider.overrideWith((ref) async => teacherRoles()),
        activeOrganizationIdProvider.overrideWith((ref) => _ThrowingOrg()),
      ],
    );
    addTearDown(c.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: c,
        child: const MaterialApp(home: TeachTodayScreen()),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('teach-retry')), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(api.todayCalls, isEmpty);
  });
}
