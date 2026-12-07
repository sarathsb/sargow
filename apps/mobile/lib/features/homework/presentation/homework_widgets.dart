import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/homework_api.dart';

String homeworkDue(AppStrings s, DateTime? due) {
  if (due == null) return '';
  final when = DateFormat('d MMM, h:mm a').format(due);
  return s.t('Due $when', 'അവസാന തീയതി $when');
}

/// Short status for a student's homework row.
String homeworkStatusLabel(AppStrings s, Homework h) {
  final mine = h.own;
  if (mine != null && mine.marked) {
    return s.t(
      'Marked ${mine.marksAwarded ?? 0}/${h.maxMarks}',
      'മാർക്ക് ${mine.marksAwarded ?? 0}/${h.maxMarks}',
    );
  }
  if (mine != null && mine.submitted) {
    return s.t('Handed in', 'സമർപ്പിച്ചു');
  }
  if (!h.open) return s.t('Closed', 'അടച്ചു');
  return s.t('To do', 'ചെയ്യാനുണ്ട്');
}

/// A labelled card used on the homework screens.
class HomeworkBlock extends StatelessWidget {
  const HomeworkBlock({
    super.key,
    required this.label,
    required this.child,
    this.tint,
  });

  final String label;
  final Widget child;
  final Color? tint;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: tint == null
          ? VmColors.card
          : Color.alphaBlend(tint!.withValues(alpha: 0.08), VmColors.card),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: VmColors.line),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            color: VmColors.muted,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        child,
      ],
    ),
  );
}

/// The marking points with the ones the teacher gave, read-only.
class MarkedPoints extends StatelessWidget {
  const MarkedPoints({
    super.key,
    required this.points,
    required this.hit,
    required this.ml,
  });

  final List<Object?> points;
  final List<int> hit;
  final bool ml;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final (i, p) in points.indexed)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                hit.contains(i)
                    ? CupertinoIcons.checkmark_circle_fill
                    : CupertinoIcons.circle,
                size: 20,
                color: hit.contains(i) ? VmColors.success : VmColors.muted,
                semanticLabel: hit.contains(i) ? 'covered' : 'missed',
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(vmLocalized(p, ml: ml))),
            ],
          ),
        ),
    ],
  );
}
