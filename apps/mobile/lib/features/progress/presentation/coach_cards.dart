import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../learn/presentation/fix_chapter_sheet.dart';
import '../../today/application/today_provider.dart';
import '../data/coach_api.dart';

import '../../../core/ui/loading.dart';
/// Home: the coach's focus chapters, or [fallback] when it has none to give.
class CoachFocusSection extends ConsumerWidget {
  const CoachFocusSection({super.key, required this.fallback});

  final Widget fallback;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final data = ref.watch(coachProvider).valueOrNull;
    if (data == null || data.focus.isEmpty) return fallback;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 18),
        _Heading(s.t('Focus today', 'ഇന്ന് ശ്രദ്ധിക്കേണ്ടവ')),
        for (final t in data.focus) _TopicRow(topic: t, why: _why(s, t)),
        const _WeekPlanButton(),
      ],
    );
  }
}

/// Progress: focus, forgotten chapters, subject strength and the week.
class CoachProgressSection extends ConsumerWidget {
  const CoachProgressSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(coachEnabledProvider)) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final coach = ref.watch(coachProvider);
    return coach.when(
      loading: () => const VmSkeleton(height: 120, radius: 14),
      error: (_, _) => Column(
        children: [
          Text(s.t(
            'Could not load your suggestions.',
            'നിർദ്ദേശങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.',
          )),
          TextButton(
            onPressed: () => ref.invalidate(coachProvider),
            child: Text(s.t('Retry', 'വീണ്ടും ശ്രമിക്കുക')),
          ),
        ],
      ),
      data: (data) {
        if (data == null) return const SizedBox.shrink();
        if (data.focus.isEmpty &&
            data.forgotten.isEmpty &&
            data.subjects.isEmpty) {
          return Text(s.t(
            'Take a quiz to get suggestions.',
            'നിർദ്ദേശങ്ങൾക്കായി ഒരു ക്വിസ് ചെയ്യൂ.',
          ));
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (data.focus.isNotEmpty) ...[
              _Heading(s.t('Focus today', 'ഇന്ന് ശ്രദ്ധിക്കേണ്ടവ')),
              for (final t in data.focus)
                _TopicRow(topic: t, why: _why(s, t)),
              const _WeekPlanButton(),
            ],
            if (data.forgotten.isNotEmpty) ...[
              _Heading(s.t('Revise again', 'വീണ്ടും പഠിക്കാം')),
              for (final t in data.forgotten)
                _TopicRow(
                  topic: t,
                  why: s.t(
                    'Not practised for ${t['idleDays']} days',
                    '${t['idleDays']} ദിവസമായി പരിശീലിച്ചിട്ടില്ല',
                  ),
                ),
            ],
            if (data.subjects.isNotEmpty) ...[
              _Heading(s.t('Subject strength', 'വിഷയങ്ങളിലെ നില')),
              for (final subject in data.subjects)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(vmLocalized(subject['name'], ml: s.ml)),
                  subtitle: Text(_strength(s, subject)),
                ),
            ],
            _Heading(s.t('My week', 'എന്റെ ആഴ്ച')),
            ..._week(s, data.week),
          ],
        );
      },
    );
  }

  String _strength(AppStrings s, Map<String, dynamic> subject) {
    final level = switch (subject['level']) {
      'STRONG' => s.t('Strong', 'ശക്തം'),
      'AVERAGE' => s.t('Average', 'ശരാശരി'),
      'WEAK' => s.t('Weak', 'ദുർബലം'),
      _ => s.t('Too few answers', 'ഉത്തരങ്ങൾ കുറവ്'),
    };
    final covered = s.t(
      '${subject['practised']} of ${subject['total']} chapters',
      '${subject['total']} ൽ ${subject['practised']} അധ്യായങ്ങൾ',
    );
    return '$level · ${subject['accuracy']}% · $covered';
  }

  List<Widget> _week(AppStrings s, Map<String, dynamic> week) {
    final now = week['current'] as Map;
    final before = week['previous'] as Map;
    String percent(Object? v) => v == null ? '—' : '$v%';
    Widget row(String label, String current, String previous) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            children: [
              Expanded(child: Text(label)),
              Text(
                s.t(
                  '$current (before: $previous)',
                  '$current (മുമ്പ്: $previous)',
                ),
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
            ],
          ),
        );
    return [
      row(
        s.t('Study time', 'പഠന സമയം'),
        s.t('${now['minutes']} min', '${now['minutes']} മിനിറ്റ്'),
        '${before['minutes']}',
      ),
      row(
        s.t('Questions', 'ചോദ്യങ്ങൾ'),
        '${now['questions']}',
        '${before['questions']}',
      ),
      row(
        s.t('Correct', 'ശരി'),
        percent(now['accuracy']),
        percent(before['accuracy']),
      ),
    ];
  }
}

String _why(AppStrings s, Map<String, dynamic> t) => [
      if (t['accuracy'] != null)
        s.t('${t['accuracy']}% correct', '${t['accuracy']}% ശരി'),
      if ((t['mistakesDue'] as num? ?? 0) > 0)
        s.t(
          '${t['mistakesDue']} mistakes to redo',
          '${t['mistakesDue']} തെറ്റുകൾ വീണ്ടും ചെയ്യാനുണ്ട്',
        ),
      if ((t['idleDays'] as num? ?? 0) > 0)
        s.t('${t['idleDays']} days ago', '${t['idleDays']} ദിവസം മുമ്പ്'),
    ].join(' · ');

class _Heading extends StatelessWidget {
  const _Heading(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8, bottom: 8),
        child: Text(
          text,
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w600,
            color: VmColors.ink,
          ),
        ),
      );
}

class _TopicRow extends ConsumerWidget {
  const _TopicRow({required this.topic, required this.why});

  final Map<String, dynamic> topic;
  final String why;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final name = vmLocalized(topic['name'], ml: s.ml);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: VmCard(
        radius: 12,
        padding: const EdgeInsets.all(12),
        onTap: () => showFixChapterSheet(
          context,
          trackSlug: '${topic['trackSlug']}',
          topicId: '${topic['topicId']}',
          title: name,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              name,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
            const SizedBox(height: 4),
            Text(why, style: TextStyle(fontSize: 12, color: VmColors.muted)),
          ],
        ),
      ),
    );
  }
}

class _WeekPlanButton extends ConsumerStatefulWidget {
  const _WeekPlanButton();

  @override
  ConsumerState<_WeekPlanButton> createState() => _WeekPlanButtonState();
}

class _WeekPlanButtonState extends ConsumerState<_WeekPlanButton> {
  bool _busy = false;
  String? _message;

  Future<void> _make() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _message = null;
    });
    String message;
    try {
      final added = await ref.read(coachApiProvider).makeWeekPlan();
      if (!mounted) return;
      ref.invalidate(todayProvider);
      message = added > 0
          ? s.t(
              '$added tasks added to your planner',
              '$added ജോലികൾ പ്ലാനറിൽ ചേർത്തു',
            )
          : s.t('Nothing new to add.', 'പുതുതായി ഒന്നും ചേർക്കാനില്ല.');
    } catch (_) {
      message = s.t(
        'Could not make the plan. Try again.',
        'പദ്ധതി ഉണ്ടാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
      );
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _message = message;
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        OutlinedButton(
          onPressed: _busy ? null : _make,
          child: VmBusy(busy: _busy, child: Text(
            s.t('Make my 7-day plan', 'എന്റെ 7 ദിവസ പദ്ധതി'),
          )),
        ),
        if (_message != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(_message!, textAlign: TextAlign.center),
          ),
      ],
    );
  }
}
