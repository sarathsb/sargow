import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../application/quiz_session_notifier.dart';
import '../data/quiz_models.dart';
import 'widgets/answer_option.dart';
import 'widgets/marking_overlay.dart';
import 'widgets/quiz_progress_bar.dart';
import 'widgets/quiz_widgets.dart';
import 'widgets/typed_answer_field.dart';
import 'widgets/verdict_panel.dart';
import '../../../core/ui/loading.dart';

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
    final base = state.isMockAssessment
        ? '/mock-test/$quizId'
        : '/quiz/$quizId';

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
      return const Scaffold(body: SafeArea(child: VmLoading(shape: VmLoadingShape.detail)));
    }

    final strings = ref.watch(appStringsProvider);
    final index = state.currentIndex;
    final total = state.questions.length;
    final verdict = state.verdicts[question.id];

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && !state.isSubmitting) {
          _confirmLeave(context, strings, state.isMockAssessment);
        }
      },
      child: Scaffold(
        body: Stack(
          children: [
            SafeArea(
              child: Column(
                children: [
                  _Header(
                    state: state,
                    strings: strings,
                    notifier: notifier,
                    onSubmit: () => _confirmSubmit(context, ref),
                  ),
                  Expanded(
                    child: AnimatedSwitcher(
                      duration: VmMotion.base,
                      reverseDuration: VmMotion.exit,
                      switchInCurve: VmMotion.curve,
                      switchOutCurve: VmMotion.curveIn,
                      transitionBuilder: (child, a) => FadeTransition(
                        opacity: a,
                        child: SlideTransition(
                          position: Tween(
                            begin: const Offset(0.05, 0),
                            end: Offset.zero,
                          ).animate(a),
                          child: child,
                        ),
                      ),
                      child: ListView(
                        key: ValueKey(question.id),
                        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
                        children: [
                          Text(
                            strings.t(
                              'Question ${index + 1} of $total · ${question.marks} mark${question.marks == 1 ? '' : 's'}',
                              'ചോദ്യം ${index + 1}/$total · ${question.marks} മാർക്ക്',
                            ),
                            style: TextStyle(
                              color: VmColors.muted,
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            question.stem,
                            style: Theme.of(context).textTheme.titleLarge
                                ?.copyWith(fontSize: 20, height: 1.4),
                          ),
                          if (question.type == 'MULTIPLE_CORRECT') ...[
                            const SizedBox(height: 6),
                            Text(
                              strings.t(
                                'Choose all that are right',
                                'ശരിയായവ എല്ലാം തിരഞ്ഞെടുക്കുക',
                              ),
                              style: TextStyle(color: VmColors.brand),
                            ),
                          ],
                          const SizedBox(height: 18),
                          if (question.isTyped)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: TypedAnswerField(
                                numeric: question.type == 'NUMERIC',
                                initial:
                                    state.selectedKeys[question.id]?.firstOrNull ??
                                        '',
                                strings: strings,
                                correct: verdict?.correct,
                                enabled: verdict == null && !state.isSubmitting,
                                onChanged: notifier.typeAnswer,
                              ),
                            ),
                          for (final (i, option) in question.options.indexed)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: VmReveal(
                                index: i,
                                child: AnswerOption(
                                  letter: option.key,
                                  text: option.text,
                                  mark: _markFor(state, question, option.key),
                                  onTap: verdict != null || state.isSubmitting
                                      ? null
                                      : () => notifier.selectOption(option.key),
                                ),
                              ),
                            ),
                          if (verdict != null) ...[
                            const SizedBox(height: 4),
                            VerdictPanel(verdict: verdict, strings: strings),
                          ],
                          if (state.checkError != null) ...[
                            const SizedBox(height: 4),
                            Semantics(
                              liveRegion: true,
                              child: Text(
                                strings.t(
                                  state.checkError!,
                                  'പരിശോധിക്കാനായില്ല. ഉത്തരം സൂക്ഷിച്ചിട്ടുണ്ട്.',
                                ),
                                style: TextStyle(color: VmColors.danger),
                              ),
                            ),
                          ],
                          if (state.errorMessage != null) ...[
                            const SizedBox(height: 8),
                            Text(
                              state.errorMessage!,
                              style: TextStyle(color: VmColors.danger),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                  _Actions(
                    state: state,
                    strings: strings,
                    notifier: notifier,
                    onSubmit: () => _confirmSubmit(context, ref),
                  ),
                ],
              ),
            ),
            if (state.isSubmitting)
              Positioned.fill(child: MarkingOverlay(strings: strings)),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmLeave(
    BuildContext context,
    AppStrings s,
    bool mock,
  ) async {
    final leave = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s.t('Leave quiz?', 'ക്വിസ് വിടണോ?')),
        content: Text(
          s.t(
            'Answers are saved. The timer keeps running.',
            'ഉത്തരങ്ങൾ സൂക്ഷിച്ചിട്ടുണ്ട്. ടൈമർ തുടരും.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: Text(s.t('Stay', 'തുടരുക')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: Text(s.t('Leave', 'വിടുക')),
          ),
        ],
      ),
    );
    if (leave == true && context.mounted) {
      context.go(mock ? '/mock' : '/quiz');
    }
  }

  AnswerMark _markFor(
    QuizSessionState state,
    QuizQuestion question,
    String key,
  ) {
    final picked = state.selectedKeys[question.id]?.contains(key) ?? false;
    final verdict = state.verdicts[question.id];
    if (verdict == null) {
      return picked ? AnswerMark.picked : AnswerMark.none;
    }
    if (verdict.correctKeys.contains(key)) return AnswerMark.right;
    return picked ? AnswerMark.wrong : AnswerMark.none;
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.state,
    required this.strings,
    required this.notifier,
    required this.onSubmit,
  });

  final QuizSessionState state;
  final AppStrings strings;
  final QuizSessionNotifier notifier;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final low = (state.remainingSec ?? 999) <= 30;
    return Padding(
      padding: const EdgeInsets.fromLTRB(8, 4, 8, 4),
      child: Row(
        children: [
          IconButton(
            tooltip: strings.t('Leave quiz', 'ക്വിസ് വിടുക'),
            icon: const Icon(CupertinoIcons.xmark),
            onPressed: () => Navigator.of(context).maybePop(),
          ),
          Expanded(
            child: QuizProgressBar(
              current: state.currentIndex,
              results: [
                for (final q in state.questions) state.verdicts[q.id]?.correct,
              ],
              answered: [
                for (final q in state.questions) state.isAnswered(q.id),
              ],
            ),
          ),
          if (state.remainingSec != null) ...[
            const SizedBox(width: 10),
            AnimatedContainer(
              duration: VmMotion.base,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: low ? VmColors.alertTint : VmColors.sand,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                formatDuration(state.remainingSec),
                textScaler: TextScaler.noScaling,
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  fontFeatures: const [FontFeature.tabularFigures()],
                  color: low ? VmColors.danger : VmColors.ink,
                ),
              ),
            ),
          ],
          IconButton(
            tooltip: strings.t('All questions', 'എല്ലാ ചോദ്യങ്ങളും'),
            icon: const Icon(CupertinoIcons.square_grid_2x2),
            onPressed: state.isSubmitting
                ? null
                : () async {
                    // -1 means the learner asked to submit from the grid.
                    final index = await showModalBottomSheet<int>(
                      context: context,
                      builder: (_) => QuestionNavigatorSheet(
                        count: state.questions.length,
                        currentIndex: state.currentIndex,
                        isAnswered: (i) =>
                            state.isAnswered(state.questions[i].id),
                        isMarked: (i) => state.isMarked(state.questions[i].id),
                        onSelect: (i) => Navigator.pop(context, i),
                        submitLabel: state.instantFeedback
                            ? strings.t('Finish', 'പൂർത്തിയാക്കുക')
                            : strings.t('Submit', 'സമർപ്പിക്കുക'),
                        onSubmit: () => Navigator.pop(context, -1),
                      ),
                    );
                    if (index == null) return;
                    if (index < 0) {
                      onSubmit();
                    } else {
                      notifier.goToIndex(index);
                    }
                  },
          ),
        ],
      ),
    );
  }
}

