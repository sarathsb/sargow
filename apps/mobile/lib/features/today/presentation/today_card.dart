import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../application/today_provider.dart';
import '../data/today_api.dart';
import 'task_widgets.dart';

final _knownRoutes = [
  RegExp(r'^/quiz/[^/]+$'),
  RegExp(r'^/chapter/[^/]+/[^/]+$'),
  RegExp(
    r'^/institute(/(exams|fees|attendance|inbox|timetable|parent|homework))?$',
  ),
  RegExp(r'^/institute/homework/[^/]+/[^/]+$'),
  RegExp(r'^/planner$'),
];

/// Homework opens straight on its own page (the server sends `/institute`).
String? homeworkRoute(TodayTask task) {
  final orgId = task.orgId;
  if (task.kind != 'HOMEWORK' || orgId == null || orgId.isEmpty) return null;
  if (task.id.isEmpty) return null;
  return '/institute/homework/$orgId/${task.id}';
}

/// Server routes that exist in the app router are kept; anything else falls
/// back to the Learn tab (with a debug warning) instead of a dead end.
String resolveTaskRoute(String route) {
  if (_knownRoutes.any((r) => r.hasMatch(route))) return route;
  debugPrint('Today: unknown task route "$route", opening /learn');
  return '/learn';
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
    final orgId = task.orgId;
    final route = resolveTaskRoute(homeworkRoute(task) ?? task.route);
    if (orgId != null && orgId.isNotEmpty && route.startsWith('/institute')) {
      await ref
          .read(activeOrganizationIdProvider.notifier)
          .setOrganizationId(orgId);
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
        color: VmColors.card,
        borderRadius: BorderRadius.circular(16),
        boxShadow: VmShadows.card,
      ),
      padding: const EdgeInsets.all(18),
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
              child: VmSkeleton(width: w, height: 14, radius: 7),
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
        Icon(CupertinoIcons.wifi_slash, color: VmColors.muted, size: 20),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            s.todayLoadError,
            style: TextStyle(fontSize: 13, color: VmColors.muted),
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
    final tp = taskProgress(data.tasks);
    final progress = real.isNotEmpty
        ? s.todayProgress(tp.done, tp.due, data.log.activeMinutes)
        : s.todayNothingDue;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text(
              s.todayTitle,
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
            const Spacer(),
            Container(
              key: const Key('today-streak'),
              padding: const EdgeInsets.fromLTRB(8, 4, 12, 4),
              decoration: BoxDecoration(
                color: const Color(0xFFFFEEE4),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    CupertinoIcons.flame_fill,
                    size: 20,
                    color: Color(0xFFC8713F),
                  ),
                  const SizedBox(width: 2),
                  Text(
                    '${data.streak}',
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      color: VmColors.ink,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 4),
        Text(progress, style: TextStyle(fontSize: 13, color: VmColors.muted)),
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
    'TEST' => CupertinoIcons.question_circle,
    'HOMEWORK' => CupertinoIcons.square_list,
    'PLANNER' => CupertinoIcons.calendar,
    _ => CupertinoIcons.lightbulb,
  };

  @override
  Widget build(BuildContext context) {
    return VmPressable(
      onTap: onTap,
      scale: 0.98,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          children: [
            VmIconTile(
              icon: _icon(task.kind),
              size: 38,
              radius: 12,
              color: VmColors.brandSoft,
              foreground: VmColors.brand,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                taskTitle(task, s),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: VmColors.ink,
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
