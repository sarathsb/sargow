import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/more/data/recent_searches.dart';
import 'package:sargow/features/progress/presentation/study_calendar.dart';

void main() {
  testWidgets('calendar counts only this month\'s study days', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StudyCalendar(
            days: const {'2026-11-02', '2026-11-29', '2026-10-31'},
            strings: AppStrings(ml: false),
            now: DateTime(2026, 11, 29),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('2 study days this month'), findsOneWidget);
    expect(find.text('30'), findsOneWidget);
    expect(find.text('31'), findsNothing);
  });

  test('recent searches: newest first, no repeats, six at most', () {
    var list = <String>[];
    for (final t in ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'B', '  ']) {
      list = RecentSearches.merge(list, t);
    }
    expect(list, ['B', 'g', 'f', 'e', 'd', 'c']);
  });
}
