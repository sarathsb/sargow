import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// One task assigned to a batch today, with the server's headcounts.
class TeacherTask {
  const TeacherTask({
    required this.id,
    required this.kind,
    required this.title,
    required this.finished,
    required this.notStarted,
    required this.stuck,
    this.dueAt,
  });

  factory TeacherTask.fromJson(Map<String, dynamic> json) => TeacherTask(
    id: json['id']?.toString() ?? '',
    kind: json['kind']?.toString() ?? '',
    title: json['title']?.toString() ?? '',
    dueAt: json['dueAt']?.toString(),
    finished: (json['finished'] as num?)?.toInt() ?? 0,
    notStarted: (json['notStarted'] as num?)?.toInt() ?? 0,
    stuck: (json['stuck'] as num?)?.toInt() ?? 0,
  );

  final String id;
  final String kind;
  final String title;
  final String? dueAt;
  final int finished;
  final int notStarted;
  final int stuck;
}

class TeacherBatchToday {
  const TeacherBatchToday({
    required this.id,
    required this.name,
    required this.tasks,
  });

  factory TeacherBatchToday.fromJson(Map<String, dynamic> json) =>
      TeacherBatchToday(
        id: json['id']?.toString() ?? '',
        name: json['name']?.toString() ?? '',
        tasks: [
          for (final t in (json['tasks'] as List? ?? const []))
            TeacherTask.fromJson(Map<String, dynamic>.from(t as Map)),
        ],
      );

  final String id;
  final String name;
  final List<TeacherTask> tasks;
}

class TeacherToday {
  const TeacherToday({required this.batches});

  factory TeacherToday.fromJson(Map<String, dynamic> json) => TeacherToday(
    batches: [
      for (final b in (json['batches'] as List? ?? const []))
        TeacherBatchToday.fromJson(Map<String, dynamic>.from(b as Map)),
    ],
  );

  final List<TeacherBatchToday> batches;

  List<TeacherTask> tasksOf(String batchId) {
    for (final b in batches) {
      if (b.id == batchId) return b.tasks;
    }
    return const [];
  }
}

/// A student's standing on one task: DONE, NOT_STARTED, IN_PROGRESS, STUCK
/// or OVERDUE.
class RosterTask {
  const RosterTask({required this.taskId, required this.status, this.scorePct});

  factory RosterTask.fromJson(Map<String, dynamic> json) => RosterTask(
    taskId: json['taskId']?.toString() ?? '',
    status: json['status']?.toString() ?? 'NOT_STARTED',
    scorePct: (json['scorePct'] as num?)?.round(),
  );

  final String taskId;
  final String status;
  final int? scorePct;
}

class RosterStudent {
  const RosterStudent({
    required this.studentProfileId,
    required this.name,
    required this.tasks,
  });

  factory RosterStudent.fromJson(Map<String, dynamic> json) => RosterStudent(
    studentProfileId: json['studentProfileId']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
    tasks: [
      for (final t in (json['tasks'] as List? ?? const []))
        RosterTask.fromJson(Map<String, dynamic>.from(t as Map)),
    ],
  );

  final String studentProfileId;
  final String name;
  final List<RosterTask> tasks;

  RosterTask? on(String taskId) {
    for (final t in tasks) {
      if (t.taskId == taskId) return t;
    }
    return null;
  }
}

class BatchRoster {
  const BatchRoster({required this.students});

  factory BatchRoster.fromJson(Map<String, dynamic> json) => BatchRoster(
    students: [
      for (final s in (json['students'] as List? ?? const []))
        RosterStudent.fromJson(Map<String, dynamic>.from(s as Map)),
    ],
  );

  final List<RosterStudent> students;
}

class NudgeResult {
  const NudgeResult({required this.sent, required this.skipped});

  factory NudgeResult.fromJson(Map<String, dynamic> json) => NudgeResult(
    sent: (json['sent'] as num?)?.toInt() ?? 0,
    skipped: (json['skipped'] as num?)?.toInt() ?? 0,
  );

  final int sent;
  final int skipped;
}

/// Names may be plain text or a `{en, ml}` map; keep the raw value and let
/// the screen pick the language.
class SyllabusTopic {
  const SyllabusTopic({required this.id, required this.name});
  final String id;
  final Object? name;
}

class SyllabusSubject {
  const SyllabusSubject({
    required this.id,
    required this.name,
    required this.topics,
  });

  final String id;
  final Object? name;
  final List<SyllabusTopic> topics;
}

class Syllabus {
  const Syllabus({required this.examId, required this.subjects});

