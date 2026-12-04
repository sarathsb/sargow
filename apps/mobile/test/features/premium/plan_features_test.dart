import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/premium/data/billing_api.dart';

void main() {
  test('plan feature flags become readable lines (en and ml)', () {
    final flags = {'premiumQuizzes': true, 'adFree': true, 'analytics': false};
    expect(planFeatures(flags, ml: false), ['Premium quizzes', 'No ads']);
    expect(planFeatures(flags, ml: true).length, 2);
  });

  test('older plans that send a list still work', () {
    expect(planFeatures(['Daily quiz', {'en': 'Notes'}], ml: false), ['Daily quiz', 'Notes']);
  });

  test('list features follow the language, falling back to English', () {
    final features = [
      {'en': 'Notes', 'ml': 'നോട്ടുകൾ'},
      {'en': 'Mocks'},
    ];
    expect(planFeatures(features, ml: true), ['നോട്ടുകൾ', 'Mocks']);
    expect(planFeatures(features, ml: false), ['Notes', 'Mocks']);
  });

  test('missing features give an empty list instead of crashing', () {
    expect(planFeatures(null, ml: false), isEmpty);
  });
}
