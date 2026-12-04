import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

class PlanSubject {
  const PlanSubject({
    required this.subjectId,
    required this.name,
    required this.confidence,
    this.examDate,
  });

  factory PlanSubject.fromJson(Map<String, dynamic> json) => PlanSubject(
    subjectId: json['subjectId']?.toString() ?? '',
    name: json['name'],
    confidence: (json['confidence'] as num?)?.toInt() ?? 3,
    examDate: json['examDate']?.toString(),
  );

  final String subjectId;

  /// Localized name object from the API.
  final dynamic name;
  final int confidence;

  /// `YYYY-MM-DD` or null.
  final String? examDate;
}

class PlanBreak {
  const PlanBreak({
    required this.kind,
    required this.fromDate,
    required this.toDate,
  });

  factory PlanBreak.fromJson(Map<String, dynamic> json) => PlanBreak(
    kind: json['kind']?.toString() ?? 'VACATION',
    fromDate: json['fromDate']?.toString() ?? '',
    toDate: json['toDate']?.toString() ?? '',
  );

  /// PRACTICAL | MODEL_EXAM | STUDY_LEAVE | VACATION
  final String kind;
  final String fromDate;
  final String toDate;

  Map<String, dynamic> toJson() => {
    'kind': kind,
    'fromDate': fromDate,
    'toDate': toDate,
  };
}

/// Where quiz accuracy disagrees with the learner's own rating. The learner decides.
class ConfidenceSuggestion {
  const ConfidenceSuggestion({
    required this.subjectId,
    required this.current,
    required this.suggested,
    required this.accuracy,
  });

  factory ConfidenceSuggestion.fromJson(Map<String, dynamic> json) =>
      ConfidenceSuggestion(
        subjectId: json['subjectId']?.toString() ?? '',
        current: (json['current'] as num?)?.toInt() ?? 3,
        suggested: (json['suggested'] as num?)?.toInt() ?? 3,
        accuracy: (json['accuracy'] as num?)?.toInt() ?? 0,
      );

  final String subjectId;
  final int current;
  final int suggested;
  final int accuracy;
}

class StudyPlan {
  const StudyPlan({
    required this.examId,
    required this.weekdayHours,
    required this.holidayHours,
    required this.saturdayHoliday,
    required this.endsOn,
    required this.subjects,
    required this.breaks,
    required this.total,
    required this.done,
    required this.percent,
    required this.daysLeft,
    this.nextExamDate,
    this.suggestions = const [],
    this.restDay,
    this.paused = false,
    this.missedMoved = 0,
  });

