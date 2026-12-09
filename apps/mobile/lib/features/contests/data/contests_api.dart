import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

const leagueTiers = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'];

class LeagueRow {
  const LeagueRow({
    required this.rank,
    required this.name,
    required this.xp,
    required this.me,
    this.avatar,
    this.zone,
  });

  factory LeagueRow.fromJson(Map<String, dynamic> json) => LeagueRow(
    rank: (json['rank'] as num?)?.toInt() ?? 0,
    name: json['name']?.toString() ?? '',
    xp: (json['xp'] as num?)?.toInt() ?? 0,
    me: json['me'] == true,
    avatar: json['avatar']?.toString(),
    zone: json['zone']?.toString(),
  );

  final int rank;
  final String name;
  final int xp;
  final bool me;
  final String? avatar;

  /// 'PROMOTE', 'DEMOTE' or null.
  final String? zone;
}

class LeagueWeek {
  const LeagueWeek({
    required this.tier,
    required this.joined,
    required this.myXp,
    required this.endsAt,
    this.myRank,
    this.up = 0,
    this.down = 0,
    this.minXpToPromote = 30,
    this.lastOutcome,
    this.standings = const [],
  });

  factory LeagueWeek.fromJson(Map<String, dynamic> json) => LeagueWeek(
    tier: json['tier']?.toString() ?? 'BRONZE',
    joined: json['joined'] == true,
    myXp: (json['myXp'] as num?)?.toInt() ?? 0,
    endsAt:
        DateTime.tryParse(json['endsAt']?.toString() ?? '') ?? DateTime.now(),
    myRank: (json['myRank'] as num?)?.toInt(),
    up: (json['up'] as num?)?.toInt() ?? 0,
    down: (json['down'] as num?)?.toInt() ?? 0,
    minXpToPromote: (json['minXpToPromote'] as num?)?.toInt() ?? 30,
    lastOutcome: (json['lastWeek'] as Map?)?['outcome']?.toString(),
    standings: [
      for (final r in (json['standings'] as List?) ?? const [])
        LeagueRow.fromJson(Map<String, dynamic>.from(r as Map)),
    ],
  );

  final String tier;
  final bool joined;
  final int myXp;
  final DateTime endsAt;
  final int? myRank;
  final int up;
  final int down;
  final int minXpToPromote;

  /// PROMOTED, STAYED or DEMOTED for last week, if there was one.
  final String? lastOutcome;
  final List<LeagueRow> standings;
}

class Battle {
  const Battle({
    required this.id,
    required this.quizId,
    required this.state,
    required this.myDone,
    required this.theirDone,
    required this.xpEarned,
    this.code,
    this.opponentName,
    this.myScore,
    this.theirScore,
    this.result,
  });

  factory Battle.fromJson(Map<String, dynamic> json) => Battle(
    id: json['id'] as String,
    quizId: json['quizId'] as String,
    state: json['state']?.toString() ?? 'WAITING',
    myDone: json['myDone'] == true,
    theirDone: json['theirDone'] == true,
    xpEarned: (json['xpEarned'] as num?)?.toInt() ?? 0,
    code: json['code']?.toString(),
    opponentName: (json['opponent'] as Map?)?['name']?.toString(),
    myScore: (json['myScore'] as num?)?.toDouble(),
    theirScore: (json['theirScore'] as num?)?.toDouble(),
    result: json['result']?.toString(),
  );

  final String id;
  final String quizId;

  /// WAITING, ACTIVE, DONE or EXPIRED.
  final String state;
  final bool myDone;
  final bool theirDone;
  final int xpEarned;

  /// Share this while nobody has joined yet.
  final String? code;
  final String? opponentName;
  final double? myScore;
  final double? theirScore;

  /// WIN, LOSE or DRAW once both have finished.
  final String? result;

  bool get canPlay => !myDone && (state == 'ACTIVE' || state == 'WAITING');
}

class ExamOption {
  const ExamOption(this.id, this.name);
  final String id;
  final Map<String, String> name;
}

class ContestsApi {
  ContestsApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? const {});

  Future<LeagueWeek> league() async =>
      LeagueWeek.fromJson(_map(await _api.get('/leagues/me')));

  Future<List<Battle>> battles() async => [
    for (final raw in await _api.getList('/battles'))
      Battle.fromJson(Map<String, dynamic>.from(raw as Map)),
  ];

  Future<Battle> create(String examId) async => Battle.fromJson(
    _map(await _api.post('/battles', data: {'examId': examId})),
  );

  Future<Battle> join(String code) async => Battle.fromJson(
    _map(await _api.post('/battles/join', data: {'code': code})),
  );

  Future<List<ExamOption>> exams() async {
    final res = await _api.get('/exams', query: {'limit': 100});
    final items = (res['data'] as Map?)?['items'] as List? ?? const [];
    return [
      for (final raw in items)
        if (raw is Map && raw['id'] != null)
          ExamOption(raw['id'].toString(), {
            for (final e in ((raw['name'] as Map?) ?? const {}).entries)
              e.key.toString(): e.value.toString(),
          }),
    ];
  }
}

final contestsApiProvider = Provider<ContestsApi>(
  (ref) => ContestsApi(ref.watch(apiClientProvider)),
);
