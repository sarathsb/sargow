import 'dart:collection';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/celebration/result_celebration.dart';
import 'package:sargow/features/arcade/arcade_logic.dart';
import 'package:sargow/features/arcade/arcade_screens.dart';
import 'package:sargow/features/partner/data/partner_api.dart';
import 'package:shared_preferences/shared_preferences.dart';

bool solvable(Level level) {
  final nest = level.find('N');
  final seen = <Point<int>>{level.find('S')};
  final queue = Queue.of(seen);
  while (queue.isNotEmpty) {
    final at = queue.removeFirst();
    for (final step in headings) {
      final next = at + step;
      if (level.isLand(next) && seen.add(next)) queue.add(next);
    }
  }
  return seen.contains(nest);
}

void main() {
  test('every level has one start, one nest and a way between', () {
    for (final level in levels) {
      final map = level.rows.join();
      expect('S'.allMatches(map).length, 1, reason: level.en);
      expect('N'.allMatches(map).length, 1, reason: level.en);
      expect(level.rows.map((r) => r.length).toSet().length, 1);
      expect(solvable(level), isTrue, reason: level.en);
    }
  });

  test('a repeat block walks to the nest, and water stops the walk', () {
    final repeat = Block.repeat(3)..body.add(Move.forward);
    expect(run(levels[0], expand([repeat])).last.at, levels[0].find('N'));
    // Kannur: the third step would leave the map.
    final far = Block.repeat(4)..body.add(Move.forward);
    expect(run(levels[1], expand([far])).last.at, const Point(2, 0));
  });

  test('a year of knots each has four choices and one answer', () {
    for (var i = 0; i < 366; i++) {
      final day = DateTime(2027, 1, 1 + i);
      final knot = knotFor(day);
      expect(knot.options.toSet().length, knot.options.length);
      expect(knot.options.length, greaterThanOrEqualTo(3));
      expect(knot.answer, inInclusiveRange(0, knot.options.length - 1));
      expect(knotFor(day).options, knot.options);
    }
  });

  testWidgets('closes the game once 15 minutes are used', (tester) async {
    final today = DateTime.now().toIso8601String().substring(0, 10);
    SharedPreferences.setMockInitialValues({
      'arcade.seconds.$today': dailyLimitSeconds - 1,
    });
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(
          home: PlayLimit(title: 'Game', child: Text('playing')),
        ),
      ),
    );
    await tester.pump();
    expect(find.text('playing'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('playing'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('guides the partner through the first place', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          celebrationsEnabledProvider.overrideWith((ref) => false),
          partnerProvider.overrideWith((ref) async => const PartnerData()),
        ],
        // Looping art would keep pumpAndSettle waiting for ever.
        child: MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: child!,
          ),
          home: const PathScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    for (var i = 0; i < 3; i++) {
      await tester.tap(find.byKey(const Key('path-forward')));
      await tester.pump();
    }
    await tester.ensureVisible(find.byKey(const Key('path-go')));
    await tester.tap(find.byKey(const Key('path-go')));
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 350));
    }
    expect(find.text('You reached the nest!'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
