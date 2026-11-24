import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../family/data/family_api.dart' show apiErrorCode;

/// The four study partners. The server stores the kind; the app draws it.
enum PartnerKind {
  pencho('PENCHO', '✏️', 'Pencho the Pencil', 'പെൻചോ പെൻസിൽ'),
  deepu('DEEPU', '🪔', 'Deepu the Lamp', 'ദീപു വിളക്ക്'),
  vezhu('VEZHU', '🐦', 'Vezhu the Hornbill', 'വേഴാമ്പൽ വേഴു'),
  kiran('KIRAN', '🪁', 'Kiran the Kite', 'കിരൺ പട്ടം');

  const PartnerKind(this.code, this.emoji, this.nameEn, this.nameMl);
  final String code;
  final String emoji;
  final String nameEn;
  final String nameMl;

  static PartnerKind? fromCode(String? code) {
    for (final k in PartnerKind.values) {
      if (k.code == code) return k;
    }
    return null;
  }
}

class StudyPartner {
  const StudyPartner({
    required this.kind,
    required this.nickname,
    required this.stage,
    this.nextStageAt,
  });

  final PartnerKind kind;
  final String nickname;

  /// 1..5, from the longest streak.
  final int stage;

  /// Streak days that unlock the next stage; null at the last stage.
  final int? nextStageAt;
}

/// GET /me/partner: the partner (null before one is picked), the streak and
/// the shields.
class PartnerData {
  const PartnerData({
    this.partner,
    this.streak = 0,
    this.longestStreak = 0,
    this.shields = 0,
    this.maxShields = 3,
    this.shieldEveryDays = 7,
  });

  factory PartnerData.fromJson(Map<String, dynamic> json) {
    final p = json['partner'];
    StudyPartner? partner;
    if (p is Map) {
      final kind = PartnerKind.fromCode(p['kind']?.toString());
      if (kind != null) {
        partner = StudyPartner(
          kind: kind,
          nickname: p['nickname']?.toString() ?? '',
          stage: (p['stage'] as num?)?.toInt() ?? 1,
          nextStageAt: (p['nextStageAt'] as num?)?.toInt(),
        );
      }
    }
    return PartnerData(
      partner: partner,
      streak: (json['streak'] as num?)?.toInt() ?? 0,
      longestStreak: (json['longestStreak'] as num?)?.toInt() ?? 0,
      shields: (json['shields'] as num?)?.toInt() ?? 0,
      maxShields: (json['maxShields'] as num?)?.toInt() ?? 3,
      shieldEveryDays: (json['shieldEveryDays'] as num?)?.toInt() ?? 7,
    );
  }

  final StudyPartner? partner;
  final int streak;
  final int longestStreak;
  final int shields;
  final int maxShields;
  final int shieldEveryDays;
}

/// Why a nickname was refused, from the server's NICKNAME_* codes.
enum NicknameProblem { empty, tooLong, badCharacters, notAllowed, other }

NicknameProblem? nicknameProblemFrom(Object error) {
  return switch (apiErrorCode(error)) {
    'NICKNAME_EMPTY' => NicknameProblem.empty,
    'NICKNAME_TOO_LONG' => NicknameProblem.tooLong,
    'NICKNAME_BAD_CHARACTERS' => NicknameProblem.badCharacters,
    'NICKNAME_NOT_ALLOWED' => NicknameProblem.notAllowed,
    _ => null,
  };
}

class PartnerApi {
  PartnerApi(this._api);
  final ApiClient _api;

  Future<PartnerData> get() async {
    final res = await _api.get('/me/partner');
    return PartnerData.fromJson(
      Map<String, dynamic>.from(res['data'] as Map? ?? const {}),
    );
  }

  Future<PartnerData> save(PartnerKind kind, String nickname) async {
    final res = await _api.put(
      '/me/partner',
      data: {'kind': kind.code, 'nickname': nickname},
    );
    return PartnerData.fromJson(
      Map<String, dynamic>.from(res['data'] as Map? ?? const {}),
    );
  }
}

final partnerApiProvider = Provider<PartnerApi>((ref) {
  return PartnerApi(ref.watch(apiClientProvider));
});

final partnerProvider = FutureProvider.autoDispose<PartnerData>((ref) {
  return ref.watch(partnerApiProvider).get();
});
