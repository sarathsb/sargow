import 'package:flutter/material.dart' hide Badge;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/badges/data/badges_api.dart';
import 'package:sargow/features/badges/presentation/badges_screen.dart';

class _FakeBadges implements BadgesApi {
  _FakeBadges(this.list);
  final BadgeList list;

  @override
  Future<BadgeList> load() async => list;
}

Badge _badge(
  String code,
  String title,
  int current,
  int target, {
  bool earned = false,
}) => Badge(
  code: code,
  title: {'en': title, 'ml': title},
  description: {'en': '$title desc', 'ml': '$title desc'},
  current: current,
  target: target,
  earnedAt: earned ? DateTime(2026, 12, 1) : null,
);

Future<void> _pump(WidgetTester tester, BadgeList list) => tester.pumpWidget(
  ProviderScope(
    overrides: [
      badgesApiProvider.overrideWithValue(_FakeBadges(list)),
      appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
    ],
    child: const MaterialApp(home: BadgesScreen()),
  ),
);

void main() {
  testWidgets('lists earned first, with progress on locked badges', (
    tester,
  ) async {
    await _pump(
      tester,
      BadgeList([
        _badge('streak_30', 'One month', 3, 30),
        _badge('first_quiz', 'First step', 1, 1, earned: true),
      ], const []),
    );
    await tester.pumpAndSettle();
    expect(find.text('1 of 2 earned'), findsOneWidget);
    expect(find.text('3 / 30'), findsOneWidget);
    final first = tester.getTopLeft(find.text('First step')).dy;
    final locked = tester.getTopLeft(find.text('One month')).dy;
    expect(first, lessThan(locked));
  });

  testWidgets('announces newly earned badges', (tester) async {
    await _pump(
      tester,
      BadgeList(
        [_badge('first_quiz', 'First step', 1, 1, earned: true)],
        const ['first_quiz'],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('New badge earned! (1)'), findsOneWidget);
  });
}
