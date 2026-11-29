import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/loading.dart';
import 'package:sargow/core/org/org_context.dart';
import 'package:sargow/features/family/application/roles_provider.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';
import 'package:sargow/features/teach_today/presentation/teach_today_screen.dart';

import 'fakes.dart';

const _otherOrg = '33333333-3333-4333-8333-333333333333';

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
  Map<String, String> stored = const {},
}) async {
  FlutterSecureStorage.setMockInitialValues(Map.of(stored));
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

  testWidgets('switching centre loads it without changing the global centre', (
    tester,
  ) async {
    final api = twoCentres();
    await show(tester, api, stored: {'organization_id': _otherOrg});
    expect(api.todayCalls, [orgA]);
    await tester.tap(find.byKey(const Key('teach-org-chip-$orgB')));
    await tester.pumpAndSettle();
    expect(api.todayCalls, [orgA, orgB]);
    // The learner-side active centre is never switched by Teacher Today.
    expect(container.read(activeOrganizationIdProvider), _otherOrg);
    // Centre A's batches and tasks are gone.
    expect(find.byKey(Key('teach-batch-$batchA1')), findsNothing);
    expect(find.text('Fractions quiz'), findsNothing);
    expect(find.byKey(Key('teach-batch-$batchB1')), findsOneWidget);
  });

  testWidgets('centre A data never shows while centre B is loading', (
    tester,
  ) async {
    final api = twoCentres();
    final gate = Completer<void>();
    await show(tester, api);
    expect(find.text('Fractions quiz'), findsOneWidget);
    api.todayGates[orgB] = gate.future;
    await tester.tap(find.byKey(const Key('teach-org-chip-$orgB')));
    for (var i = 0; i < 4; i++) {
      await tester.pump();
    }
    expect(find.text('Fractions quiz'), findsNothing);
    expect(find.byKey(Key('teach-batch-$batchA1')), findsNothing);
    expect(find.byType(VmLoading), findsOneWidget);
    gate.complete();
    await tester.pumpAndSettle();
    expect(find.byKey(Key('teach-batch-$batchB1')), findsOneWidget);
    expect(find.text('Fractions quiz'), findsNothing);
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
