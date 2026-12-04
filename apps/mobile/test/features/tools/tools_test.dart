import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/tools/offline_tools.dart';
import 'package:sargow/features/tools/reference_data.dart';

void main() {
  test('has all 118 elements and finds them', () {
    expect(elements.length, 118);
    expect(elements.last.name, 'Oganesson');
    expect(findElements('na').first.name, 'Sodium');
    expect(findElements('26').single.symbol, 'Fe');
    expect(findElements('carb').single.valency, '4');
  });

  test('converts units and temperatures', () {
    expect(convert(2, 'Length', 'kilometre', 'metre'), 2000);
    expect(convert(36, 'Speed', 'km/h', 'm/s'), closeTo(10, 1e-9));
    expect(convert(100, 'Temperature', '°C', '°F'), 212);
    expect(convert(0, 'Temperature', '°C', 'K'), 273.15);
  });

  test('counts completed age', () {
    expect(ageOn(DateTime(2000, 3, 15), DateTime(2027, 1, 1)), (
      years: 26,
      months: 9,
      days: 17,
    ));
    expect(ageOn(DateTime(2000, 1, 1), DateTime(2027, 1, 1)).years, 27);
  });

  test('grades and daily word', () {
    expect(gradeFor(90), 'A+');
    expect(gradeFor(29.9), 'D');
    expect(wordFor(DateTime(2026, 1, 1)), dailyWords.first);
    expect(wordFor(DateTime(2026, 1, 2)), dailyWords[1]);
  });

  test('every drill sum has a whole, non negative answer', () {
    final random = Random(1);
    for (var i = 0; i < 200; i++) {
      expect(makeSum(random).answer, greaterThanOrEqualTo(0));
    }
  });
}
