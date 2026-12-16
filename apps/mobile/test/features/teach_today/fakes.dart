import 'dart:async';

import 'package:dio/dio.dart';
import 'package:sargow/features/family/data/family_api.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';

const orgA = '11111111-1111-4111-8111-111111111111';
const orgB = '22222222-2222-4222-8222-222222222222';
const batchA1 = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const batchA2 = 'aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const batchB1 = 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const taskT1 = 'ccccccc1-cccc-4ccc-8ccc-ccccccccccc1';
const taskT2 = 'ccccccc2-cccc-4ccc-8ccc-ccccccccccc2';
const topicX = 'ddddddd1-dddd-4ddd-8ddd-ddddddddddd1';
const topicY = 'ddddddd2-dddd-4ddd-8ddd-ddddddddddd2';

DioException apiError(int status, {String? code, String? message}) {
  final req = RequestOptions(path: '/x');
  return DioException(
    requestOptions: req,
    response: Response(
      requestOptions: req,
      statusCode: status,
      data: {
        'success': false,
        'error': {'code': code ?? 'ERR', 'message': message ?? 'm'},
      },
    ),
    type: DioExceptionType.badResponse,
  );
}

MyRoles teacherRoles() => const MyRoles(
  student: false,
  teacherIn: [
    TeacherIn(
      orgId: orgA,
      orgName: 'Alpha Centre',
      batches: [
        TeacherBatch(id: batchA1, name: 'Class 8 A'),
        TeacherBatch(id: batchA2, name: 'Class 9 B'),
      ],
    ),
    TeacherIn(
      orgId: orgB,
      orgName: 'Beta Centre',
      batches: [TeacherBatch(id: batchB1, name: 'Beta Batch')],
    ),
  ],
);

TeacherTask task(
  String id,
  String title, {
  int finished = 0,
  int notStarted = 0,
  int stuck = 0,
}) => TeacherTask(
  id: id,
  kind: 'QUIZ',
  title: title,
  dueAt: '2026-11-22T15:30:00.000Z',
  finished: finished,
  notStarted: notStarted,
  stuck: stuck,
);

RosterStudent student(
  String id,
  String name,
  Map<String, String> byTask, {
  Map<String, int> scores = const {},
}) => RosterStudent(
  studentProfileId: id,
  name: name,
  tasks: [
    for (final e in byTask.entries)
      RosterTask(taskId: e.key, status: e.value, scorePct: scores[e.key]),
  ],
);

/// In-memory [TeachTodayApi]; records every call and the org it was sent for.
class FakeTeachApi implements TeachTodayApi {
  final today = <String, TeacherToday>{};
  final rosters = <String, BatchRoster>{}; // by batch id
  final syllabi = <String, Syllabus>{}; // by batch id
  Object? nudgeError;
  Object? assignError;
  Duration delay = Duration.zero;

  /// Holds a centre's teacher-today response until the future completes.
  final todayGates = <String, Future<void>>{};

  /// Reads the active organisation when a call is made.
  String? Function()? activeOrg;

  final todayCalls = <String>[];
  final activeAtTodayCall = <String?>[];
  final rosterCalls = <(String, String)>[];
  final nudges = <(String, String, List<String>?)>[];
  final assigns = <Map<String, Object?>>[];

  @override
  Future<TeacherToday> fetchToday(String orgId) async {
    todayCalls.add(orgId);
    activeAtTodayCall.add(activeOrg?.call());
    final gate = todayGates[orgId];
    if (gate != null) await gate;
    return today[orgId] ?? const TeacherToday(batches: []);
  }

  @override
  Future<BatchRoster> roster(String orgId, String batchId) async {
    rosterCalls.add((orgId, batchId));
    return rosters[batchId] ?? const BatchRoster(students: []);
  }

  @override
  Future<NudgeResult> nudge(
    String orgId,
    String taskId, {
    List<String>? studentProfileIds,
  }) async {
    nudges.add((orgId, taskId, studentProfileIds));
    await Future<void>.delayed(delay);
    if (nudgeError != null) throw nudgeError!;
    return const NudgeResult(sent: 2, skipped: 1);
  }

  @override
  Future<Syllabus> syllabus(String orgId, String batchId) async =>
      syllabi[batchId] ?? const Syllabus(examId: null, subjects: []);

  @override
  Future<QuickQuizResult> assignQuickQuiz({
    required String orgId,
    required String batchId,
    required String topicId,
    required int questionCount,
    required String dueAt,
  }) async {
    assigns.add({
      'orgId': orgId,
      'batchId': batchId,
      'topicId': topicId,
      'questionCount': questionCount,
      'dueAt': dueAt,
    });
    await Future<void>.delayed(delay);
    if (assignError != null) throw assignError!;
    return const QuickQuizResult(
      scheduledAssessmentId: 's1',
      quizId: 'q1',
      questionCount: 10,
    );
  }
}

Syllabus syllabusOf() => const Syllabus(
  examId: 'e1',
  subjects: [
    SyllabusSubject(
      id: 'su1',
      name: 'Maths',
      topics: [
        SyllabusTopic(id: topicX, name: 'Fractions'),
        SyllabusTopic(id: topicY, name: 'Decimals'),
      ],
    ),
  ],
);

/// A [LearnRepository] with a fixed content tree; no network.
class FakeLearn extends LearnRepository {
  FakeLearn() : super(() => throw StateError('no network'), false);
  final trackCalls = <String>[];

  @override
  Future<Map<String, dynamic>?> track(String slug) async {
    trackCalls.add(slug);
    return {
      'name': {'en': 'LKG'},
      'subjects': [
        {
          'id': 'ts1',
          'name': {'en': 'Rhymes'},
          'topics': [
            {
              'id': topicX,
              'name': {'en': 'Animal rhymes'},
            },
          ],
        },
      ],
    };
  }

  // Classes come from the API now: one kindergarten class is published.
  @override
  Future<List<Map<String, dynamic>>> examsForLevel(String level) async =>
      level == 'KG'
      ? const [
          {
            'slug': 'ker-scert-lkg',
            'name': {'en': 'LKG'},
          },
        ]
      : const [];

  @override
  Future<List<Map<String, dynamic>>> levels() async => const [
    {'level': 'KG', 'count': 1},
  ];
}

/// A content tree whose track has no subjects.
class EmptyTrackLearn extends FakeLearn {
  @override
  Future<Map<String, dynamic>?> track(String slug) async => null;
}