  factory Syllabus.fromJson(Map<String, dynamic> json) => Syllabus(
    examId: json['examId']?.toString(),
    subjects: [
      for (final raw in (json['subjects'] as List? ?? const []))
        SyllabusSubject(
          id: (raw as Map)['id']?.toString() ?? '',
          name: raw['name'],
          topics: [
            for (final t in (raw['topics'] as List? ?? const []))
              SyllabusTopic(
                id: (t as Map)['id']?.toString() ?? '',
                name: t['name'],
              ),
          ],
        ),
    ],
  );

  /// Null when the batch has no syllabus: browse the whole content tree.
  final String? examId;
  final List<SyllabusSubject> subjects;

  bool get usable => examId != null && subjects.isNotEmpty;
}

class QuickQuizResult {
  const QuickQuizResult({
    required this.scheduledAssessmentId,
    required this.quizId,
    required this.questionCount,
  });

  factory QuickQuizResult.fromJson(Map<String, dynamic> json) =>
      QuickQuizResult(
        scheduledAssessmentId: json['scheduledAssessmentId']?.toString() ?? '',
        quizId: json['quizId']?.toString() ?? '',
        questionCount: (json['questionCount'] as num?)?.toInt() ?? 0,
      );

  final String scheduledAssessmentId;
  final String quizId;
  final int questionCount;
}

/// Why a teacher call failed, in terms the screen can explain.
enum TeachFailure {
  quietHours,
  notEnoughQuestions,
  badDueTime,
  chapterNotFound,
  noAccess,
  other,
}

TeachFailure teachFailureFrom(Object error) {
  if (error is! DioException) return TeachFailure.other;
  final response = error.response;
  final data = response?.data;
  final err = data is Map && data['error'] is Map
      ? Map<String, dynamic>.from(data['error'] as Map)
      : const <String, dynamic>{};
  if (err['code'] == 'QUIET_HOURS') return TeachFailure.quietHours;
  final message = err['message']?.toString();
  return switch (response?.statusCode) {
    422 when message == kNotEnoughQuestionsMessage =>
      TeachFailure.notEnoughQuestions,
    400 => TeachFailure.badDueTime,
    404 when message == 'Chapter not found' => TeachFailure.chapterNotFound,
    403 || 404 => TeachFailure.noAccess,
    _ => TeachFailure.other,
  };
}

/// The server's exact 422 text when a chapter has too few published questions.
const kNotEnoughQuestionsMessage =
    'Not enough published questions in this chapter';

/// Thin wrapper over the teacher endpoints. Every call carries the org it is
/// for in both the path and the X-Organization-Id header, so a response can
/// never belong to a different centre than the one asked for.
class TeachTodayApi {
  TeachTodayApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _headers(String orgId) => {'X-Organization-Id': orgId};

  Map<String, dynamic> _data(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? const {});

  Future<TeacherToday> fetchToday(String orgId) async => TeacherToday.fromJson(
    _data(
      await _api.get(
        '/organizations/$orgId/teacher-today',
        headers: _headers(orgId),
      ),
    ),
  );

  Future<BatchRoster> roster(String orgId, String batchId) async =>
      BatchRoster.fromJson(
        _data(
          await _api.get(
            '/organizations/$orgId/teacher-today/batches/$batchId',
            headers: _headers(orgId),
          ),
        ),
      );

  Future<NudgeResult> nudge(
    String orgId,
    String taskId, {
    List<String>? studentProfileIds,
  }) async => NudgeResult.fromJson(
    _data(
      await _api.post(
        '/organizations/$orgId/teacher-today/nudges',
        data: {'taskId': taskId, 'studentProfileIds': ?studentProfileIds},
        headers: _headers(orgId),
      ),
    ),
  );

  Future<Syllabus> syllabus(String orgId, String batchId) async =>
      Syllabus.fromJson(
        _data(
          await _api.get(
            '/organizations/$orgId/batches/$batchId/syllabus',
            headers: _headers(orgId),
          ),
        ),
      );

  Future<QuickQuizResult> assignQuickQuiz({
    required String orgId,
    required String batchId,
    required String topicId,
    required int questionCount,
    required String dueAt,
  }) async => QuickQuizResult.fromJson(
    _data(
      await _api.post(
        '/organizations/$orgId/scheduled-assessments/quick',
        data: {
          'batchId': batchId,
          'topicId': topicId,
          'questionCount': questionCount,
          'dueAt': dueAt,
        },
        headers: _headers(orgId),
      ),
    ),
  );
}

final teachTodayApiProvider = Provider<TeachTodayApi>((ref) {
  return TeachTodayApi(ref.watch(apiClientProvider));
});
