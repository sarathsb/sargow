import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/study_plan/data/study_plan_api.dart';
import 'package:sargow/features/study_plan/presentation/focus_timer_card.dart';

void main() {
  test('StudyPlan.fromJson reads the plan, progress and subjects', () {
    final plan = StudyPlan.fromJson({
      'examId': 'e1',
      'weekdayHours': 2,
      'holidayHours': 4.5,
      'saturdayHoliday': true,
      'endsOn': '2027-03-30',
      'subjects': [
        {
          'subjectId': 's1',
          'name': {'en': 'Physics', 'ml': 'ഭൗതികം'},
          'confidence': 2,
          'examDate': '2027-03-10',
        },
      ],
      'breaks': [
        {'kind': 'VACATION', 'fromDate': '2027-04-01', 'toDate': '2027-04-05'},
      ],
      'progress': {'total': 40, 'done': 10, 'percent': 25},
      'daysLeft': 12,
      'nextExamDate': '2027-03-10',
    });
    expect(plan.holidayHours, 4.5);
    expect(plan.saturdayHoliday, isTrue);
    expect(plan.subjects.single.confidence, 2);
    expect(plan.subjects.single.examDate, '2027-03-10');
    expect(plan.breaks.single.toJson()['kind'], 'VACATION');
    expect(plan.percent, 25);
    expect(plan.daysLeft, 12);
  });

  test('missing fields fall back instead of throwing', () {
    final plan = StudyPlan.fromJson(const {});
    expect(plan.subjects, isEmpty);
    expect(plan.percent, 0);
    expect(plan.nextExamDate, isNull);
  });

  test('PlanWarnings.any is true when something was left out', () {
    expect(const PlanWarnings().any, isFalse);
    expect(PlanWarnings.fromJson(const {'uncoveredTopics': 3}).any, isTrue);
  });
  test('focus clock shows minutes and seconds', () {
    expect(formatClock(focusSeconds), '25:00');
    expect(formatClock(61), '01:01');
    expect(formatClock(0), '00:00');
  });
  _phase2();
}

void _phase2() {
  test('suggestions and chapters parse', () {
    final plan = StudyPlan.fromJson({
      'suggestions': [
        {'subjectId': 's1', 'current': 5, 'suggested': 2, 'accuracy': 20},
      ],
    });
    expect(plan.suggestions.single.suggested, 2);
    final g = ChapterGroup.fromJson({
      'subjectId': 's1',
      'name': {'en': 'Physics'},
      'topics': [
        {'topicId': 't1', 'name': {'en': 'Optics'}, 'done': false, 'itemId': 'i1', 'plannedOn': '2027-01-06'},
        {'topicId': 't2', 'name': {'en': 'Heat'}, 'done': true},
      ],
    });
    expect(g.chapters.first.itemId, 'i1');
    expect(g.chapters.last.done, isTrue);
    expect(g.chapters.last.itemId, isNull);
  });
}
