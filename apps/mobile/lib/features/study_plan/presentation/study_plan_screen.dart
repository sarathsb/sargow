import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/study_plan_api.dart';
import 'focus_timer_card.dart';
import 'plan_share.dart';
import 'study_plan_wizard_screen.dart' show weekdayName;

/// The learner's plan: how far along, days to the next exam, subjects, and the way into the planner list.
class StudyPlanScreen extends ConsumerWidget {
  const StudyPlanScreen({super.key});

  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    final s = ref.read(appStringsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s.t('Delete your plan?', 'പ്ലാൻ ഇല്ലാതാക്കണോ?')),
        content: Text(s.t(
          'Its planner tasks and ticks are removed too. Tasks you added yourself stay.',
          'അതിലെ പ്ലാനർ ടാസ്കുകളും ടിക്കുകളും നീക്കം ചെയ്യും. നീ ചേർത്ത ടാസ്കുകൾ നിലനിൽക്കും.',
        )),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: Text(s.t('Keep it', 'വേണ്ട')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: Text(s.t('Delete', 'ഇല്ലാതാക്കുക')),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(studyPlanApiProvider).remove();
      ref.invalidate(studyPlanProvider);
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(s.t('Could not delete. Try again.', 'ഇല്ലാതാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')),
      ));
    }
  }

  Future<void> _replan(BuildContext context, WidgetRef ref) async {
    final s = ref.read(appStringsProvider);
    try {
      await ref.read(studyPlanApiProvider).replan();
      ref.invalidate(studyPlanProvider);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(s.t('Plan updated from today.', 'ഇന്ന് മുതൽ പ്ലാൻ പുതുക്കി.')),
      ));
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(s.t('Could not re-plan. Try again.', 'വീണ്ടും പ്ലാൻ ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')),
      ));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    final plan = ref.watch(studyPlanProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.t('Study plan', 'പഠന പ്ലാൻ')),
        actions: [
          if (plan.valueOrNull != null)
            PopupMenuButton<String>(
              onSelected: (v) {
                if (v == 'edit') {
                  context.push('/study-plan/edit', extra: plan.valueOrNull);
                } else if (v == 'pause') {
                  setPlanPaused(context, ref, true);
                } else if (v == 'replan') {
                  _replan(context, ref);
                } else {
                  _delete(context, ref);
                }
              },
              itemBuilder: (_) => [
                PopupMenuItem(value: 'edit', child: Text(s.t('Change plan', 'പ്ലാൻ മാറ്റുക'))),
                if (!plan.value!.paused) ...[
                  PopupMenuItem(value: 'replan', child: Text(s.t('Re-plan from today', 'ഇന്ന് മുതൽ വീണ്ടും പ്ലാൻ ചെയ്യുക'))),
                  PopupMenuItem(value: 'pause', child: Text(s.t('Pause plan', 'പ്ലാൻ താൽക്കാലികമായി നിർത്തുക'))),
                ],
                PopupMenuItem(value: 'delete', child: Text(s.t('Delete plan', 'പ്ലാൻ ഇല്ലാതാക്കുക'))),
              ],
            ),
        ],
      ),
      body: isDemo
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  s.t('Sign in to make a study plan.', 'പഠന പ്ലാൻ ഉണ്ടാക്കാൻ സൈൻ ഇൻ ചെയ്യുക.'),
                  textAlign: TextAlign.center,
                ),
              ),
            )
          : AsyncStateView(
              loading: plan.isLoading,
              error: plan.hasError
                  ? s.t('Could not load your plan.', 'നിന്റെ പ്ലാൻ ലോഡ് ചെയ്യാനായില്ല.')
                  : null,
              onRetry: () => ref.invalidate(studyPlanProvider),
              child: plan.valueOrNull == null
                  ? _Empty(s: s)
                  : _PlanView(plan: plan.value!, s: s),
            ),
    );
  }
}

Future<void> setPlanPaused(
  BuildContext context,
  WidgetRef ref,
  bool paused,
) async {
  final s = ref.read(appStringsProvider);
  try {
    await ref.read(studyPlanApiProvider).update({'paused': paused});
    ref.invalidate(studyPlanProvider);
  } catch (_) {
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(s.t('Could not update. Try again.', 'പുതുക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')),
    ));
  }
}

class _Empty extends StatelessWidget {
  const _Empty({required this.s});
  final AppStrings s;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(CupertinoIcons.calendar, size: 40, color: VmColors.muted),
          const SizedBox(height: 12),
          Text(
            s.t('Plan every day up to your exams', 'പരീക്ഷ വരെ ഓരോ ദിവസവും പ്ലാൻ ചെയ്യുക'),
            style: Theme.of(context).textTheme.titleLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 8),
          Text(
            s.t(
              'Pick your subjects, exam dates and study hours. Weaker subjects get more time.',
              'വിഷയങ്ങൾ, പരീക്ഷാ തീയതി, പഠന സമയം എന്നിവ നൽകൂ. ബലം കുറഞ്ഞ വിഷയങ്ങൾക്ക് കൂടുതൽ സമയം.',
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => context.push('/study-plan/new'),
            child: Text(s.t('Make my plan', 'എന്റെ പ്ലാൻ ഉണ്ടാക്കുക')),
          ),
        ],
      ),
    ),
  );
}

