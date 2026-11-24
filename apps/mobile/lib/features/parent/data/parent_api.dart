import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../today/data/today_api.dart';

/// A homework item the child still owes (GET /family/children/:id/today).
class PendingHomework {
  const PendingHomework({
    required this.id,
    required this.title,
    this.dueAt,
    this.orgId,
  });

  factory PendingHomework.fromJson(Map<String, dynamic> json) =>
      PendingHomework(
        id: json['id']?.toString() ?? '',
        title: json['title']?.toString() ?? '',
        dueAt: json['dueAt']?.toString(),
        orgId: json['orgId']?.toString(),
      );

  final String id;
  final String title;
  final String? dueAt;
  final String? orgId;
}

class WeakTopic {
  const WeakTopic({required this.id, required this.name});

  factory WeakTopic.fromJson(Map<String, dynamic> json) => WeakTopic(
    id: json['id']?.toString() ?? '',
    name: json['name']?.toString() ?? '',
  );

  final String id;
  final String name;
}

/// What a parent sees for one linked child today.
class ChildToday {
  const ChildToday({
    required this.studentUserId,
    required this.date,
    required this.streak,
    required this.log,
    required this.tasks,
    required this.pendingHomework,
    required this.weakTopics,
    this.displayName,
  });

  factory ChildToday.fromJson(Map<String, dynamic> json) {
    final child = Map<String, dynamic>.from(json['child'] as Map? ?? const {});
    return ChildToday(
      studentUserId: child['studentUserId']?.toString() ?? '',
      displayName: child['displayName']?.toString(),
      date: json['date']?.toString() ?? '',
      streak: (json['streak'] as num?)?.toInt() ?? 0,
      log: DailyLog.fromJson(
        Map<String, dynamic>.from(json['log'] as Map? ?? const {}),
      ),
      tasks: [
        for (final raw in (json['tasks'] as List?) ?? const [])
          TodayTask.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
      pendingHomework: [
        for (final raw in (json['pendingHomework'] as List?) ?? const [])
          PendingHomework.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
      weakTopics: [
        for (final raw in (json['weakTopics'] as List?) ?? const [])
          WeakTopic.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
    );
  }

  final String studentUserId;
  final String? displayName;
  final String date;
  final int streak;
  final DailyLog log;
  final List<TodayTask> tasks;
  final List<PendingHomework> pendingHomework;
  final List<WeakTopic> weakTopics;
}

/// One day of the 7-day strip.
class DayLog {
  const DayLog({required this.date, this.activeMinutes = 0});

  factory DayLog.fromJson(Map<String, dynamic> json) => DayLog(
    date: json['date']?.toString() ?? '',
    activeMinutes: (json['activeMinutes'] as num?)?.toInt() ?? 0,
  );

  /// yyyy-MM-dd (IST day, as sent by the server).
  final String date;
  final int activeMinutes;
}

class ParentApi {
  ParentApi(this._api);
  final ApiClient _api;

  Future<ChildToday> childToday(String studentUserId) async {
    final res = await _api.get('/family/children/$studentUserId/today');
    return ChildToday.fromJson(
      Map<String, dynamic>.from(res['data'] as Map? ?? const {}),
    );
  }

  /// Seven days, oldest first.
  Future<List<DayLog>> childWeek(String studentUserId) async {
    final res = await _api.get('/family/children/$studentUserId/week');
    return [
      for (final raw in (res['data'] as List?) ?? const [])
        DayLog.fromJson(Map<String, dynamic>.from(raw as Map)),
    ];
  }
}

final parentApiProvider = Provider<ParentApi>((ref) {
  return ParentApi(ref.watch(apiClientProvider));
});
