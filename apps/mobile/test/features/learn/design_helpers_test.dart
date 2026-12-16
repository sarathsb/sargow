import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/catalog/education_catalog.dart';
import 'package:sargow/core/theme/app_theme.dart';
import 'package:sargow/core/ui/vm_widgets.dart';
import 'package:sargow/features/leaderboard/presentation/leaderboard_screen.dart';

void main() {
  group('education levels', () {
    test('lists every level the API knows, in the order learners see them', () {
      expect(
        educationLevels.map((l) => l.code),
        ['KG', 'LP', 'UP', 'HS', 'HSS', 'VHSE', 'UG', 'PG', 'COMPETITIVE', 'SKILL'],
      );
    });

    test('has no duplicate level codes', () {
      final codes = educationLevels.map((l) => l.code);
      expect(codes.toSet().length, codes.length);
    });

    test('shows only groups with something published, in the server order', () {
      expect(levelsFromApi(const []), isEmpty);
      final levels = levelsFromApi(const [
        {'level': 'COMPETITIVE', 'count': 6},
        {'level': 'HS', 'count': 3},
        {'level': 'UG', 'count': 0},
      ]);
      expect(levels.map((l) => l.code), ['COMPETITIVE', 'HS']);
      expect(levels.last.en, 'High School');
    });

    test('shows a group added in the admin panel with its own name', () {
      final level = levelsFromApi(const [
        {'level': 'ZZ_TEST_CLUBS', 'count': 1, 'name': {'en': 'Clubs'}, 'caption': '', 'color': 'navy'},
      ]).single;
      expect(level.en, 'Clubs');
      expect(level.ml, 'Clubs');
      expect(level.caption, 'Clubs');
      expect(level.badge, 'ZTC');
      expect(level.color, VmColors.navy);
    });

    test('uses the default tint for an unknown colour', () {
      final level = levelsFromApi(const [
        {'level': 'CLUBS', 'count': 1, 'name': {'en': 'Clubs'}, 'color': 'neon'},
      ]).single;
      expect(level.color, VmColors.blueTint);
    });

    test('ignores an unknown group that has no name', () {
      expect(levelsFromApi(const [{'level': 'MYSTERY', 'count': 4}]), isEmpty);
    });
  });

  group('vmLocalized', () {
    test('picks the language and falls back to English', () {
      const value = {'en': 'Physics', 'ml': 'ഭൗതികശാസ്ത്രം'};
      expect(vmLocalized(value), 'Physics');
      expect(vmLocalized(value, ml: true), 'ഭൗതികശാസ്ത്രം');
      expect(vmLocalized(const {'en': 'Maths'}, ml: true), 'Maths');
      expect(vmLocalized(null), '');
    });
  });

  group('LeaderboardRow.fromApi', () {
    test('reads the nested user and a decimal string score', () {
      final row = LeaderboardRow.fromApi({
        'rank': 2,
        'score': '91.50',
        'user': {'displayName': 'Asha Nair'},
      }, 'Learner');
      expect(row.rank, 2);
      expect(row.name, 'Asha Nair');
      expect(row.score, '91.5');
      expect(row.initials, 'AN');
    });

    test('uses the fallback name when the user is missing', () {
      final row = LeaderboardRow.fromApi(
        {'rank': 1, 'score': 90, 'user': null},
        'Learner',
      );
      expect(row.name, 'Learner');
      expect(row.score, '90');
    });
  });

  testWidgets('VmPillTabs reports the tapped tab', (tester) async {
    int? tapped;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: VmPillTabs(
            labels: const ['Notes', 'PYQ'],
            selected: 0,
            onSelected: (i) => tapped = i,
          ),
        ),
      ),
    );
    await tester.tap(find.text('PYQ'));
    expect(tapped, 1);
  });
}
