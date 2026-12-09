import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/celebration/result_celebration.dart';
import 'package:sargow/features/partner/data/partner_api.dart';

Widget _app(Widget home, {bool reduce = true}) => ProviderScope(
  overrides: [
    partnerProvider.overrideWith(
      (ref) async => const PartnerData(
        partner: StudyPartner(
          kind: PartnerKind.pencho,
          nickname: 'Penny',
          stage: 1,
        ),
      ),
    ),
    appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
  ],
  child: MaterialApp(
    builder: (c, child) => MediaQuery(
      data: MediaQuery.of(c).copyWith(disableAnimations: reduce),
      child: child!,
    ),
    home: home,
  ),
);

Widget _host(CelebrationSpec spec, void Function(CelebrationChoice?) on) =>
    CelebrateOnce(
      spec: spec,
      onChoice: on,
      child: const Scaffold(body: Text('underneath')),
    );

void main() {
  void tall(WidgetTester t) {
    t.view.physicalSize = const Size(800, 2000);
    t.view.devicePixelRatio = 2;
    addTearDown(t.view.reset);
  }

  test('outcome, stars and counted text follow the marks', () {
    expect(outcomeForFraction(0.9), Outcome.win);
    expect(outcomeForFraction(0.6), Outcome.good);
    expect(outcomeForFraction(0.2), Outcome.lose);
    expect([0.95, 0.7, 0.4, 0.1].map(starsForFraction), [3, 2, 1, 0]);
    expect(countedText('8 / 10', 0.5), '4 / 10');
    expect(countedText('8 / 10', 1), '8 / 10');
    expect(countedText('Done', 0.5), 'Done');
  });

  testWidgets('a win shows score, stars, XP and the partner talking', (
    tester,
  ) async {
    tall(tester);
    CelebrationChoice? got;
    await tester.pumpWidget(
      _app(
        _host(
          const CelebrationSpec(
            outcome: Outcome.win,
            scoreText: '9 / 10',
            scoreFraction: 0.9,
            stars: 3,
            xp: 25,
          ),
          (c) => got = c,
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byKey(const Key('celebration-title')), findsOneWidget);
    expect(find.text('Amazing!'), findsOneWidget);
    expect(find.text('9 / 10'), findsOneWidget);
    expect(find.text('+25 XP'), findsOneWidget);
    expect(find.byKey(const Key('star-on-2')), findsOneWidget);
    expect(find.textContaining('Penny is jumping for joy'), findsOneWidget);
    await tester.tap(find.byKey(const Key('celebration-primary')));
    await tester.pumpAndSettle();
    expect(got, CelebrationChoice.primary);
    expect(find.byKey(const Key('celebration-title')), findsNothing);
    expect(find.text('underneath'), findsOneWidget);
  });

  testWidgets('a loss is kind, with an empty star and no XP chip', (
    tester,
  ) async {
    tall(tester);
    await tester.pumpWidget(
      _app(
        _host(
          const CelebrationSpec(
            outcome: Outcome.lose,
            scoreText: '2 / 10',
            scoreFraction: 0.2,
            stars: 0,
            secondaryLabel: 'Close',
          ),
          (_) {},
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Keep going!'), findsOneWidget);
    expect(find.byKey(const Key('star-off-0')), findsOneWidget);
    expect(find.byKey(const Key('celebration-xp')), findsNothing);
    expect(find.textContaining('Penny is with you'), findsOneWidget);
    await tester.tap(find.byKey(const Key('celebration-secondary')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('celebration-title')), findsNothing);
  });

  testWidgets('animates in and finishes cleanly when motion is allowed', (
    tester,
  ) async {
    tall(tester);
    await tester.pumpWidget(
      _app(
        _host(
          const CelebrationSpec(
            outcome: Outcome.win,
            scoreText: '10 / 10',
            scoreFraction: 1,
            stars: 3,
          ),
          (_) {},
        ),
        reduce: false,
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    // Mid-animation the score is still counting up.
    expect(find.text('10 / 10'), findsNothing);
    await tester.pump(const Duration(seconds: 4));
    expect(find.text('10 / 10'), findsOneWidget);
    await tester.tap(find.byKey(const Key('celebration-primary')));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('can be switched off', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [celebrationsEnabledProvider.overrideWith((ref) => false)],
        child: MaterialApp(
          home: _host(const CelebrationSpec(outcome: Outcome.win), (_) {}),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('celebration-title')), findsNothing);
  });
}
