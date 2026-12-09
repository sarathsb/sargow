import '../../../core/i18n/app_strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ads/ads.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/notebook.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../celebration/result_celebration.dart';
import '../application/quiz_session_notifier.dart';
import 'widgets/quiz_widgets.dart';
import 'widgets/share_result.dart';
import 'widgets/standing_card.dart';

class QuizResultScreen extends ConsumerWidget {
  const QuizResultScreen({super.key, required this.quizId});

  final String quizId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(quizSessionProvider);
    final result = state.result;
    final base = state.isMockAssessment
        ? '/mock-test/$quizId'
        : '/quiz/$quizId';
    final listPath = state.isMockAssessment ? '/mock' : '/quiz';

    if (result == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Result')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('No result available yet.'),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () => context.go(base),
                  child: const Text('Back to assessment'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final attempt = result.attempt;
    final auto = attempt.status == 'AUTO_SUBMITTED';

    final s = ref.watch(appStringsProvider);
    final revise = attempt.wrongCount > 0 && state.instantFeedback;

    final fraction =
        (attempt.score ?? 0) /
        ((attempt.maxScore ?? 0) == 0 ? 1 : attempt.maxScore!);
    final score = attempt.score?.toStringAsFixed(0) ?? '0';
    final max = attempt.maxScore?.toStringAsFixed(0) ?? '—';

    return CelebrateOnce(
      spec: CelebrationSpec(
        outcome: outcomeForFraction(fraction),
        subtitle: result.quizTitle ?? state.quiz?.title,
        scoreText: '$score / $max',
        scoreFraction: fraction,
        stars: starsForFraction(fraction),
        primaryLabel: s.t('See my result', 'ഫലം കാണുക'),
      ),
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) context.go(listPath);
        },
        child: Scaffold(
          appBar: AppBar(
            title: Text(s.t('Result', 'ഫലം')),
            automaticallyImplyLeading: false,
          ),
          body: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              VmReveal(
                child: ShareResult(
                  // Mock rank and percentile go into the shared picture too.
                  child: Column(
                    children: [
                      _ScoreHero(
                        title:
                            result.quizTitle ??
                            state.quiz?.title ??
                            'Quiz complete',
                        note: auto
                            ? s.t(
                                'Submitted when time ran out.',
                                'സമയം തീർന്നപ്പോൾ സമർപ്പിച്ചു.',
                              )
                            : s.t('Marked by Sargow.', 'സർഗോ പരിശോധിച്ചു.'),
                        value:
                            '${attempt.score?.toStringAsFixed(0) ?? '0'} / ${attempt.maxScore?.toStringAsFixed(0) ?? '—'}',
                        fraction:
                            (attempt.score ?? 0) /
                            ((attempt.maxScore ?? 0) == 0
                                ? 1
                                : attempt.maxScore!),
                      ),
                      if (result.standing != null) ...[
                        const SizedBox(height: 10),
                        StandingCard(standing: result.standing!),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              VmReveal(
                index: 2,
                child: _Split(
                  right: attempt.correctCount,
                  wrong: attempt.wrongCount,
                  skipped: attempt.skippedCount,
                  strings: s,
                ),
              ),
              if (result.subjects.length > 1) ...[
                const SizedBox(height: 8),
                VmCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        s.t('By subject', 'വിഷയം തിരിച്ച്'),
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      for (final subject in result.subjects)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          dense: true,
                          title: Text(
                            subject['name'] == null
                                ? s.t('Other', 'മറ്റുള്ളവ')
                                : vmLocalized(subject['name'], ml: s.ml),
                          ),
                          subtitle: Text(
                            s.t(
                              '${subject['correct']} right · ${subject['wrong']} wrong · ${subject['skipped']} skipped',
                              '${subject['correct']} ശരി · ${subject['wrong']} തെറ്റ് · ${subject['skipped']} വിട്ടു',
                            ),
                          ),
                          trailing: Text(
                            '${subject['score']} / ${subject['maxScore']}',
                          ),
                        ),
                    ],
                  ),
                ),
              ],
              if (attempt.timeTakenSec != null) ...[
                const SizedBox(height: 8),
                Text(
                  s.t(
                    'Time taken ${formatDuration(attempt.timeTakenSec)}',
                    'എടുത്ത സമയം ${formatDuration(attempt.timeTakenSec)}',
                  ),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: VmColors.muted),
                ),
              ],
              const SizedBox(height: 24),
              FilledButton(
                onPressed: () {
                  ref.read(quizSessionProvider.notifier).openReview();
                  context.go('$base/review');
                },
                child: Text(s.t('Review answers', 'ഉത്തരങ്ങൾ കാണുക')),
              ),
              if (revise) ...[
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () => context.push('/daily-five'),
                  child: Text(s.t('Revise mistakes', 'തെറ്റുകൾ പഠിക്കുക')),
                ),
              ],
              const SizedBox(height: 8),
              TextButton(
                onPressed: () {
                  // Free learners may see a full-screen ad between quizzes (panel-controlled, capped).
                  maybeShowInterstitial(ref, AdKeys.quizResultInterstitial);
                  context.go(listPath);
                },
                child: Text(s.t('Done', 'കഴിഞ്ഞു')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Right, wrong and skipped as one bar with its counts.
class _Split extends StatelessWidget {
  const _Split({
    required this.right,
    required this.wrong,
    required this.skipped,
    required this.strings,
  });

  final int right;
  final int wrong;
  final int skipped;
  final AppStrings strings;

  @override
  Widget build(BuildContext context) {
    final parts = [
      (right, VmColors.success, strings.t('$right right', '$right ശരി')),
      (wrong, VmColors.danger, strings.t('$wrong wrong', '$wrong തെറ്റ്')),
      (
        skipped,
        VmColors.line,
        strings.t('$skipped skipped', '$skipped വിട്ടു'),
      ),
    ];
    return VmCard(
      child: Column(
        children: [
          if (right + wrong + skipped > 0)
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: Row(
                children: [
                  for (final (count, color, _) in parts)
                    if (count > 0)
                      Expanded(
                        flex: count,
                        child: Container(height: 12, color: color),
                      ),
                ],
              ),
            ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 16,
            runSpacing: 6,
            alignment: WrapAlignment.center,
            children: [
              for (final (_, color, label) in parts)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      decoration: BoxDecoration(
                        color: color,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(label, style: TextStyle(color: VmColors.ink)),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ScoreHero extends StatelessWidget {
  const _ScoreHero({
    required this.title,
    required this.note,
    required this.value,
    required this.fraction,
  });

  final String title;
  final String note;
  final String value;
  final double fraction;

  @override
  Widget build(BuildContext context) {
    return VmNotebookCard(
      child: Column(
        children: [
          Text(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 20),
          // The score, circled by hand like a marked answer sheet.
          VmPenMark(
            VmMark.circle,
            color: VmColors.danger,
            width: 176,
            height: 112,
            stroke: 3,
            child: Center(
              child: FittedBox(
                child: Column(
                  children: [
                    Text(
                      value,
                      style: TextStyle(
                        color: VmColors.ink,
                        fontSize: 32,
                        fontWeight: FontWeight.w600,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                    Text('Score', style: TextStyle(color: VmColors.muted)),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: 200,
            child: VmProgressBar(value: fraction.clamp(0.0, 1.0), height: 6),
          ),
          const SizedBox(height: 12),
          Text(
            note,
            textAlign: TextAlign.center,
            style: TextStyle(color: VmColors.muted),
          ),
        ],
      ),
    );
  }
}
