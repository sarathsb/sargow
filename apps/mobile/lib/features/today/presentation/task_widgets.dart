import 'package:flutter/material.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/today_api.dart';

/// Done and due counts taken from one task list, so the fraction shown to a
/// learner or a parent can never read "2/1". Suggested rows are not tasks.
class TaskProgress {
  const TaskProgress({required this.done, required this.due});
  final int done;
  final int due;
}

TaskProgress taskProgress(List<TodayTask> tasks) {
  final real = tasks.where((t) => !t.isSuggested);
  return TaskProgress(
    due: real.length,
    done: real.where((t) => t.status == 'DONE').length,
  );
}

/// Shows the task title; a SUGGESTED English title `10 questions: <topic>` is
/// re-rendered from the Malayalam template when the topic can be parsed.
String taskTitle(TodayTask task, AppStrings s) {
  if (s.ml && (task.titleMl?.isNotEmpty ?? false)) return task.titleMl!;
  if (!s.ml || !task.isSuggested) return task.title;
  final i = task.title.indexOf(': ');
  if (i < 0) return task.title;
  final topic = task.title.substring(i + 2).trim();
  return topic.isEmpty ? task.title : s.suggestedQuestions(topic);
}

class TaskStatusChip extends StatelessWidget {
  const TaskStatusChip({super.key, required this.status, required this.s});
  final String status;
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    final (label, bg, fg) = switch (status) {
      'DONE' => (s.taskDone, const Color(0xFFDDF3E8), VmColors.success),
      'IN_PROGRESS' => (
        s.taskInProgress,
        VmColors.tealTint,
        VmColors.tealText,
      ),
      'OVERDUE' => (s.taskOverdue, VmColors.alertTint, const Color(0xFFB42318)),
      'STUCK' => (s.taskStuck, const Color(0xFFFFF1D6), const Color(0xFF8A5A00)),
      _ => (s.taskTodo, VmColors.sand, VmColors.inkSoft),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }
}
