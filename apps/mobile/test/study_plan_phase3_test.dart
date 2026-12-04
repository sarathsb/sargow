import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/study_plan/data/child_plan_api.dart';
import 'package:sargow/features/study_plan/data/study_plan_api.dart';
import 'package:sargow/features/study_plan/presentation/child_plan_card.dart';
import 'package:sargow/features/study_plan/presentation/exam_day_checklist_screen.dart';
import 'package:sargow/features/study_plan/presentation/plan_share.dart';

void main() {
  test('every exam-day item has English and Malayalam text', () {
    for (final sec in examDaySections) {
      expect(sec.titleEn.isNotEmpty && sec.titleMl.isNotEmpty, isTrue);
      for (final (en, ml) in sec.items) {
        expect(en.isNotEmpty && ml.isNotEmpty, isTrue);
      }
    }
  });

  test('the share message carries numbers only', () {
    final plan = StudyPlan.fromJson({
      'progress': {'total': 10, 'done': 4, 'percent': 40},
      'daysLeft': 12,
      'subjects': [
        {'subjectId': 's', 'name': {'en': 'Physics'}, 'confidence': 3},
      ],
    });
    for (final ml in [false, true]) {
      final text = shareMessage(AppStrings(ml: ml), plan);
      expect(text, contains('40%'));
      expect(text, contains('12'));
      expect(text.contains('Physics'), isFalse);
    }
  });

  test('pause, rest day and the re-plan note are read from the API', () {
    final plan = StudyPlan.fromJson({
      'status': 'PAUSED',
      'restDay': 0,
      'autoReplan': {'at': '2026-12-03T00:00:00Z', 'missed': 3},
    });
    expect(plan.paused, isTrue);
    expect(plan.restDay, 0);
    expect(plan.missedMoved, 3);
    expect(ChildPlan.fromJson({'status': 'PAUSED'}).paused, isTrue);
  });

  test('ChildPlan.fromJson reads progress and today tasks', () {
    final p = ChildPlan.fromJson({
      'progress': {'total': 20, 'done': 5, 'percent': 25},
      'daysLeft': 9,
      'nextExamDate': '2027-03-09',
      'today': [
        {'title': 'Study: Physics', 'done': true, 'durationMin': 60},
      ],
    });
    expect(p.percent, 25);
    expect(p.today.single.done, isTrue);
  });

  testWidgets('the parent plan card is hidden when the child has no plan', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [childPlanProvider('c1').overrideWith((ref) async => null)],
        child: const MaterialApp(home: Scaffold(body: ChildPlanCard(childId: 'c1'))),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('child-plan-card')), findsNothing);
  });

  testWidgets('the parent plan card shows progress and today', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          childPlanProvider('c1').overrideWith(
            (ref) async => const ChildPlan(
              percent: 25,
              done: 5,
              total: 20,
              daysLeft: 9,
              today: [ChildPlanTask(title: 'Study: Physics', done: false)],
            ),
          ),
        ],
        child: const MaterialApp(home: Scaffold(body: ChildPlanCard(childId: 'c1'))),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('child-plan-card')), findsOneWidget);
    expect(find.textContaining('25% done'), findsOneWidget);
    expect(find.text('Study: Physics'), findsOneWidget);
  });
}
