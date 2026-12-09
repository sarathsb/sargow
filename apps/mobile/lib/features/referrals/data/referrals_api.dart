import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

class ReferralInfo {
  const ReferralInfo({
    required this.eligible,
    required this.rewardDays,
    required this.invited,
    required this.rewarded,
    required this.earnedDays,
    required this.referredBy,
    required this.referredRewarded,
    this.code,
  });

  factory ReferralInfo.fromJson(Map<String, dynamic> json) => ReferralInfo(
    eligible: json['eligible'] == true,
    rewardDays: (json['rewardDays'] as num?)?.toInt() ?? 7,
    invited: (json['invited'] as num?)?.toInt() ?? 0,
    rewarded: (json['rewarded'] as num?)?.toInt() ?? 0,
    earnedDays: (json['earnedDays'] as num?)?.toInt() ?? 0,
    referredBy: json['referredBy'] == true,
    referredRewarded: json['referredRewarded'] == true,
    code: json['code']?.toString(),
  );

  /// False for children: the programme is for adults.
  final bool eligible;
  final String? code;
  final int rewardDays;
  final int invited;
  final int rewarded;
  final int earnedDays;
  final bool referredBy;
  final bool referredRewarded;
}

class ReferralsApi {
  ReferralsApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? const {});

  Future<ReferralInfo> mine() async =>
      ReferralInfo.fromJson(_map(await _api.get('/referrals/me')));

  Future<ReferralInfo> redeem(String code) async => ReferralInfo.fromJson(
    _map(await _api.post('/referrals/redeem', data: {'code': code})),
  );
}

final referralsApiProvider = Provider<ReferralsApi>(
  (ref) => ReferralsApi(ref.watch(apiClientProvider)),
);
