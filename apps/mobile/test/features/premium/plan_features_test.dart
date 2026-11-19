import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/premium/application/plan_features.dart';

void main() {
  const en = AppStrings(ml: false);
  const ml = AppStrings(ml: true);

  test('flag object: true keys become labels, false/null are skipped', () {
    final labels = planFeatureLabels(
      {'premiumQuizzes': true, 'adFree': false, 'analytics': null},
      en,
    );
    expect(labels, ['Premium quizzes']);
  });

  test('flag object: unknown keys are humanized, values shown', () {
    expect(planFeatureLabels({'liveDoubts': true, 'max_devices': 2}, en),
        ['Live doubts', 'Max devices: 2']);
  });

  test('localized list object picks the user language, falls back to en', () {
    final features = {
      'en': ['All mocks'],
      'ml': ['എല്ലാ മോക്കുകളും'],
    };
    expect(planFeatureLabels(features, en), ['All mocks']);
    expect(planFeatureLabels(features, ml), ['എല്ലാ മോക്കുകളും']);
    expect(planFeatureLabels({'en': ['All mocks']}, ml), ['All mocks']);
  });

  test('plain and localized string lists', () {
    expect(planFeatureLabels(['Daily quiz'], en), ['Daily quiz']);
    expect(
      planFeatureLabels([
        {'en': 'Notes', 'ml': 'നോട്ടുകൾ'},
      ], ml),
      ['നോട്ടുകൾ'],
    );
  });

  test('unexpected shapes do not throw', () {
    expect(planFeatureLabels(null, en), isEmpty);
    expect(planFeatureLabels('premium', en), isEmpty);
    expect(planFeatureLabels(42, en), isEmpty);
    expect(planFeatureLabels({'en': 42}, en), isEmpty);
    expect(planFeatureLabels({'en': 'One line'}, en), ['One line']);
  });

  test('localizedText picks ml, falls back to en, then fallback', () {
    expect(localizedText({'en': 'Plan A', 'ml': 'പ്ലാൻ എ'}, ml), 'പ്ലാൻ എ');
    expect(localizedText({'en': 'Plan A'}, ml), 'Plan A');
    expect(localizedText(null, en, fallback: 'Plan'), 'Plan');
    expect(localizedText(<String, dynamic>{}, en, fallback: 'Plan'), 'Plan');
  });
}
