import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/gk/fact_of_the_day.dart';

Widget _app(Future<GkFact?> Function() load, {bool ml = false}) =>
    ProviderScope(
      overrides: [
        gkFactProvider.overrideWith((ref) => load()),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: const MaterialApp(home: Scaffold(body: FactOfTheDayCard())),
    );

void main() {
  test('reads a fact and treats empty as none', () {
    final f = GkFact.fromJson({
      'text': {'en': 'Hi'},
      'category': 'India',
    });
    expect(f?.category, 'India');
    expect(GkFact.fromJson(null), isNull);
    expect(
      GkFact.fromJson({
        'text': {'en': ''},
      }),
      isNull,
    );
  });

  testWidgets('shows the English fact and its category', (tester) async {
    await tester.pumpWidget(
      _app(
        () async => const GkFact(
          text: {'en': 'Kerala has 14 districts.', 'ml': 'മ'},
          category: 'Kerala',
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Kerala has 14 districts.'), findsOneWidget);
    expect(find.text('Fact of the day · Kerala'), findsOneWidget);
  });

  testWidgets('prefers Malayalam', (tester) async {
    await tester.pumpWidget(
      _app(
        () async => const GkFact(text: {'en': 'EN', 'ml': 'മലയാളം'}),
        ml: true,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('മലയാളം'), findsOneWidget);
  });

  testWidgets('falls back to English without a translation', (tester) async {
    await tester.pumpWidget(
      _app(() async => const GkFact(text: {'en': 'Only English'}), ml: true),
    );
    await tester.pumpAndSettle();
    expect(find.text('Only English'), findsOneWidget);
  });

  testWidgets('shows nothing when there is no fact', (tester) async {
    await tester.pumpWidget(_app(() async => null));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('fact-text')), findsNothing);
  });

  testWidgets('shows nothing when the call fails', (tester) async {
    await tester.pumpWidget(_app(() async => throw Exception('offline')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('fact-text')), findsNothing);
  });
}
