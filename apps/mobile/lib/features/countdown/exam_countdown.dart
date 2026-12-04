import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/ui/vm_widgets.dart';
import '../study_plan/data/study_plan_api.dart';

class ExamGoal {
  const ExamGoal(this.name, this.date);
  final String name;
  final DateTime date;

  /// Whole calendar days from [now]; 0 on the day itself.
  int daysLeft(DateTime now) => DateTime.utc(date.year, date.month, date.day)
      .difference(DateTime.utc(now.year, now.month, now.day))
      .inDays;
}

const _nameKey = 'exam_goal_name';
const _dateKey = 'exam_goal_date';

/// Kept on this phone only.
class ExamGoalNotifier extends StateNotifier<ExamGoal?> {
  ExamGoalNotifier() : super(null) {
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await SharedPreferences.getInstance();
      final date = DateTime.tryParse(p.getString(_dateKey) ?? '');
      if (mounted && date != null) {
        state = ExamGoal(p.getString(_nameKey) ?? '', date);
      }
    } catch (_) {
      // No storage: no countdown.
    }
  }

  Future<void> set(ExamGoal? goal) async {
    state = goal;
    await (goal == null ? clearExamGoal() : _save(goal));
  }

  Future<void> _save(ExamGoal goal) async {
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_nameKey, goal.name);
      await p.setString(_dateKey, goal.date.toIso8601String());
    } catch (_) {
      // Still shown for this run.
    }
  }
}

Future<void> clearExamGoal() async {
  try {
    final p = await SharedPreferences.getInstance();
    await p.remove(_nameKey);
    await p.remove(_dateKey);
  } catch (_) {
    // Nothing stored to clear.
  }
}

final examGoalProvider = StateNotifierProvider<ExamGoalNotifier, ExamGoal?>(
  (ref) => ExamGoalNotifier(),
);

class ExamCountdownCard extends ConsumerWidget {
  const ExamCountdownCard({super.key});

  Future<void> _edit(
    BuildContext context,
    WidgetRef ref,
    ExamGoal? goal,
  ) async {
    final s = ref.read(appStringsProvider);
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final date = await showDatePicker(
      context: context,
      helpText: s.t('Exam date', 'പരീക്ഷാ തീയതി'),
      initialDate: goal != null && !goal.date.isBefore(today)
          ? goal.date
          : today.add(const Duration(days: 30)),
      firstDate: today,
      lastDate: today.add(const Duration(days: 365 * 3)),
    );
    if (date == null || !context.mounted) return;
    var name = goal?.name ?? '';
    final saved = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s.t('Which exam?', 'ഏത് പരീക്ഷ?')),
        content: TextFormField(
          initialValue: name,
          autofocus: true,
          maxLength: 40,
          onChanged: (v) => name = v,
          decoration: InputDecoration(
            hintText: s.t('SSLC, PSC, NEET', 'SSLC, PSC, NEET'),
          ),
        ),
        actions: [
          if (goal != null)
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: Text(s.t('Remove', 'നീക്കുക')),
            ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: Text(s.t('Save', 'സേവ്')),
          ),
        ],
      ),
    );
    if (saved == null) return;
    await ref
        .read(examGoalProvider.notifier)
        .set(saved ? ExamGoal(name.trim(), date) : null);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    // A study plan holds the exam dates on the server; it wins over the date kept on this phone.
    final plan = ref.watch(studyPlanProvider).valueOrNull;
    final planned = DateTime.tryParse(plan?.nextExamDate ?? '');
    final goal = planned != null
        ? ExamGoal('', planned)
        : ref.watch(examGoalProvider);
    final days = goal?.daysLeft(DateTime.now());
    final name = (goal?.name.isNotEmpty ?? false)
        ? goal!.name
        : s.t('your exam', 'പരീക്ഷ');
    final String title;
    if (days == null) {
      title = s.t('Set your exam date', 'പരീക്ഷാ തീയതി ചേർക്കുക');
    } else if (days > 1) {
      title = s.t('$days days to $name', '$name: $days ദിവസം ബാക്കി');
    } else if (days == 1) {
      title = s.t('$name is tomorrow', '$name നാളെ');
    } else if (days == 0) {
      title = s.t('$name is today. All the best', '$name ഇന്ന്. ആശംസകൾ');
    } else {
      title = s.t('Set your next exam date', 'അടുത്ത പരീക്ഷാ തീയതി ചേർക്കുക');
    }
    return VmActionTile(
      icon: CupertinoIcons.calendar,
      title: title,
      subtitle: goal == null || days! < 0
          ? s.t('See the days left here', 'ബാക്കി ദിവസം ഇവിടെ കാണാം')
          : MaterialLocalizations.of(context).formatMediumDate(goal.date),
      onTap: () => planned != null
          ? context.push('/study-plan')
          : _edit(context, ref, goal),
    );
  }
}

