import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../application/today_provider.dart';
import '../data/today_api.dart';

final _knownRoutes = [
  RegExp(r'^/quiz/[^/]+$'),
  RegExp(r'^/chapter/[^/]+/[^/]+$'),
  RegExp(r'^/institute(/(exams|fees|attendance|inbox|timetable|parent))?$'),
  RegExp(r'^/planner$'),
];

/// Server routes that exist in the app router are kept; anything else falls
/// back to the Learn tab (with a debug warning) instead of a dead end.
String resolveTaskRoute(String route) {
  if (_knownRoutes.any((r) => r.hasMatch(route))) return route;
  debugPrint('Today: unknown task route "$route", opening /learn');
  return '/learn';
}

/// Shows the task title; a SUGGESTED English title `10 questions: <topic>` is
/// re-rendered from the Malayalam template when the topic can be parsed.
String taskTitle(TodayTask task, AppStrings s) {
  if (!s.ml || !task.isSuggested) return task.title;
  final i = task.title.indexOf(': ');
  if (i < 0) return task.title;
  final topic = task.title.substring(i + 2).trim();
  return topic.isEmpty ? task.title : s.suggestedQuestions(topic);
}

class TodayCard extends ConsumerStatefulWidget {
  const TodayCard({super.key, this.onOpenRoute});

  /// Test seam; by default the route is pushed with go_router.
  final void Function(String route)? onOpenRoute;

  @override
  ConsumerState<TodayCard> createState() => _TodayCardState();
}

class _TodayCardState extends ConsumerState<TodayCard>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) ref.invalidate(todayProvider);
  }

  Future<void> _open(TodayTask task) async {
    final route = resolveTaskRoute(task.route);
    final orgId = task.orgId;
    if (orgId != null && orgId.isNotEmpty && route.startsWith('/institute')) {
      await ref.read(activeOrganizationIdProvider.notifier).setOrganizationId(orgId);
      if (!mounted) return;
    }
    final custom = widget.onOpenRoute;
    if (custom != null) {
      custom(route);
      return;
    }
    await context.push(route);
    if (mounted) ref.invalidate(todayProvider);
  }

  @override
  Widget build(BuildContext context) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final today = ref.watch(todayProvider);
    return Container(
      decoration: BoxDecoration(
        color: VmColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: VmColors.sand),
      ),
      padding: const EdgeInsets.all(14),
      child: today.when(
        loading: () => _Loading(),
        error: (_, _) => _ErrorRow(s: s, onRetry: _retry),
        data: (data) => _Body(data: data, s: s, onOpen: _open),
      ),
    );
  }

  void _retry() => ref.invalidate(todayProvider);
}

class _Loading extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return SizedBox(
      key: const Key('today-loading'),
      height: 96,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final w in const [90.0, 220.0, 180.0])
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Container(
                width: w,
                height: 14,
                decoration: BoxDecoration(
                  color: VmColors.sand,
                  borderRadius: BorderRadius.circular(6),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ErrorRow extends StatelessWidget {
  const _ErrorRow({required this.s, required this.onRetry});
  final AppStrings s;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Row(
      key: const Key('today-error'),
      children: [
        const Icon(Icons.wifi_off_outlined, color: VmColors.muted, size: 20),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            s.todayLoadError,
            style: const TextStyle(fontSize: 13, color: VmColors.muted),
          ),
        ),
        TextButton(
          key: const Key('today-retry'),
          onPressed: onRetry,
          child: Text(s.todayRetry),
        ),
      ],
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({required this.data, required this.s, required this.onOpen});
  final TodayData data;
  final AppStrings s;
  final void Function(TodayTask) onOpen;

  @override
  Widget build(BuildContext context) {
    final real = data.tasks.where((t) => !t.isSuggested).toList();
    final shown = real.isNotEmpty
        ? real
        : data.tasks.where((t) => t.isSuggested).toList();
    final progress = real.isNotEmpty
        ? s.todayProgress(
            data.log.tasksDone,
            data.log.tasksDue,
            data.log.activeMinutes,
          )
        : s.todayNothingDue;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text(
              s.todayTitle,
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w800,
                color: VmColors.navy,
              ),
            ),
            const Spacer(),
            Row(
              key: const Key('today-streak'),
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.local_fire_department,
                  size: 20,
                  color: Color(0xFFE8590C),
                ),
                const SizedBox(width: 2),
                Text(
                  '${data.streak}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    color: VmColors.navy,
                  ),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(
          progress,
          style: const TextStyle(fontSize: 13, color: VmColors.muted),
        ),
        const SizedBox(height: 8),
        for (final task in shown)
          _TaskRow(task: task, s: s, onTap: () => onOpen(task)),
      ],
    );
  }
}

class _TaskRow extends StatelessWidget {
  const _TaskRow({required this.task, required this.s, required this.onTap});
  final TodayTask task;
  final AppStrings s;
  final VoidCallback onTap;

  static IconData _icon(String kind) => switch (kind) {
    'TEST' => Icons.quiz_outlined,
    'HOMEWORK' => Icons.assignment_outlined,
    'PLANNER' => Icons.event_note_outlined,
    _ => Icons.lightbulb_outline,
  };

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          children: [
            Icon(_icon(task.kind), size: 20, color: VmColors.royal),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                taskTitle(task, s),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: VmColors.navy,
                ),
              ),
            ),
            const SizedBox(width: 8),
            TaskStatusChip(status: task.status, s: s),
          ],
        ),
      ),
    );
  }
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
      _ => (s.taskTodo, VmColors.sand, VmColors.inkSoft),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: fg),
      ),
    );
  }
}
