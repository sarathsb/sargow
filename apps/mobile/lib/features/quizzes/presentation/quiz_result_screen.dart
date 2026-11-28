import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ads/ads.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import '../application/quiz_session_notifier.dart';
import 'widgets/quiz_widgets.dart';

class QuizResultScreen extends ConsumerWidget {
  const QuizResultScreen({super.key, required this.quizId});

  final String quizId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(quizSessionProvider);
    final result = state.result;
    final base =
        state.isMockAssessment ? '/mock-test/$quizId' : '/quiz/$quizId';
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

    return Scaffold(
      appBar: AppBar(
        title: const Text('Quiz result'),
        automaticallyImplyLeading: false,
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          VmReveal(
            child: _ScoreHero(
              title: result.quizTitle ?? state.quiz?.title ?? 'Quiz complete',
              note: auto
                  ? 'Submitted automatically when time expired.'
                  : 'Official score from server.',
              value:
                  '${attempt.score?.toStringAsFixed(0) ?? '0'} / ${attempt.maxScore?.toStringAsFixed(0) ?? '—'}',
              fraction: (attempt.score ?? 0) /
                  ((attempt.maxScore ?? 0) == 0 ? 1 : attempt.maxScore!),
            ),
          ),
          const SizedBox(height: 14),
          VmReveal(
            index: 2,
            child: Row(
              children: [
                Expanded(
                  child: _StatCard(
                    label: 'Correct',
                    value: '${attempt.correctCount}',
                    icon: Icons.check_rounded,
                    color: VmColors.success,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _StatCard(
                    label: 'Incorrect',
                    value: '${attempt.wrongCount}',
                    icon: Icons.close_rounded,
                    color: VmColors.danger,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          VmReveal(
            index: 3,
            child: Row(
              children: [
                Expanded(
                  child: _StatCard(
                    label: 'Unanswered',
                    value: '${attempt.skippedCount}',
                    icon: Icons.remove_rounded,
                    color: VmColors.muted,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: _StatCard(
                    label: 'Accuracy',
                    value: '${attempt.accuracy?.toStringAsFixed(1) ?? '0'}%',
                    icon: Icons.track_changes_rounded,
                    color: VmColors.royal,
                  ),
                ),
              ],
            ),
          ),
          if (attempt.timeTakenSec != null) ...[
            const SizedBox(height: 10),
            VmReveal(
              index: 4,
              child: _StatCard(
                label: 'Time taken',
                value: formatDuration(attempt.timeTakenSec),
                icon: Icons.timer_outlined,
                color: VmColors.purple,
              ),
            ),
          ],
          const SizedBox(height: 24),
          FilledButton(
            onPressed: () {
              ref.read(quizSessionProvider.notifier).openReview();
              context.go('$base/review');
            },
            child: const Text('Review answers'),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () {
              ref.read(quizSessionProvider.notifier).resetToIntro();
              context.go(base);
            },
            child: const Text('Retry / instructions'),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () {
              // Free learners may see a full-screen ad between quizzes (panel-controlled, capped).
              maybeShowInterstitial(ref, AdKeys.quizResultInterstitial);
              context.go(listPath);
            },
            child: Text(state.isMockAssessment ? 'Back to mocks' : 'Back to quizzes'),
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
    final target = fraction.clamp(0.0, 1.0);
    return VmCard(
      gradient: VmColors.heroGradient,
      borderColor: null,
      radius: 32,
      shadow: VmShadows.glow,
      padding: const EdgeInsets.all(24),
      child: SizedBox(
        width: double.infinity,
        child: Column(
          children: [
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 20,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 22),
            SizedBox(
              width: 168,
              height: 168,
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: target),
                duration: VmMotion.reduced(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 900),
                curve: VmMotion.curve,
                builder: (_, v, child) => Stack(
                  fit: StackFit.expand,
                  children: [
                    CircularProgressIndicator(
                      value: v,
                      strokeWidth: 14,
                      strokeCap: StrokeCap.round,
                      color: VmColors.cyan,
                      backgroundColor: Colors.white.withValues(alpha: 0.14),
                    ),
                    child!,
                  ],
                ),
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        value,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 30,
                          fontWeight: FontWeight.w800,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                      const Text(
                        'Score',
                        style: TextStyle(color: VmColors.onNavyMuted),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 18),
            Text(
              note,
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white.withValues(alpha: 0.8)),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
  });
  final String label;
  final String value;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return VmCard(
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          VmIconTile(
            icon: icon,
            size: 38,
            radius: 12,
            color: color.withValues(alpha: 0.12),
            foreground: color,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: Theme.of(context).textTheme.bodySmall),
                Text(
                  value,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    color: VmColors.navy,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
