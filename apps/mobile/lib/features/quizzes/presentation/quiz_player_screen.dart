import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../application/quiz_session_notifier.dart';
import 'widgets/quiz_widgets.dart';

class QuizPlayerScreen extends ConsumerWidget {
  const QuizPlayerScreen({super.key, required this.quizId});

  final String quizId;

  Future<void> _confirmSubmit(BuildContext context, WidgetRef ref) async {
    final state = ref.read(quizSessionProvider);
    final unanswered = state.questions.length - state.answeredCount;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Submit quiz?'),
        content: Text(
          unanswered > 0
              ? 'You still have $unanswered unanswered question(s). Submit anyway?'
              : 'Submit your answers for official scoring?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Review'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Submit'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    final success = await ref.read(quizSessionProvider.notifier).submit();
    if (!context.mounted) return;
    final base = ref.read(quizSessionProvider).isMockAssessment
        ? '/mock-test/$quizId'
        : '/quiz/$quizId';
    if (success) {
      context.go('$base/result');
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(quizSessionProvider);
    final notifier = ref.read(quizSessionProvider.notifier);
    final base =
        state.isMockAssessment ? '/mock-test/$quizId' : '/quiz/$quizId';

    ref.listen(quizSessionProvider, (prev, next) {
      if (prev?.phase != QuizPlayerPhase.result &&
          next.phase == QuizPlayerPhase.result) {
        final path = next.isMockAssessment
            ? '/mock-test/$quizId/result'
            : '/quiz/$quizId/result';
        context.go(path);
      }
    });

    if (state.phase != QuizPlayerPhase.playing &&
        state.phase != QuizPlayerPhase.submitting) {
      return Scaffold(
        appBar: AppBar(title: const Text('Quiz')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  state.errorMessage ??
                      'No active attempt. Open the quiz intro to start.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: () => context.go(base),
                  child: const Text('Go to intro'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final question = state.currentQuestion;
    if (question == null) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    final selected = state.selectedKeys[question.id] ?? const <String>[];

    return Scaffold(
      backgroundColor: VmColors.navy,
      appBar: AppBar(
        backgroundColor: VmColors.navy,
        foregroundColor: VmColors.paper,
        title: Text(
          'Q ${state.currentIndex + 1}/${state.questions.length}',
          style: const TextStyle(color: VmColors.paper, fontSize: 18),
        ),
        actions: [
          if (state.remainingSec != null)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Center(
                child: AnimatedContainer(
                  duration: VmMotion.base,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: (state.remainingSec ?? 1) <= 30
                        ? VmColors.marigold
                        : VmColors.navyLine,
                    borderRadius: BorderRadius.circular(99),
                  ),
                  child: Text(
                    formatDuration(state.remainingSec),
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontFeatures: const [FontFeature.tabularFigures()],
                      color: (state.remainingSec ?? 1) <= 30
                          ? VmColors.navy
                          : VmColors.paper,
                    ),
                  ),
                ),
              ),
            ),
          IconButton(
            tooltip: 'Question navigator',
            onPressed: state.isSubmitting
                ? null
                : () async {
                    final index = await showModalBottomSheet<int>(
                      context: context,
                      builder: (_) => QuestionNavigatorSheet(
                        count: state.questions.length,
                        currentIndex: state.currentIndex,
                        isAnswered: (i) =>
                            state.isAnswered(state.questions[i].id),
                        isMarked: (i) =>
                            state.isMarked(state.questions[i].id),
                        onSelect: (i) => Navigator.pop(context, i),
                      ),
                    );
                    if (index != null) notifier.goToIndex(index);
                  },
            icon: const Icon(Icons.grid_view_rounded),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: VmProgressBar(
              value: (state.currentIndex + 1) / state.questions.length,
              color: VmColors.marigold,
              background: VmColors.navyLine,
            ),
          ),
          Expanded(
            child: AnimatedSwitcher(
              duration: VmMotion.base,
              switchInCurve: VmMotion.curve,
              switchOutCurve: VmMotion.curveIn,
              transitionBuilder: (child, a) => FadeTransition(
                opacity: a,
                child: SlideTransition(
                  position: Tween(
                    begin: const Offset(0.04, 0),
                    end: Offset.zero,
                  ).animate(a),
                  child: child,
                ),
              ),
              child: ListView(
              key: ValueKey(question.id),
              padding: const EdgeInsets.all(16),
              children: [
                VmCard(
                  radius: 24,
                  borderColor: null,
                  color: VmColors.paper,
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      VmChip(
                        '${question.marks} mark${question.marks == 1 ? '' : 's'}',
                        accent: true,
                      ),
                      const SizedBox(height: 10),
                      Text(
                        question.stem,
                        style: Theme.of(context)
                            .textTheme
                            .headlineSmall
                            ?.copyWith(fontSize: 20, height: 1.4),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                ...question.options.map(
                  (option) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: OptionTile(
                      label: option.key,
                      text: option.text,
                      selected: selected.contains(option.key),
                      onTap: state.isSubmitting
                          ? () {}
                          : () => notifier.selectOption(option.key),
                    ),
                  ),
                ),
                if (state.errorMessage != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    state.errorMessage!,
                    style: const TextStyle(color: VmColors.marigold),
                  ),
                ],
              ],
            ),
            ),
          ),
          Material(
            color: VmColors.paper,
            clipBehavior: Clip.antiAlias,
            borderRadius:
                const BorderRadius.vertical(top: Radius.circular(24)),
            child: SafeArea(
              top: false,
              child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: state.isSubmitting || state.currentIndex == 0
                              ? null
                              : notifier.previous,
                          child: const Text('Previous'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed:
                              state.isSubmitting ? null : notifier.toggleMarkForReview,
                          icon: Icon(
                            state.isMarked(question.id)
                                ? Icons.flag
                                : Icons.flag_outlined,
                          ),
                          label: Text(
                            state.isMarked(question.id) ? 'Marked' : 'Mark',
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: state.isSubmitting ? null : notifier.skip,
                          child: const Text('Skip'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: FilledButton.tonal(
                          onPressed: state.isSubmitting ||
                                  state.currentIndex >=
                                      state.questions.length - 1
                              ? null
                              : notifier.next,
                          child: const Text('Next'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton(
                          onPressed: state.isSubmitting
                              ? null
                              : () => _confirmSubmit(context, ref),
                          child: Text(
                            state.isSubmitting ? 'Submitting…' : 'Submit',
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            ),
          ),
        ],
      ),
    );
  }
}
