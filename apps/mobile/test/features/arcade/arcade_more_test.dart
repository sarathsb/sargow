import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/celebration/result_celebration.dart';
import 'package:sargow/features/arcade/arcade_logic.dart';
import 'package:sargow/features/arcade/arcade_more_screens.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The game with motion off, so looping art does not keep the test waiting.
Future<void> open(WidgetTester tester, Widget game) async {
  SharedPreferences.setMockInitialValues({});
  tester.view.physicalSize = const Size(1200, 2400);
  tester.view.devicePixelRatio = 2;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [celebrationsEnabledProvider.overrideWith((ref) => false)],
      child: MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: game,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> tap(WidgetTester tester, String key) async {
  await tester.tap(find.byKey(Key(key)));
  await tester.pump();
}

void main() {
  test('words are unique and spelt in capitals', () {
    expect(words.map((w) => w.en).toSet().length, words.length);
    expect(words.map((w) => w.ml).toSet().length, words.length);
    for (final w in words) {
      expect(w.en, matches(RegExp(r'^[A-Z]{3,}$')));
    }
  });

  test('a pair deck holds each word once in each language', () {
    final deck = pairDeck(Random(1));
    expect(deck.length, pairCount * 2);
    for (final id in deck.map((c) => c.pair).toSet()) {
      final two = deck.where((c) => c.pair == id).toList();
      expect(two.map((c) => c.text).toSet(), {words[id].en, words[id].ml});
    }
  });

  test('scrambled letters are the same letters in another order', () {
    final random = Random(2);
    for (final w in words) {
      final mixed = scramble(w.en, random);
      expect(mixed.join(), isNot(w.en));
      expect([...mixed]..sort(), w.en.split('')..sort());
    }
  });

  test('balloons have different values and grow harder', () {
    final random = Random(3);
    for (var i = 0; i < 100; i++) {
      for (var round = 0; round < balloonRounds; round++) {
        final balloons = balloonRound(round, random);
        expect(balloons.length, 4 + round ~/ 2);
        expect(balloons.map((b) => b.value).toSet().length, balloons.length);
        expect(balloons.any((b) => b.text.contains('+')), round >= 3);
        for (final b in balloons) {
          final sum = b.text
              .split(' + ')
              .map(int.parse)
              .reduce((a, c) => a + c);
          expect(sum, b.value);
        }
      }
    }
  });

  testWidgets('matching every pair finishes Word Pairs', (tester) async {
    await open(tester, PairsScreen(random: Random(4)));
    final deck = pairDeck(Random(4));
    for (final id in deck.map((c) => c.pair).toSet()) {
      for (var i = 0; i < deck.length; i++) {
        if (deck[i].pair == id) await tap(tester, 'card-$i');
      }
    }
    expect(find.text('All pairs found in $pairCount turns!'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('two different cards turn back over', (tester) async {
    await open(tester, PairsScreen(random: Random(4)));
    final deck = pairDeck(Random(4));
    final other = deck.indexWhere((c) => c.pair != deck[0].pair);
    await tap(tester, 'card-0');
    await tap(tester, 'card-$other');
    expect(find.text(deck[0].text), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text(deck[0].text), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('building each word finishes Spell It', (tester) async {
    await open(tester, SpellScreen(random: Random(5)));
    final random = Random(5);
    final round = spellRound(random);
    for (final word in round) {
      final letters = scramble(words[word].en, random);
      final used = <int>{};
      for (final letter in words[word].en.split('')) {
        final i = [
          for (var i = 0; i < letters.length; i++)
            if (letters[i] == letter && !used.contains(i)) i,
        ].first;
        used.add(i);
        await tap(tester, 'letter-$i');
      }
      await tap(tester, 'spell-next');
    }
    expect(find.text('You spelt all $spellCount words!'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('popping in order clears Balloon Pop', (tester) async {
    await open(tester, BalloonScreen(random: Random(6)));
    final random = Random(6);
    for (var round = 0; round < balloonRounds; round++) {
      final balloons = balloonRound(round, random);
      final order = List.generate(balloons.length, (i) => i)
        ..sort((a, b) => balloons[a].value.compareTo(balloons[b].value));
      // The largest first is refused and costs a mistake.
      if (round == 0) await tap(tester, 'balloon-${order.last}');
      for (final i in order) {
        await tap(tester, 'balloon-$i');
      }
      await tester.pumpAndSettle();
    }
    expect(find.text('All popped! Mistakes: 1'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
