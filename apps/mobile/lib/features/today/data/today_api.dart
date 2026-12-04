import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// One row of the learner's Today list (GET /me/today).
class TodayTask {
  const TodayTask({
    required this.id,
    required this.kind,
    required this.title,
    required this.status,
    required this.route,
    this.dueAt,
    this.orgId,
    this.titleMl,
  });

  factory TodayTask.fromJson(Map<String, dynamic> json) => TodayTask(
    id: json['id']?.toString() ?? '',
    kind: json['kind']?.toString() ?? 'SUGGESTED',
    title: json['title']?.toString() ?? '',
    status: json['status']?.toString() ?? 'TODO',
    route: json['route']?.toString() ?? '',
    dueAt: json['dueAt']?.toString(),
    orgId: json['orgId']?.toString(),
    titleMl: json['titleMl']?.toString(),
  );

  /// TEST | HOMEWORK | PLANNER | SUGGESTED
  final String kind;

  /// TODO | IN_PROGRESS | DONE | OVERDUE
  final String status;
  final String id;
  final String title;
  final String route;
  final String? dueAt;
  final String? orgId;
  final String? titleMl;

  bool get isSuggested => kind == 'SUGGESTED';
}

class DailyLog {
  const DailyLog({
    this.activeMinutes = 0,
    this.tasksDue = 0,
    this.tasksDone = 0,
  });

  factory DailyLog.fromJson(Map<String, dynamic> json) => DailyLog(
    activeMinutes: (json['activeMinutes'] as num?)?.toInt() ?? 0,
    tasksDue: (json['tasksDue'] as num?)?.toInt() ?? 0,
    tasksDone: (json['tasksDone'] as num?)?.toInt() ?? 0,
  );

  final int activeMinutes;
  final int tasksDue;
  final int tasksDone;
}

class TodayData {
  const TodayData({
    required this.date,
    required this.tasks,
    required this.log,
    required this.streak,
  });

  factory TodayData.fromJson(Map<String, dynamic> json) => TodayData(
    date: json['date']?.toString() ?? '',
    tasks: [
      for (final raw in (json['tasks'] as List?) ?? const [])
        TodayTask.fromJson(Map<String, dynamic>.from(raw as Map)),
    ],
    log: DailyLog.fromJson(
      Map<String, dynamic>.from(json['log'] as Map? ?? const {}),
    ),
    streak: (json['streak'] as num?)?.toInt() ?? 0,
  );

  final String date;
  final List<TodayTask> tasks;
  final DailyLog log;
  final int streak;
}

class TodayApi {
  TodayApi(this._api);
  final ApiClient _api;

  Future<TodayData> today() async {
    final res = await _api.get('/me/today');
    return TodayData.fromJson(
      Map<String, dynamic>.from(res['data'] as Map? ?? const {}),
    );
  }

  /// One heartbeat: the server accepts 1..60 seconds, 4 requests a minute.
  Future<void> postStudyTime(int seconds, {String? topicId}) async {
    await _api.post(
      '/me/study-time',
      data: {'seconds': seconds, 'topicId': ?topicId},
    );
  }
}

final todayApiProvider = Provider<TodayApi>((ref) {
  return TodayApi(ref.watch(apiClientProvider));
});
