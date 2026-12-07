import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/leaderboard/presentation/leaderboard_screen.dart';
import 'package:sargow/features/leaderboard/presentation/rank_share_card.dart';

Future<void> _pump(WidgetTester tester, Widget child) => tester.pumpWidget(
  ProviderScope(
    overrides: [
      appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
    ],
    child: MaterialApp(home: Scaffold(body: child)),
  ),
);

void main() {
  test('the API marks the learner\'s own row', () {
    final mine = LeaderboardRow.fromApi({
      'rank': 4,
      'score': 120,
      'me': true,
      'user': {'displayName': 'Comet'},
    }, 'Learner');
    final other = LeaderboardRow.fromApi({
      'rank': 1,
      'score': 300,
      'user': {'displayName': 'Asha'},
    }, 'Learner');
    expect(mine.me, isTrue);
    expect(other.me, isFalse);
  });

  testWidgets('rank card shows rank, period, district and the brand', (
    tester,
  ) async {
    await _pump(
      tester,
      const RankShareCard(
        rank: 4,
        score: '120',
        periodLabel: 'This week',
        avatarLabel: '🦉',
        district: 'Kollam',
      ),
    );
    expect(find.text('#4'), findsOneWidget);
    expect(find.text('in Kollam on Sargow'), findsOneWidget);
    expect(find.text('This week · 120 points'), findsOneWidget);
    expect(find.textContaining('Sargow ·'), findsOneWidget);
    expect(find.text('🦉'), findsOneWidget);
  });

  testWidgets('the share sheet offers a share button', (tester) async {
    await _pump(
      tester,
      Builder(
        builder: (context) => TextButton(
          onPressed: () => showRankShareSheet(
            context,
            const RankShareCard(rank: 2, score: '90', periodLabel: 'All time'),
          ),
          child: const Text('open'),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('#2'), findsOneWidget);
    expect(find.text('on the Sargow leaderboard'), findsOneWidget);
    expect(find.text('Share result'), findsOneWidget);
  });
}
