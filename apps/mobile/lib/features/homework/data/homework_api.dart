import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

List<int> _ints(Object? raw) => [
  for (final i in (raw as List? ?? const [])) (i as num).toInt(),
];

/// The written question of a homework. The key ([modelAnswer], [points]) is
/// present for teachers, and for a student only once their answer is marked.
class HomeworkQuestion {
  const HomeworkQuestion({
    required this.id,
    required this.type,
    required this.stem,
    required this.maxLength,
    required this.pointCount,
    this.modelAnswer,
    this.points = const [],
    this.explanation,
  });

  final String id;
  final String type;
  final Object? stem;
  final int maxLength;
  final int pointCount;
  final Object? modelAnswer;
  final List<Object?> points;
  final Object? explanation;

  bool get isLong => type == 'LONG_ANSWER';
  bool get revealed => points.isNotEmpty;

  factory HomeworkQuestion.fromJson(Map<String, dynamic> json) =>
      HomeworkQuestion(
        id: json['id']?.toString() ?? '',
        type: json['type']?.toString() ?? 'SHORT_ANSWER',
        stem: json['stem'],
        maxLength: (json['maxLength'] as num?)?.toInt() ?? 1000,
        pointCount: (json['pointCount'] as num?)?.toInt() ?? 0,
        modelAnswer: json['modelAnswer'],
        points: [...(json['points'] as List? ?? const [])],
        explanation: json['explanation'],
      );
}

class HomeworkSubmission {
  const HomeworkSubmission({
    required this.id,
    required this.status,
    this.textAnswer,
    this.marksAwarded,
    this.remarks,
    this.pointsHit = const [],
    this.studentName,
  });

  final String id;
  final String status;
  final String? textAnswer;
  final int? marksAwarded;
  final String? remarks;
  final List<int> pointsHit;
  final String? studentName;

  bool get marked => status == 'GRADED' || status == 'RETURNED';
  bool get submitted => status != 'NOT_STARTED';

  factory HomeworkSubmission.fromJson(Map<String, dynamic> json) {
    final profile = json['studentProfile'];
    final user = profile is Map ? profile['user'] : null;
    String? name;
    if (user is Map) {
      name = (user['displayName'] ?? user['email'])?.toString();
    }
    return HomeworkSubmission(
      id: json['id']?.toString() ?? '',
      status: json['status']?.toString() ?? 'NOT_STARTED',
      textAnswer: json['textAnswer']?.toString(),
      marksAwarded: (json['marksAwarded'] as num?)?.toInt(),
      remarks: json['remarks']?.toString(),
      pointsHit: _ints(json['pointsHit']),
      studentName: name,
    );
  }
}

class Homework {
  const Homework({
    required this.id,
    required this.title,
    required this.maxMarks,
    required this.status,
    this.instructions,
    this.dueAt,
    this.batchName,
    this.question,
    this.questionType,
    this.mine,
    this.submissions = const [],
  });

  final String id;
  final String title;
  final int maxMarks;
  final String status;
  final String? instructions;
  final DateTime? dueAt;
  final String? batchName;
  final HomeworkQuestion? question;

  /// From list rows, which carry only the question's type.
  final String? questionType;
  final HomeworkSubmission? mine;

  /// Every student's submission; teachers only.
  final List<HomeworkSubmission> submissions;

  bool get isWritten => question != null || questionType != null;
  bool get open => status == 'PUBLISHED';

  factory Homework.fromJson(Map<String, dynamic> json) {
    final q = json['question'];
    final rows = (json['submissions'] as List? ?? const [])
        .whereType<Map>()
        .map((e) => HomeworkSubmission.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    final mine = json['mySubmission'];
    final batch = json['batch'];
    final full = q is Map && q.containsKey('maxLength');
    return Homework(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      maxMarks: (json['maxMarks'] as num?)?.toInt() ?? 0,
      status: json['status']?.toString() ?? 'PUBLISHED',
      instructions: json['instructions']?.toString(),
      dueAt: DateTime.tryParse(json['dueAt']?.toString() ?? '')?.toLocal(),
      batchName: batch is Map ? batch['name']?.toString() : null,
      question: full
          ? HomeworkQuestion.fromJson(Map<String, dynamic>.from(q))
          : null,
      questionType: q is Map ? q['type']?.toString() : null,
      // A student's list row carries their own submission as the only one.
      mine: mine is Map
          ? HomeworkSubmission.fromJson(Map<String, dynamic>.from(mine))
          : null,
      submissions: rows,
    );
  }

  /// The student's own submission, from the detail or the list row.
  HomeworkSubmission? get own =>
      mine ?? (submissions.length == 1 ? submissions.first : null);
}

/// Institute homework (`/organizations/:orgId/assignments`). The org id goes
/// in both the path and the header so a switch of institute cannot mix them.
class HomeworkApi {
  HomeworkApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _h(String orgId) => {'X-Organization-Id': orgId};

  Future<List<Homework>> list(String orgId) async {
    final res = await _api.get(
      '/organizations/$orgId/assignments',
      headers: _h(orgId),
    );
    return (res['data'] as List? ?? const [])
        .whereType<Map>()
        .map((e) => Homework.fromJson(Map<String, dynamic>.from(e)))
        .where((h) => h.status != 'DRAFT')
        .toList();
  }

  Future<Homework> get(String orgId, String id) async {
    final res = await _api.get(
      '/organizations/$orgId/assignments/$id',
      headers: _h(orgId),
    );
    return Homework.fromJson(Map<String, dynamic>.from(res['data'] as Map));
  }

  Future<void> submit(String orgId, String id, String text) => _api.post(
    '/organizations/$orgId/assignments/$id/submissions',
    data: {'textAnswer': text},
    headers: _h(orgId),
  );

  Future<HomeworkSubmission> grade(
    String orgId,
    String id,
    String submissionId, {
    List<int>? pointsHit,
    int? marksAwarded,
    String? remarks,
  }) async {
    final res = await _api.patch(
      '/organizations/$orgId/assignments/$id/submissions/$submissionId/grade',
      data: {
        'pointsHit': ?pointsHit,
        'marksAwarded': ?marksAwarded,
        if (remarks != null && remarks.trim().isNotEmpty)
          'remarks': remarks.trim(),
      },
      headers: _h(orgId),
    );
    return HomeworkSubmission.fromJson(
      Map<String, dynamic>.from(res['data'] as Map),
    );
  }
}

final homeworkApiProvider = Provider<HomeworkApi>(
  (ref) => HomeworkApi(ref.watch(apiClientProvider)),
);
