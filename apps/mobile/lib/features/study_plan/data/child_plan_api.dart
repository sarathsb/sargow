import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

class ChildPlanTask {
  const ChildPlanTask({
    required this.title,
    required this.done,
    this.durationMin,
    this.titleMl,
  });

  factory ChildPlanTask.fromJson(Map<String, dynamic> json) => ChildPlanTask(
    title: json['title']?.toString() ?? '',
    titleMl: json['titleMl']?.toString(),
    done: json['done'] == true,
    durationMin: (json['durationMin'] as num?)?.toInt(),
  );

  final String title;
  final String? titleMl;
  final bool done;
  final int? durationMin;
}

/// What a linked parent sees of a child's study plan (GET /family/children/:id/study-plan).
class ChildPlan {
  const ChildPlan({
    required this.percent,
    required this.done,
    required this.total,
    required this.daysLeft,
    required this.today,
    this.nextExamDate,
    this.paused = false,
  });

  factory ChildPlan.fromJson(Map<String, dynamic> json) {
    final progress = Map<String, dynamic>.from(
      json['progress'] as Map? ?? const {},
    );
    return ChildPlan(
      paused: json['status'] == 'PAUSED',
      percent: (progress['percent'] as num?)?.toInt() ?? 0,
      done: (progress['done'] as num?)?.toInt() ?? 0,
      total: (progress['total'] as num?)?.toInt() ?? 0,
      daysLeft: (json['daysLeft'] as num?)?.toInt() ?? 0,
      nextExamDate: json['nextExamDate']?.toString(),
      today: [
        for (final raw in (json['today'] as List?) ?? const [])
          ChildPlanTask.fromJson(Map<String, dynamic>.from(raw as Map)),
      ],
    );
  }

  final bool paused;
  final int percent;
  final int done;
  final int total;
  final int daysLeft;
  final String? nextExamDate;
  final List<ChildPlanTask> today;
}

/// Null when the child has no plan. Errors are left to the card, which hides itself.
final childPlanProvider = FutureProvider.autoDispose.family<ChildPlan?, String>((
  ref,
  studentUserId,
) async {
  final res = await ref
      .watch(apiClientProvider)
      .get('/family/children/$studentUserId/study-plan');
  final data = res['data'];
  return data is Map ? ChildPlan.fromJson(Map<String, dynamic>.from(data)) : null;
});