class _PlanView extends ConsumerWidget {
  const _PlanView({required this.plan, required this.s});
  final StudyPlan plan;
  final AppStrings s;

  String _subjectName(String subjectId) {
    for (final x in plan.subjects) {
      if (x.subjectId == subjectId) return vmLocalized(x.name, ml: s.ml);
    }
    return '';
  }

  Future<void> _apply(
    BuildContext context,
    WidgetRef ref,
    ConfidenceSuggestion sug,
  ) async {
    final subjects = [
      for (final x in plan.subjects)
        {
          'subjectId': x.subjectId,
          'confidence': x.subjectId == sug.subjectId ? sug.suggested : x.confidence,
          if (x.examDate != null) 'examDate': x.examDate,
        },
    ];
    try {
      await ref.read(studyPlanApiProvider).update({'subjects': subjects});
      ref.invalidate(studyPlanProvider);
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(s.t('Could not update. Try again.', 'പുതുക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.')),
      ));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final mat = MaterialLocalizations.of(context);
    final next = plan.nextExamDate == null ? null : DateTime.tryParse(plan.nextExamDate!);
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
      children: [
        if (plan.paused) ...[
          VmCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(s.t('Your plan is paused', 'നിന്റെ പ്ലാൻ നിർത്തിവെച്ചിരിക്കുന്നു'), style: theme.textTheme.titleMedium),
                Text(s.t(
                  'No tasks are waiting. Resume to plan again from today.',
                  'ടാസ്കുകൾ ഒന്നും ബാക്കിയില്ല. തുടർന്നാൽ ഇന്ന് മുതൽ വീണ്ടും പ്ലാൻ ചെയ്യും.',
                )),
                const SizedBox(height: 8),
                FilledButton(
                  onPressed: () => setPlanPaused(context, ref, false),
                  child: Text(s.t('Resume plan', 'പ്ലാൻ തുടരുക')),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (plan.missedMoved > 0) ...[
          VmCard(
            child: Text(s.t(
              'Your plan was updated: ${plan.missedMoved} missed tasks were planned again from today.',
              'പ്ലാൻ പുതുക്കി: വിട്ടുപോയ ${plan.missedMoved} ടാസ്കുകൾ ഇന്ന് മുതൽ വീണ്ടും പ്ലാൻ ചെയ്തു.',
            )),
          ),
          const SizedBox(height: 12),
        ],
        if (!plan.paused) VmCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.t('${plan.percent}% of your plan done', 'പ്ലാനിന്റെ ${plan.percent}% പൂർത്തിയായി'),
                style: theme.textTheme.titleLarge,
              ),
              const SizedBox(height: 8),
              LinearProgressIndicator(
                value: plan.percent / 100,
                minHeight: 8,
                borderRadius: BorderRadius.circular(8),
              ),
              const SizedBox(height: 8),
              Text(s.t('${plan.done} of ${plan.total} tasks', '${plan.total} ടാസ്കിൽ ${plan.done}')),
              if (next != null) ...[
                const SizedBox(height: 4),
                Text(s.t(
                  '${plan.daysLeft} days to your next exam (${mat.formatMediumDate(next)})',
                  'അടുത്ത പരീക്ഷയ്ക്ക് ${plan.daysLeft} ദിവസം (${mat.formatMediumDate(next)})',
                )),
              ],
            ],
          ),
        ),
        if (plan.nextExamDate != null && plan.daysLeft <= 2) ...[
          const SizedBox(height: 12),
          VmActionTile(
            icon: CupertinoIcons.checkmark_square,
            title: s.t('Exam soon: your checklist', 'പരീക്ഷ അടുത്തു: ചെക്ക്‌ലിസ്റ്റ്'),
            subtitle: s.t('Pack, revise, sleep well', 'ബാഗ് ഒരുക്കുക, ഓടിച്ചുനോക്കുക, നന്നായി ഉറങ്ങുക'),
            onTap: () => context.push('/study-plan/exam-day'),
          ),
        ],
        const SizedBox(height: 12),
        const FocusTimerCard(),
        if (!plan.paused) ...[
          const SizedBox(height: 12),
          VmActionTile(
            icon: CupertinoIcons.rectangle_split_3x1,
            title: s.t('This week', 'ഈ ആഴ്ച'),
            subtitle: s.t('Your tasks for the next 7 days', 'അടുത്ത 7 ദിവസത്തെ ടാസ്കുകൾ'),
            onTap: () => context.push('/study-plan/week'),
          ),
        ],
        for (final sug in plan.suggestions) ...[
          const SizedBox(height: 12),
          VmCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(s.t(
                  '${_subjectName(sug.subjectId)}: your quiz answers are ${sug.accuracy}% right.',
                  '${_subjectName(sug.subjectId)}: ക്വിസ് ഉത്തരങ്ങൾ ${sug.accuracy}% ശരിയാണ്.',
                )),
                const SizedBox(height: 4),
                Text(s.t(
                  'Change your rating from ${sug.current} to ${sug.suggested}?',
                  'റേറ്റിങ് ${sug.current} ൽ നിന്ന് ${sug.suggested} ആക്കണോ?',
                )),
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton(
                    onPressed: () => _apply(context, ref, sug),
                    child: Text(s.t('Change it', 'മാറ്റുക')),
                  ),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 12),
        VmActionTile(
          icon: CupertinoIcons.checkmark_seal,
          title: s.t('Chapter checklist', 'അധ്യായ ചെക്ക്‌ലിസ്റ്റ്'),
          subtitle: s.t('See what you have covered', 'പഠിച്ചതെന്തെല്ലാം എന്ന് കാണുക'),
          onTap: () => context.push('/study-plan/chapters'),
        ),
        const SizedBox(height: 12),
        VmActionTile(
          icon: CupertinoIcons.list_bullet,
          title: s.t('Open my planner', 'എന്റെ പ്ലാനർ തുറക്കുക'),
          subtitle: s.t('Tick tasks as you finish them', 'ചെയ്തവ ടിക്ക് ചെയ്യുക'),
          onTap: () => context.push('/planner'),
        ),
        const SizedBox(height: 12),
        VmActionTile(
          icon: CupertinoIcons.checkmark_square,
          title: s.t('Exam-day checklist', 'പരീക്ഷാ ദിന ചെക്ക്‌ലിസ്റ്റ്'),
          subtitle: s.t('Night before, morning, in the hall', 'തലേന്ന്, രാവിലെ, ഹാളിൽ'),
          onTap: () => context.push('/study-plan/exam-day'),
        ),
        const SizedBox(height: 16),
        if (!plan.paused) PlanShareSection(plan: plan),
        const SizedBox(height: 16),
        Text(s.t('Subjects', 'വിഷയങ്ങൾ'), style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        for (final sub in plan.subjects)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VmCard(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(vmLocalized(sub.name, ml: s.ml), style: theme.textTheme.titleSmall),
                        Text(s.t('Confidence ${sub.confidence}/5', 'ആത്മവിശ്വാസം ${sub.confidence}/5')),
                      ],
                    ),
                  ),
                  if (sub.examDate != null)
                    Text(
                      mat.formatMediumDate(DateTime.parse(sub.examDate!)),
                      style: theme.textTheme.bodySmall,
                    ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 8),
        Text(
          s.t(
            '${plan.weekdayHours.toStringAsFixed(plan.weekdayHours % 1 == 0 ? 0 : 1)} h on school days, ${plan.holidayHours.toStringAsFixed(plan.holidayHours % 1 == 0 ? 0 : 1)} h on holidays',
            'സ്കൂൾ ദിവസം ${plan.weekdayHours.toStringAsFixed(plan.weekdayHours % 1 == 0 ? 0 : 1)} മ., അവധി ദിവസം ${plan.holidayHours.toStringAsFixed(plan.holidayHours % 1 == 0 ? 0 : 1)} മ.',
          ),
          style: theme.textTheme.bodyMedium,
        ),
        if (plan.restDay != null)
          Text(s.t(
            'Rest day: ${weekdayName(s, plan.restDay!)}',
            'വിശ്രമ ദിവസം: ${weekdayName(s, plan.restDay!)}',
          )),
        const SizedBox(height: 8),
        Text(
          s.t(
            'Exam dates change. Check with your school and the official site.',
            'പരീക്ഷാ തീയതികൾ മാറാം. സ്കൂളിലും ഔദ്യോഗിക സൈറ്റിലും ഉറപ്പാക്കുക.',
          ),
          style: theme.textTheme.bodySmall,
        ),
      ],
    );
  }
}

/// Home entry: make a plan, or see how far along it is.
class StudyPlanCard extends ConsumerWidget {
  const StudyPlanCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(sessionProvider).isDemo) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final plan = ref.watch(studyPlanProvider).valueOrNull;
    return VmActionTile(
      icon: CupertinoIcons.calendar,
      title: plan == null
          ? s.t('Make your study plan', 'പഠന പ്ലാൻ ഉണ്ടാക്കുക')
          : plan.paused
          ? s.t('Study plan: paused', 'പഠന പ്ലാൻ: നിർത്തിവെച്ചു')
          : s.t('Study plan: ${plan.percent}% done', 'പഠന പ്ലാൻ: ${plan.percent}% പൂർത്തിയായി'),
      subtitle: plan == null
          ? s.t('A day-by-day plan up to your exams', 'പരീക്ഷ വരെ ഓരോ ദിവസത്തെയും പ്ലാൻ')
          : s.t('${plan.daysLeft} days to your next exam', 'അടുത്ത പരീക്ഷയ്ക്ക് ${plan.daysLeft} ദിവസം'),
      onTap: () => context.push('/study-plan'),
    );
  }
}
