import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

class Badge {
  const Badge({
    required this.code,
    required this.title,
    required this.description,
    required this.current,
    required this.target,
    this.earnedAt,
  });

  final String code;
  final Map<String, String> title;
  final Map<String, String> description;
  final int current;
  final int target;
  final DateTime? earnedAt;

  bool get earned => earnedAt != null;

  factory Badge.fromJson(Map<String, dynamic> json) {
    Map<String, String> text(Object? v) => v is Map
        ? v.map((k, val) => MapEntry(k.toString(), val.toString()))
        : const {};
    return Badge(
      code: json['code'].toString(),
      title: text(json['title']),
      description: text(json['description']),
      current: (json['current'] as num?)?.toInt() ?? 0,
      target: (json['target'] as num?)?.toInt() ?? 1,
      earnedAt: DateTime.tryParse(json['earnedAt']?.toString() ?? ''),
    );
  }
}

class BadgeList {
  const BadgeList(this.badges, this.newlyEarned);
  final List<Badge> badges;
  final List<String> newlyEarned;
}

abstract class BadgesApi {
  /// Also awards any badge the learner has newly earned.
  Future<BadgeList> load();
}

class _LiveBadgesApi implements BadgesApi {
  _LiveBadgesApi(this._api);
  final ApiClient _api;

  @override
  Future<BadgeList> load() async {
    final res = await _api.get('/progress/badges');
    final data = Map<String, dynamic>.from(res['data'] as Map);
    return BadgeList(
      [
        for (final b in (data['badges'] as List? ?? const []))
          Badge.fromJson(Map<String, dynamic>.from(b as Map)),
      ],
      [
        for (final c in (data['newlyEarned'] as List? ?? const []))
          c.toString(),
      ],
    );
  }
}

final badgesApiProvider = Provider<BadgesApi>(
  (ref) => _LiveBadgesApi(ref.watch(apiClientProvider)),
);