  factory StudyPlan.fromJson(Map<String, dynamic> json) {
    final progress = Map<String, dynamic>.from(
      json['progress'] as Map? ?? const {},
    );
    return StudyPlan(
      examId: json['examId']?.toString() ?? '',
      weekdayHours: (json['weekdayHours'] as num?)?.toDouble() ?? 2,
      holidayHours: (json['holidayHours'] as num?)?.toDouble() ?? 4,
      saturdayHoliday: json['saturdayHoliday'] == true,
      endsOn: json['endsOn']?.toString() ?? '',
      subjects: [
        for (final raw in (json['subjects'] as List?) ?? const [])
          PlanSubject.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
      breaks: [
        for (final raw in (json['breaks'] as List?) ?? const [])
          PlanBreak.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
      total: (progress['total'] as num?)?.toInt() ?? 0,
      done: (progress['done'] as num?)?.toInt() ?? 0,
      percent: (progress['percent'] as num?)?.toInt() ?? 0,
      daysLeft: (json['daysLeft'] as num?)?.toInt() ?? 0,
      nextExamDate: json['nextExamDate']?.toString(),
      restDay: (json['restDay'] as num?)?.toInt(),
      paused: json['status'] == 'PAUSED',
      missedMoved:
          ((json['autoReplan'] as Map?)?['missed'] as num?)?.toInt() ?? 0,
      suggestions: [
        for (final raw in (json['suggestions'] as List?) ?? const [])
          ConfidenceSuggestion.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
    );
  }

  final String examId;
  final double weekdayHours;
  final double holidayHours;
  final bool saturdayHoliday;
  final String endsOn;
  final List<PlanSubject> subjects;
  final List<PlanBreak> breaks;
  final int total;
  final int done;
  final int percent;
  final int daysLeft;
  final String? nextExamDate;
  final List<ConfidenceSuggestion> suggestions;

  /// 0 = Sunday, as the API counts. Null = no rest day.
  final int? restDay;
  final bool paused;

  /// Missed tasks the nightly job planned again recently.
  final int missedMoved;
}

/// What a create or update call hands back besides the plan.
class PlanWarnings {
  const PlanWarnings({this.subjectsWithoutTopics = 0, this.uncoveredTopics = 0});

  factory PlanWarnings.fromJson(Map<String, dynamic> json) => PlanWarnings(
    subjectsWithoutTopics: (json['subjectsWithoutTopics'] as num?)?.toInt() ?? 0,
    uncoveredTopics: (json['uncoveredTopics'] as num?)?.toInt() ?? 0,
  );

  final int subjectsWithoutTopics;
  final int uncoveredTopics;

  bool get any => subjectsWithoutTopics > 0 || uncoveredTopics > 0;
}

class ChapterRow {
  const ChapterRow({
    required this.topicId,
    required this.name,
    required this.done,
    this.itemId,
    this.plannedOn,
  });

  factory ChapterRow.fromJson(Map<String, dynamic> json) => ChapterRow(
    topicId: json['topicId']?.toString() ?? '',
    name: json['name'],
    done: json['done'] == true,
    itemId: json['itemId']?.toString(),
    plannedOn: json['plannedOn']?.toString(),
  );

  final String topicId;
  final dynamic name;
  final bool done;

  /// The planner item that ticks this chapter, when it has one.
  final String? itemId;
  final String? plannedOn;
}

class ChapterGroup {
  const ChapterGroup({required this.subjectId, required this.name, required this.chapters});

  factory ChapterGroup.fromJson(Map<String, dynamic> json) => ChapterGroup(
    subjectId: json['subjectId']?.toString() ?? '',
    name: json['name'],
    chapters: [
      for (final raw in (json['topics'] as List?) ?? const [])
        ChapterRow.fromJson(Map<String, dynamic>.from(raw as Map)),
    ],
  );

  final String subjectId;
  final dynamic name;
  final List<ChapterRow> chapters;
}

class WeekTask {
  const WeekTask({
    required this.title,
    required this.done,
    this.titleMl,
    this.durationMin,
    this.route,
  });

  factory WeekTask.fromJson(Map<String, dynamic> json) => WeekTask(
    title: json['title']?.toString() ?? '',
    titleMl: json['titleMl']?.toString(),
    done: json['done'] == true,
    durationMin: (json['durationMin'] as num?)?.toInt(),
    route: json['route']?.toString(),
  );

  final String title;
  final String? titleMl;
  final bool done;
  final int? durationMin;
  final String? route;
}

class WeekDay {
  const WeekDay(this.date, this.tasks);

  factory WeekDay.fromJson(Map<String, dynamic> json) => WeekDay(
    json['date']?.toString() ?? '',
    [
      for (final raw in (json['items'] as List?) ?? const [])
        WeekTask.fromJson(Map<String, dynamic>.from(raw as Map)),
    ],
  );

  final String date;
  final List<WeekTask> tasks;
}

/// A subject the learner can put in a plan (from GET /exams/:slug).
class TrackSubject {
  const TrackSubject({
    required this.id,
    required this.name,
    required this.topicCount,
  });

  final String id;
  final dynamic name;
  final int topicCount;
}

/// A class or exam the learner can plan for (from GET /exams).
class TrackOption {
  const TrackOption({required this.id, required this.slug, required this.name});

  final String id;
  final String slug;
  final dynamic name;
}

class StudyPlanApi {
  StudyPlanApi(this._api);
  final ApiClient _api;

  /// Null when the learner has no plan yet.
  Future<StudyPlan?> get() async {
    final res = await _api.get('/me/study-plan');
    final data = res['data'];
    return data is Map
        ? StudyPlan.fromJson(Map<String, dynamic>.from(data))
        : null;
  }

  Future<(StudyPlan?, PlanWarnings)> create(Map<String, dynamic> body) async {
    return _result(await _api.post('/me/study-plan', data: body));
  }

  Future<(StudyPlan?, PlanWarnings)> update(Map<String, dynamic> body) async {
    return _result(await _api.patch('/me/study-plan', data: body));
  }

  Future<(StudyPlan?, PlanWarnings)> replan() async {
    return _result(await _api.post('/me/study-plan/replan'));
  }

  Future<List<ChapterGroup>> chapters() async {
    final res = await _api.get('/me/study-plan/chapters');
    return [
      for (final raw in (res['data'] as List?) ?? const [])
        ChapterGroup.fromJson(Map<String, dynamic>.from(raw as Map)),
    ];
  }

  /// Today and the next six days.
  Future<List<WeekDay>> week() async {
    final res = await _api.get('/me/study-plan/week');
    return [
      for (final raw in (res['data'] as List?) ?? const [])
        WeekDay.fromJson(Map<String, dynamic>.from(raw as Map)),
    ];
  }

  /// Ticks one planner item (the same call the planner list uses).
  Future<void> markItemDone(String itemId) async {
    await _api.patch('/planner/$itemId/done');
  }

  /// The unfinished plan and exam dates as an .ics file: (file name, contents).
  Future<(String, String)> calendar() async {
    final res = await _api.get('/me/study-plan/calendar');
    final data = Map<String, dynamic>.from(res['data'] as Map? ?? const {});
    return (
      data['filename']?.toString() ?? 'sargow-study-plan.ics',
      data['ics']?.toString() ?? '',
    );
  }

  /// The checklist staff have saved, or null when the built-in one applies.
  Future<List<Map<String, dynamic>>?> examChecklist() async {
    final res = await _api.get('/me/exam-checklist');
    final sections = (res['data'] as Map?)?['sections'];
    if (sections is! List) return null;
    return [for (final s in sections) Map<String, dynamic>.from(s as Map)];
  }

  Future<void> remove() async {
    await _api.delete('/me/study-plan');
  }

  Future<List<TrackOption>> tracks() async {
    final res = await _api.get('/exams', query: {'limit': 100});
    final data = res['data'] as Map?;
    return [
      for (final raw in (data?['items'] as List?) ?? const [])
        if (raw is Map && raw['id'] != null && raw['slug'] != null)
          TrackOption(
            id: raw['id'].toString(),
            slug: raw['slug'].toString(),
            name: raw['name'],
          ),
    ];
  }

  Future<List<TrackSubject>> subjectsOf(String slug) async {
    final res = await _api.get('/exams/$slug');
    final data = res['data'] as Map?;
    return [
      for (final raw in (data?['subjects'] as List?) ?? const [])
        if (raw is Map && raw['id'] != null)
          TrackSubject(
            id: raw['id'].toString(),
            name: raw['name'],
            topicCount: ((raw['topics'] as List?) ?? const []).length,
          ),
    ];
  }

  (StudyPlan?, PlanWarnings) _result(Map<String, dynamic> res) {
    final data = Map<String, dynamic>.from(res['data'] as Map? ?? const {});
    final plan = data['plan'];
    return (
      plan is Map ? StudyPlan.fromJson(Map<String, dynamic>.from(plan)) : null,
      PlanWarnings.fromJson(
        Map<String, dynamic>.from(data['warnings'] as Map? ?? const {}),
      ),
    );
  }
}

final studyPlanApiProvider = Provider<StudyPlanApi>((ref) {
  return StudyPlanApi(ref.watch(apiClientProvider));
});

/// The learner's plan. Not loaded in demo mode (there is no account to hold it).
/// Errors surface to the screen with a retry, never mock data.
final studyChaptersProvider = FutureProvider.autoDispose<List<ChapterGroup>>((ref) {
  return ref.watch(studyPlanApiProvider).chapters();
});

final studyPlanProvider = FutureProvider.autoDispose<StudyPlan?>((ref) {
  if (ref.watch(sessionProvider).isDemo) return null;
  return ref.watch(studyPlanApiProvider).get();
});
