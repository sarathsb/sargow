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
const _listKey = 'exam_goals_v2';

DateTime _dayOnly(DateTime d) => DateTime(d.year, d.month, d.day);

/// Every exam the learner marked, kept on this phone only.
class ExamGoalsNotifier extends StateNotifier<List<ExamGoal>> {
  ExamGoalsNotifier() : super(const []) {
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await SharedPreferences.getInstance();
      final loaded = <ExamGoal>[];
      for (final row in p.getStringList(_listKey) ?? const <String>[]) {
        final i = row.indexOf('|');
        final date = DateTime.tryParse(i < 0 ? '' : row.substring(0, i));
        if (date != null) loaded.add(ExamGoal(row.substring(i + 1), date));
      }
      // The single exam saved by older versions.
      final old = DateTime.tryParse(p.getString(_dateKey) ?? '');
      if (loaded.isEmpty && old != null) {
        loaded.add(ExamGoal(p.getString(_nameKey) ?? '', old));
      }
      if (mounted) state = _sorted(loaded);
    } catch (_) {
      // No storage: no countdown.
    }
  }

  List<ExamGoal> _sorted(List<ExamGoal> l) =>
      [...l]..sort((a, b) => a.date.compareTo(b.date));

  /// Adds an exam, or replaces [old] when editing.
  Future<void> save(ExamGoal goal, {ExamGoal? old}) =>
      _store([for (final g in state) if (!identical(g, old)) g, goal]);

  Future<void> remove(ExamGoal goal) =>
      _store([for (final g in state) if (!identical(g, goal)) g]);

  Future<void> _store(List<ExamGoal> next) async {
    state = _sorted(next);
    try {
      final p = await SharedPreferences.getInstance();
      await p.setStringList(_listKey, [
        for (final g in state) '${g.date.toIso8601String()}|${g.name}',
      ]);
      await p.remove(_nameKey);
      await p.remove(_dateKey);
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
    await p.remove(_listKey);
  } catch (_) {
    // Nothing stored to clear.
  }
}

final examGoalsProvider =
    StateNotifierProvider<ExamGoalsNotifier, List<ExamGoal>>(
  (ref) => ExamGoalsNotifier(),
);

/// The next exam that has not passed, or null.
final examGoalProvider = Provider<ExamGoal?>((ref) {
  final today = _dayOnly(DateTime.now());
  for (final g in ref.watch(examGoalsProvider)) {
    if (!_dayOnly(g.date).isBefore(today)) return g;
  }
  return null;
});

class ExamCountdownCard extends ConsumerWidget {
  const ExamCountdownCard({super.key});

  /// Date first (opens on the exam's own date, or today), then the name.
  static Future<void> editExam(
    BuildContext context,
    WidgetRef ref,
    ExamGoal? goal,
  ) async {
    final s = ref.read(appStringsProvider);
    final today = _dayOnly(DateTime.now());
    final date = await showDatePicker(
      context: context,
      helpText: s.t('Exam date', 'പരീക്ഷാ തീയതി'),
      initialDate: goal != null && !_dayOnly(goal.date).isBefore(today)
          ? _dayOnly(goal.date)
          : today,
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
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: Text(s.t('Save', 'സേവ്')),
          ),
        ],
      ),
    );
    if (saved != true) return;
    await ref
        .read(examGoalsProvider.notifier)
        .save(ExamGoal(name.trim(), date), old: goal);
  }

  Future<void> _manage(BuildContext context) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (_) => const _ExamListSheet(),
      );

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
          : _manage(context),
    );
  }
}


/// All marked exams, soonest first, with add, edit and remove.
class _ExamListSheet extends ConsumerWidget {
  const _ExamListSheet();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final goals = ref.watch(examGoalsProvider);
    final now = DateTime.now();
    final loc = MaterialLocalizations.of(context);
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.7,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Text(
                s.t('Your exams', 'നിങ്ങളുടെ പരീക്ഷകൾ'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            Flexible(
              child: goals.isEmpty
                  ? Padding(
                      padding: const EdgeInsets.all(24),
                      child: Text(s.t('No exams yet. Add one to see the days left.',
                          'പരീക്ഷകളൊന്നുമില്ല. ബാക്കി ദിവസം കാണാൻ ഒന്ന് ചേർക്കൂ.')),
                    )
                  : ListView(
                      shrinkWrap: true,
                      children: [
                        for (final g in goals)
                          ListTile(
                            title: Text(g.name.isEmpty
                                ? s.t('Exam', 'പരീക്ഷ')
                                : g.name),
                            subtitle: Text(loc.formatMediumDate(g.date)),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(g.daysLeft(now) < 0
                                    ? s.t('Past', 'കഴിഞ്ഞു')
                                    : s.t('${g.daysLeft(now)} days',
                                        '${g.daysLeft(now)} ദിവസം')),
                                IconButton(
                                  tooltip: s.t('Remove', 'നീക്കുക'),
                                  icon: const Icon(Icons.delete_outline),
                                  onPressed: () => ref
                                      .read(examGoalsProvider.notifier)
                                      .remove(g),
                                ),
                              ],
                            ),
                            onTap: () =>
                                ExamCountdownCard.editExam(context, ref, g),
                          ),
                      ],
                    ),
            ),
            if (goals.isNotEmpty)
              TextButton.icon(
                key: const Key('exam-make-plan'),
                icon: const Icon(Icons.event_note_outlined),
                label: Text(s.t('Make a study plan for my exams',
                    'എൻ്റെ പരീക്ഷകൾക്ക് പഠന പ്ലാൻ ഉണ്ടാക്കൂ')),
                onPressed: () {
                  Navigator.pop(context);
                  context.push('/study-plan/new');
                },
              ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  icon: const Icon(Icons.add),
                  label: Text(s.t('Add exam', 'പരീക്ഷ ചേർക്കുക')),
                  onPressed: () =>
                      ExamCountdownCard.editExam(context, ref, null),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
