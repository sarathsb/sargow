import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_theme.dart';
import '../application/quiz_session_notifier.dart';
import '../data/quiz_models.dart';

class QuizReviewScreen extends ConsumerWidget {
  const QuizReviewScreen({super.key, required this.quizId});

  final String quizId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(quizSessionProvider);
    final result = state.result;
    final base =
        state.isMockAssessment ? '/mock-test/$quizId' : '/quiz/$quizId';

    if (result == null || result.review.isEmpty) {
      return Scaffold(
        appBar: AppBar(title: const Text('Review')),
        body: Center(
          child: FilledButton(
            onPressed: () => context.go('$base/result'),
            child: const Text('Back to result'),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Answer review'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            ref.read(quizSessionProvider.notifier).backToResult();
            context.go('$base/result');
          },
        ),
      ),
      body: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: result.review.length,
        separatorBuilder: (_, index) => const SizedBox(height: 12),
        itemBuilder: (context, index) {
          final item = result.review[index];
          return _ReviewCard(index: index, item: item);
        },
      ),
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.index, required this.item});
  final int index;
  final QuizReviewItem item;

  @override
  Widget build(BuildContext context) {
    final statusLabel = item.isCorrect == null
        ? 'Unanswered'
        : item.isCorrect!
            ? 'Correct'
            : 'Incorrect';
    final statusIcon = item.isCorrect == null
        ? Icons.remove_circle_outline
        : item.isCorrect!
            ? Icons.check_circle_outline
            : Icons.cancel_outlined;
    final statusColor = item.isCorrect == null
        ? const Color(0xFF5B6B63)
        : item.isCorrect!
            ? VmColors.success
            : const Color(0xFFB42318);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Q${index + 1}',
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
              const Spacer(),
              Icon(statusIcon, size: 18, color: statusColor),
              const SizedBox(width: 4),
              Text(statusLabel, style: TextStyle(color: statusColor)),
              if (item.markedForReview) ...[
                const SizedBox(width: 8),
                const Icon(Icons.flag, size: 16, color: Color(0xFFC46A1B)),
                const Text(' Marked'),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Text(item.stem, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 10),
          ...item.options.map((option) {
            final selected = item.selectedKeys.contains(option.key);
            final correct = item.correctKeys.contains(option.key);
            String suffix = '';
            if (correct) suffix = ' (Correct)';
            if (selected && !correct) suffix = ' (Your answer)';
            if (selected && correct) suffix = ' (Your answer · Correct)';
            return Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    correct
                        ? Icons.check
                        : selected
                            ? Icons.close
                            : Icons.circle_outlined,
                    size: 18,
                    color: correct
                        ? VmColors.success
                        : selected
                            ? const Color(0xFFB42318)
                            : null,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${option.key}. ${option.text}$suffix',
                      style: TextStyle(
                        fontWeight:
                            selected || correct ? FontWeight.w700 : FontWeight.w400,
                      ),
                    ),
                  ),
                ],
              ),
            );
          }),
          if (item.explanation != null && item.explanation!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('Explanation', style: Theme.of(context).textTheme.labelLarge),
            Text(item.explanation!),
          ],
        ],
      ),
    );
  }
}