/// One big way forward (Next, Finish or Submit); Check sits beside it, lighter.
class _Actions extends StatelessWidget {
  const _Actions({
    required this.state,
    required this.strings,
    required this.notifier,
    required this.onSubmit,
  });

  final QuizSessionState state;
  final AppStrings strings;
  final QuizSessionNotifier notifier;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final question = state.currentQuestion!;
    final last = state.currentIndex == state.questions.length - 1;
    final locked = state.isLocked(question.id);
    final canCheck =
        state.instantFeedback && !locked && state.isAnswered(question.id);
    final marked = state.isMarked(question.id);
    final busy = state.isSubmitting || state.isChecking;

    final String label;
    final VoidCallback onPressed;
    if (last) {
      label = state.instantFeedback
          ? strings.t('Finish', 'പൂർത്തിയാക്കുക')
          : strings.t('Submit', 'സമർപ്പിക്കുക');
      onPressed = onSubmit;
    } else {
      label = strings.t('Next', 'അടുത്തത്');
      onPressed = notifier.next;
    }

    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 4, 20, 12),
      child: Row(
        children: [
          IconButton(
            tooltip: marked
                ? strings.t('Marked for later', 'അടയാളപ്പെടുത്തി')
                : strings.t('Mark for later', 'അടയാളപ്പെടുത്തുക'),
            icon: Icon(
              marked ? CupertinoIcons.flag_fill : CupertinoIcons.flag,
              color: marked ? VmColors.brand : VmColors.muted,
            ),
            onPressed: busy ? null : notifier.toggleMarkForReview,
          ),
          if (state.currentIndex > 0)
            TextButton(
              onPressed: busy ? null : notifier.previous,
              child: Text(strings.t('Back', 'പിന്നോട്ട്')),
            ),
          // Moving on without checking keeps the picked answer.
          if (canCheck)
            Flexible(
              child: TextButton(
                onPressed: busy ? null : notifier.check,
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  textStyle: Theme.of(
                    context,
                  ).textTheme.labelLarge?.copyWith(fontSize: 13),
                ),
                child: VmBusy(
                  busy: state.isChecking,
                  child: Text(
                    state.checkError == null
                        ? strings.t('Check', 'പരിശോധിക്കുക')
                        : strings.t('Retry', 'വീണ്ടും'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ),
          const SizedBox(width: 8),
          Expanded(
            child: FilledButton(
              onPressed: busy ? null : onPressed,
              child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ),
        ],
      ),
    );
  }
}
