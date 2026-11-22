import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ads/ads.dart';

void main() {
  const unit = 'ca-app-pub-3940256099942544/6300978111';

  test('missing fields are treated as a child and ads stay off', () {
    final c = AdsConfig.fromJson({});
    expect(c.enabled, isFalse);
    expect(c.childDirected, isTrue);
    expect(c.nonPersonalized, isTrue);
    expect(c.maxAdContentRating, 'G');
  });

  test('premium learners get nothing', () {
    final c = AdsConfig.fromJson({'enabled': false, 'reason': 'premium', 'placements': []});
    expect(c.placement(AdKeys.homeBanner, 'BANNER'), isNull);
  });

  test('a placement is used only for its own key and format', () {
    final c = AdsConfig.fromJson({
      'enabled': true,
      'childDirected': false,
      'nonPersonalized': false,
      'maxAdContentRating': 'PG',
      'placements': [
        {'key': 'home_banner', 'format': 'BANNER', 'androidUnitId': unit},
      ],
    });
    expect(c.childDirected, isFalse);
    expect(c.placement(AdKeys.homeBanner, 'BANNER')?.androidUnitId, unit);
    expect(c.placement(AdKeys.homeBanner, 'INTERSTITIAL'), isNull);
    expect(c.placement(AdKeys.practiceBanner, 'BANNER'), isNull);
  });
}
