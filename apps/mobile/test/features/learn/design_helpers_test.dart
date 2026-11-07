import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vidhyamithru_mobile/core/catalog/education_catalog.dart';
import 'package:vidhyamithru_mobile/core/ui/vm_widgets.dart';
import 'package:vidhyamithru_mobile/features/leaderboard/presentation/leaderboard_screen.dart';

void main() {
  group('education catalog', () {
    test('covers every level on the home page', () {
      expect(
        educationLevels.map((l) => l.code),
        ['KG', 'LP', 'UP', 'HS', 'HSS', 'UG', 'PG', 'COMPETITIVE', 'SKILL'],
      );
    });

    test('has no duplicate track slugs', () {
      final slugs = educationLevels.expand((l) => l.tracks).map((t) => t.slug);
      expect(slugs.toSet().length, slugs.length);
    });

    test('adds the medium to school tracks only', () {
      expect(
        trackSlugForMedium('ker-scert-10', malayalamMedium: false),
        'ker-scert-10-en',
      );
      expect(
        trackSlugForMedium('ker-hse-2-science', malayalamMedium: true),
        'ker-hse-2-science-ml',
      );
      expect(trackSlugForMedium('ug-bcom', malayalamMedium: true), 'ug-bcom');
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
