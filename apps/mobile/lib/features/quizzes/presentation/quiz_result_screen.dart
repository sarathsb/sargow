import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ads/ads.dart';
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
          Text(
            result.quizTitle ?? state.quiz?.title ?? 'Quiz complete',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: const Color(0xFF0F6B4C),
                ),
          ),
          const SizedBox(height: 8),
          Text(
            auto
                ? 'Submitted automatically when time expired.'
                : 'Official score from server.',
          ),
          const SizedBox(height: 20),
          _StatCard(
            label: 'Score',
            value:
                '${attempt.score?.toStringAsFixed(0) ?? '0'} / ${attempt.maxScore?.toStringAsFixed(0) ?? '—'}',
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _StatCard(
                  label: 'Correct',
                  value: '${attempt.correctCount}',
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _StatCard(
                  label: 'Incorrect',
                  value: '${attempt.wrongCount}',
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _StatCard(
                  label: 'Unanswered',
                  value: '${attempt.skippedCount}',
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _StatCard(
                  label: 'Accuracy',
                  value: '${attempt.accuracy?.toStringAsFixed(1) ?? '0'}%',
                ),
              ),
            ],
          ),
          if (attempt.timeTakenSec != null) ...[
            const SizedBox(height: 10),
            _StatCard(
              label: 'Time taken',
              value: formatDuration(attempt.timeTakenSec),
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

class _StatCard extends StatelessWidget {
  const _StatCard({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 6),
          Text(
            value,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
          ),
        ],
      ),
    );
  }
}
