import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/study_plan/data/study_plan_api.dart';
import 'package:sargow/features/study_plan/presentation/exam_day_checklist_screen.dart';
import 'package:sargow/features/study_plan/presentation/plan_pdf.dart';

void main() {
  testWidgets('a long plan becomes a PDF with several pages', (tester) async {
    final plan = StudyPlan.fromJson({
      'progress': {'total': 200, 'done': 0, 'percent': 0},
    });
    final group = ChapterGroup.fromJson({
      'subjectId': 's',
      'name': {'en': 'Physics', 'ml': 'ഭൗതികശാസ്ത്രം'},
      'topics': [
        for (var i = 0; i < 120; i++)
          {'topicId': '$i', 'name': {'en': 'Chapter $i'}},
      ],
    });
    final lines = planLines(AppStrings(ml: false), plan, [group]);
    await tester.runAsync(() async {
      final bytes = await buildPlanPdf(lines);
      final text = latin1.decode(bytes);
      expect(text.startsWith('%PDF'), isTrue);
      expect(RegExp(r'/Type\s*/Page\b').allMatches(text).length, greaterThan(1));
    });
  });

  test('a saved checklist section is read in both languages', () {
    final section = checklistSectionFromJson({
      'title': {'en': 'Night', 'ml': 'രാത്രി'},
      'items': [
        {'en': 'Sleep', 'ml': 'ഉറങ്ങുക'},
      ],
    });
    expect(section.titleMl, 'രാത്രി');
    expect(section.items.single, ('Sleep', 'ഉറങ്ങുക'));
  });
}
