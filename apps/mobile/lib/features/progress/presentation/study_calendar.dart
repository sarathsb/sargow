import 'package:flutter/material.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/notebook.dart';
import '../../../core/ui/vm_widgets.dart';

String studyDayKey(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-'
    '${d.day.toString().padLeft(2, '0')}';

/// This month, with a teacher's tick on every day the learner studied.
/// [days] are `YYYY-MM-DD` strings from `GET /progress`.
class StudyCalendar extends StatelessWidget {
  const StudyCalendar({
    super.key,
    required this.days,
    required this.strings,
    this.now,
  });

  final Set<String> days;
  final AppStrings strings;

  /// Injected by tests.
  final DateTime? now;

  @override
  Widget build(BuildContext context) {
    final today = now ?? DateTime.now();
    final first = DateTime(today.year, today.month);
    final length = DateTime(today.year, today.month + 1, 0).day;
    final local = MaterialLocalizations.of(context);
    // 0 = the locale's first weekday.
    final offset = (first.weekday % 7 - local.firstDayOfWeekIndex) % 7;
    final studied = [
      for (var d = 1; d <= length; d++)
        if (days.contains(studyDayKey(DateTime(today.year, today.month, d)))) d,
    ];

    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            local.formatMonthYear(first),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 4),
          Text(
            strings.t(
              studied.length == 1
                  ? '1 study day this month'
                  : '${studied.length} study days this month',
              'ഈ മാസം ${studied.length} പഠന ദിവസം',
            ),
            style: TextStyle(color: VmColors.muted, fontSize: 13),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              for (var i = 0; i < 7; i++)
                Expanded(
                  child: Center(
                    child: Text(
                      local.narrowWeekdays[(local.firstDayOfWeekIndex + i) % 7],
                      style: TextStyle(color: VmColors.muted, fontSize: 12),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          for (var week = 0; week * 7 < offset + length; week++)
            Row(
              children: [
                for (var col = 0; col < 7; col++)
                  Expanded(
                    child: _day(week * 7 + col - offset + 1, length, today, studied),
                  ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _day(int day, int length, DateTime today, List<int> studied) {
    if (day < 1 || day > length) return const SizedBox(height: 40);
    final done = studied.contains(day);
    final isToday = day == today.day;
    return Semantics(
      label: '$day${done ? ', ${strings.t('studied', 'പഠിച്ചു')}' : ''}',
      excludeSemantics: true,
      child: Container(
        height: 40,
        margin: const EdgeInsets.all(2),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(10),
          color: done ? VmColors.brand.withValues(alpha: 0.10) : null,
          border: isToday ? Border.all(color: VmColors.brand) : null,
        ),
        child: Stack(
          alignment: Alignment.center,
          children: [
            Text(
              '$day',
              textScaler: TextScaler.noScaling,
              style: TextStyle(
                fontSize: 13,
                color: day > today.day ? VmColors.muted : VmColors.ink,
              ),
            ),
            if (done)
              Positioned(
                right: 0,
                top: 0,
                child: VmPenMark(
                  VmMark.tick,
                  color: VmColors.success,
                  width: 16,
                  height: 16,
                  stroke: 2,
                ),
              ),
          ],
        ),
      ),
    );
  }
}
