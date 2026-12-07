import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

/// The learner's own saved answer and self-marks.
class WrittenMine {
  const WrittenMine({
    required this.text,
    required this.pointsHit,
    required this.checked,
    this.pointsTotal,
  });

  final String text;
  final List<int> pointsHit;
  final int? pointsTotal;
  final bool checked;

  factory WrittenMine.fromJson(Map<String, dynamic> json) => WrittenMine(
    text: json['text']?.toString() ?? '',
    pointsHit: [
      for (final i in (json['pointsHit'] as List? ?? const []))
        (i as num).toInt(),
    ],
    pointsTotal: (json['pointsTotal'] as num?)?.toInt(),
    checked: json['checked'] == true,
  );
}

/// One row of a chapter's written questions; never carries the key.
class WrittenItem {
  const WrittenItem({
    required this.id,
    required this.type,
    required this.stem,
    required this.pointCount,
    this.locked = false,
    this.year,
    this.pointsHit,
    this.checked = false,
  });

  final String id;
  final String type;
  final Object? stem;
  final int pointCount;
  final bool locked;
  final int? year;

  /// How many points the learner ticked last time, if they wrote an answer.
  final int? pointsHit;
  final bool checked;

  bool get isLong => type == 'LONG_ANSWER';

  factory WrittenItem.fromJson(Map<String, dynamic> json) {
    final mine = json['mine'];
    return WrittenItem(
      id: json['id'].toString(),
      type: json['type']?.toString() ?? 'SHORT_ANSWER',
      stem: json['stem'],
      pointCount: (json['pointCount'] as num?)?.toInt() ?? 0,
      locked: json['locked'] == true,
      year: (json['year'] as num?)?.toInt(),
      pointsHit: mine is Map ? (mine['pointsHit'] as num?)?.toInt() : null,
      checked: mine is Map && mine['checked'] == true,
    );
  }
}

/// A written question; [modelAnswer] and [points] only after an answer.
class WrittenDetail {
  const WrittenDetail({
    required this.id,
    required this.type,
    required this.stem,
    required this.maxLength,
    required this.pointCount,
    this.mine,
    this.modelAnswer,
    this.points = const [],
    this.explanation,
  });

  final String id;
  final String type;
  final Object? stem;
  final int maxLength;
  final int pointCount;
  final WrittenMine? mine;
  final Object? modelAnswer;
  final List<Object?> points;
  final Object? explanation;

  bool get revealed => modelAnswer != null;

  factory WrittenDetail.fromJson(Map<String, dynamic> json) => WrittenDetail(
    id: json['id'].toString(),
    type: json['type']?.toString() ?? 'SHORT_ANSWER',
    stem: json['stem'],
    maxLength: (json['maxLength'] as num?)?.toInt() ?? 1000,
    pointCount: (json['pointCount'] as num?)?.toInt() ?? 0,
    mine: json['mine'] is Map
        ? WrittenMine.fromJson(Map<String, dynamic>.from(json['mine'] as Map))
        : null,
    modelAnswer: json['modelAnswer'],
    points: [...(json['points'] as List? ?? const [])],
    explanation: json['explanation'],
  );

  /// The same question after the server answered a write or a check.
  WrittenDetail merge(Map<String, dynamic> json) => WrittenDetail(
    id: id,
    type: type,
    stem: stem,
    maxLength: maxLength,
    pointCount: pointCount,
    mine: json['mine'] is Map
        ? WrittenMine.fromJson(Map<String, dynamic>.from(json['mine'] as Map))
        : mine,
    modelAnswer: json.containsKey('modelAnswer')
        ? json['modelAnswer']
        : modelAnswer,
    points: json.containsKey('points')
        ? [...(json['points'] as List? ?? const [])]
        : points,
    explanation: json.containsKey('explanation')
        ? json['explanation']
        : explanation,
  );
}

class WrittenApi {
  WrittenApi(this._api, {this.isDemo = false});

  final ApiClient Function() _api;

  /// Demo mode has no written practice; the chapter tab says so.
  final bool isDemo;

  Future<List<WrittenItem>> list(String topicId) async {
    if (isDemo) return const [];
    final rows = await _api().getList('/written', query: {'topicId': topicId});
    return [
      for (final r in rows.whereType<Map>())
        WrittenItem.fromJson(Map<String, dynamic>.from(r)),
    ];
  }

  Future<WrittenDetail> get(String id) async {
    final res = await _api().get('/written/$id');
    return WrittenDetail.fromJson(
      Map<String, dynamic>.from(res['data'] as Map),
    );
  }

  /// Saves the answer; the reply carries the model answer and points.
  Future<Map<String, dynamic>> answer(String id, String text) async {
    final res = await _api().post('/written/$id/answer', data: {'text': text});
    return Map<String, dynamic>.from(res['data'] as Map);
  }

  Future<Map<String, dynamic>> check(String id, List<int> pointsHit) async {
    final res = await _api().post(
      '/written/$id/check',
      data: {'pointsHit': pointsHit},
    );
    return Map<String, dynamic>.from(res['data'] as Map);
  }
}

final writtenApiProvider = Provider<WrittenApi>(
  (ref) => WrittenApi(
    () => ref.read(apiClientProvider),
    isDemo: ref.watch(sessionProvider).isDemo,
  ),
);
