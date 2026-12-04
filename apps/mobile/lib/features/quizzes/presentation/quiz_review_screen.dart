import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/notebook.dart';
import '../../../core/theme/app_theme.dart';
import '../../report/presentation/report_sheet.dart';
import '../application/quiz_session_notifier.dart';
import '../data/quiz_models.dart';
import 'widgets/question_provenance.dart';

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
          icon: const Icon(Icons.arrow_back_ios_new),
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
          return _ReviewCard(
            index: index,
            item: item,
            canReport: !state.isMockAssessment,
          );
        },
      ),
    );
  }
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({
    required this.index,
    required this.item,
    required this.canReport,
  });
  final bool canReport;
  final int index;
  final QuizReviewItem item;

  @override
  Widget build(BuildContext context) {
    final statusLabel = item.isCorrect == null
        ? 'Unanswered'
        : item.isCorrect!
            ? 'Correct'
            : 'Incorrect';
    final statusColor = item.isCorrect == null
        ? VmColors.muted
        : item.isCorrect!
            ? VmColors.success
            : VmColors.danger;

    return VmCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Q${index + 1}',
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const Spacer(),
              if (item.isCorrect == null)
                Icon(Icons.remove, size: 20, color: statusColor)
              else
                VmPenMark(
                  item.isCorrect! ? VmMark.tick : VmMark.cross,
                  color: statusColor,
                  width: 24,
                  height: 24,
                  stroke: 3,
                ),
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
          QuestionProvenance(data: item.provenance),
          const SizedBox(height: 10),
          ...item.options.map((option) {
            final selected = item.selectedKeys.contains(option.key);
            final correct = item.correctKeys.contains(option.key);
            String suffix = '';
            if (correct) suffix = ' (Correct)';
            if (selected && !correct) suffix = ' (Your answer)';
            if (selected && correct) suffix = ' (Your answer · Correct)';
            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              decoration: BoxDecoration(
                color: correct
                    ? VmColors.success.withValues(alpha: 0.10)
                    : selected
                        ? VmColors.danger.withValues(alpha: 0.10)
                        : null,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: VmColors.line),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (correct || selected)
                    VmPenMark(
                      correct ? VmMark.tick : VmMark.cross,
                      color: correct ? VmColors.success : VmColors.danger,
                    )
                  else
                    const SizedBox(width: 20, height: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${option.key}. ${option.text}$suffix',
                      style: TextStyle(
                        fontWeight: selected || correct
                            ? FontWeight.w600
                            : FontWeight.w400,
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
          if (canReport) ReportQuestionButton(questionId: item.questionId),
        ],
      ),
    );
  }
}
