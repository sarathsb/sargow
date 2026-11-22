import 'package:flutter/material.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../today/presentation/today_card.dart'
    show TaskStatusChip, taskTitle;
import '../data/parent_api.dart';

/// "due today", "overdue 2 days"... by calendar day, in the device's zone.
/// Null when the homework has no (parsable) due date.
int? dueInDaysFrom(String? dueAt, DateTime now) {
  final due = dueAt == null ? null : DateTime.tryParse(dueAt)?.toLocal();
  if (due == null) return null;
  return DateTime(due.year, due.month, due.day)
      .difference(DateTime(now.year, now.month, now.day))
      .inDays;
}

String? dueLabel(AppStrings s, String? dueAt, DateTime now) {
  final days = dueInDaysFrom(dueAt, now);
  if (days == null) return null;
  if (days == 0) return s.dueToday;
  if (days == 1) return s.dueTomorrow;
  if (days > 1) return s.dueInDays(days);
  return s.overdueDays(-days);
}

/// Read-only summary of a child's day for a parent.
class ChildDayCard extends StatelessWidget {
  const ChildDayCard({
    super.key,
    required this.data,
    required this.s,
    this.fallbackName,
    this.now,
  });

  final ChildToday data;
  final AppStrings s;

  /// Name from the roles payload when the day response carries none.
  final String? fallbackName;

  /// Test seam for the relative due labels.
  final DateTime? now;

  @override
  Widget build(BuildContext context) {
    final log = data.log;
    final name = (data.displayName?.isNotEmpty ?? false)
        ? data.displayName!
        : (fallbackName ?? '');
    final tasks = data.tasks.where((t) => !t.isSuggested).toList();
    final today = now ?? DateTime.now();
    final noStudy = log.tasksDue == 0 && log.activeMinutes == 0;
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  name,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: VmColors.navy,
                  ),
                ),
              ),
              Row(
                key: const Key('child-streak'),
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
          const SizedBox(height: 6),
          if (noStudy)
            Text(
              s.parentNoStudy,
              key: const Key('child-no-study'),
              style: const TextStyle(fontSize: 14, color: VmColors.muted),
            )
          else
            Wrap(
              spacing: 12,
              children: [
                if (log.activeMinutes > 0)
                  Text(
                    s.parentMinutesToday(log.activeMinutes),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: VmColors.inkSoft,
                    ),
                  ),
                if (log.tasksDue > 0)
                  Text(
                    s.parentTasksFraction(log.tasksDone, log.tasksDue),
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: VmColors.inkSoft,
                    ),
                  ),
              ],
            ),
          if (tasks.isNotEmpty) ...[
            const SizedBox(height: 12),
            _Heading(s.parentTasksTitle),
            for (final t in tasks)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        taskTitle(t, s),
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
                    TaskStatusChip(status: t.status, s: s),
                  ],
                ),
              ),
          ],
          if (data.pendingHomework.isNotEmpty) ...[
            const SizedBox(height: 12),
            _Heading(s.parentPendingHomework),
            for (final h in data.pendingHomework)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    const Icon(
                      Icons.assignment_outlined,
                      size: 18,
                      color: VmColors.royal,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        h.title,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: VmColors.navy,
                        ),
                      ),
                    ),
                    if (dueLabel(s, h.dueAt, today) case final label?)
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: (dueInDaysFrom(h.dueAt, today) ?? 0) < 0
                              ? VmColors.danger
                              : VmColors.muted,
                        ),
                      ),
                  ],
                ),
              ),
          ],
          if (data.weakTopics.isNotEmpty) ...[
            const SizedBox(height: 12),
            _Heading(s.parentNeedsPractice),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                for (final w in data.weakTopics)
                  Chip(
                    label: Text(w.name),
                    backgroundColor: VmColors.accentSoft,
                    side: BorderSide.none,
                    visualDensity: VisualDensity.compact,
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 2),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w800,
        color: VmColors.muted,
      ),
    ),
  );
}
