import 'package:flutter/material.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/parent_api.dart';

/// 0 = no study, 1 = 1-14, 2 = 15-29, 3 = 30-59, 4 = 60+ minutes.
int weekBucket(int minutes) {
  if (minutes <= 0) return 0;
  if (minutes < 15) return 1;
  if (minutes < 30) return 2;
  if (minutes < 60) return 3;
  return 4;
}

const _heights = [10.0, 22.0, 36.0, 50.0, 64.0];

/// Seven days, oldest to newest; the last cell is today and is outlined.
class WeekStrip extends StatelessWidget {
  const WeekStrip({super.key, required this.days, required this.s});

  final List<DayLog> days;
  final AppStrings s;

  Color _shade(int bucket) => switch (bucket) {
    0 => VmColors.sand,
    1 => const Color(0xFFBFD6F2),
    2 => const Color(0xFF7FAAE0),
    3 => VmColors.royal,
    _ => VmColors.navy,
  };

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      key: const Key('week-strip'),
      height: 90,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < days.length; i++)
            Expanded(child: _cell(i, days[i], isToday: i == days.length - 1)),
        ],
      ),
    );
  }

  Widget _cell(int index, DayLog day, {required bool isToday}) {
    final parsed = DateTime.tryParse(day.date);
    final initial = parsed == null ? '' : s.weekdayInitial(parsed.weekday);
    final bucket = weekBucket(day.activeMinutes);
    final label = s.weekCellLabel(initial, day.activeMinutes);
    return Semantics(
      key: Key('week-cell-$index'),
      label: label,
      excludeSemantics: true,
      child: Tooltip(
        message: label,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            Container(
              key: Key('week-cell-box-$index'),
              width: 28,
              height: _heights[bucket],
              decoration: BoxDecoration(
                color: _shade(bucket),
                borderRadius: BorderRadius.circular(8),
                border: isToday
                    ? Border.all(color: VmColors.cyan, width: 2)
                    : null,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              initial,
              style: TextStyle(
                fontSize: 12,
                fontWeight: isToday ? FontWeight.w800 : FontWeight.w600,
                color: isToday ? VmColors.navy : VmColors.muted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
