import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../application/quiz_session_notifier.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import 'widgets/quiz_widgets.dart';

class QuizIntroScreen extends ConsumerStatefulWidget {
  const QuizIntroScreen({
    super.key,
    required this.quizId,
    this.isMock = false,
  });

  final String quizId;
  final bool isMock;

  @override
  ConsumerState<QuizIntroScreen> createState() => _QuizIntroScreenState();
}

class _QuizIntroScreenState extends ConsumerState<QuizIntroScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      // Routing to /play or /result from another tab rebuilds this screen
      // underneath them; reloading here would wipe the running attempt.
      final current = ref.read(quizSessionProvider);
      const active = {
        QuizPlayerPhase.playing,
        QuizPlayerPhase.submitting,
        QuizPlayerPhase.result,
        QuizPlayerPhase.review,
      };
      if (current.quiz?.id == widget.quizId &&
          active.contains(current.phase)) {
        return;
      }
      final notifier = ref.read(quizSessionProvider.notifier);
      if (widget.isMock) {
        notifier.loadMockIntro(widget.quizId);
      } else {
        notifier.loadIntro(widget.quizId);
      }
    });
  }

  Future<void> _confirmStart() async {
    final quiz = ref.read(quizSessionProvider).quiz;
    if (quiz == null) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Start quiz?'),
        content: Text(
          'You are about to start "${quiz.title}". '
          '${quiz.durationSec != null ? 'Timer: ${formatDuration(quiz.durationSec)}. ' : ''}'
          'Answers are scored on the server after submit.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Start'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;

    final started =
        await ref.read(quizSessionProvider.notifier).startAttempt();
    if (!mounted) return;
    final state = ref.read(quizSessionProvider);
    if (!started) {
      if (state.requiresAuth) {
        context.push('/login');
      }
      return;
    }
    final base = state.isMockAssessment
        ? '/mock-test/${widget.quizId}'
        : '/quiz/${widget.quizId}';
    if (state.phase == QuizPlayerPhase.result) {
      context.go('$base/result');
      return;
    }
    context.go('$base/play');
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(quizSessionProvider);
    final quiz = state.quiz;
    final listPath = widget.isMock ? '/mock' : '/quiz';

    final canPop = GoRouter.of(context).canPop();
    return PopScope(
      canPop: canPop,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) context.go(listPath);
      },
      child: Scaffold(
      appBar: AppBar(
        title: Text(widget.isMock ? 'Mock instructions' : 'Quiz instructions'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_new),
          onPressed: () => context.go(listPath),
        ),
      ),
      body: state.isLoading && quiz == null
          ? const Center(child: CircularProgressIndicator())
          : quiz == null
              ? _ErrorBody(
                  message: state.errorMessage ?? 'Assessment unavailable',
                  onRetry: () {
                    final n = ref.read(quizSessionProvider.notifier);
                    if (widget.isMock) {
                      n.loadMockIntro(widget.quizId);
                    } else {
                      n.loadIntro(widget.quizId);
                    }
                  },
                )
              : ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    VmReveal(
                      child: VmCard(
                        gradient: VmColors.heroGradient,
                        borderColor: null,
                        radius: 18,
                        shadow: VmShadows.glow,
                        padding: const EdgeInsets.all(22),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              quiz.title,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 22,
                                fontWeight: FontWeight.w600,
                                height: 1.25,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              quiz.description?.isNotEmpty == true
                                  ? quiz.description!
                                  : 'Answer carefully. You can navigate between questions and mark items for review before submitting.',
                              style: TextStyle(
                                color: Colors.white.withValues(alpha: 0.82),
                                height: 1.4,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    VmReveal(
                      index: 2,
                      child: VmCard(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 4,
                        ),
                        child: Column(
                          children: [
                            _InfoRow(
                              icon: Icons.help_outline,
                              label: 'Questions',
                              value: '${quiz.questionCount ?? '—'}',
                            ),
                            _InfoRow(
                              icon: Icons.timer_outlined,
                              label: 'Duration',
                              value: quiz.durationSec == null
                                  ? 'No time limit'
                                  : formatDuration(quiz.durationSec),
                            ),
                            _InfoRow(
                              icon: Icons.star_outline,
                              label: 'Marks',
                              value: '${quiz.totalMarks ?? '—'}',
                            ),
                            if (quiz.isPremium)
                              const _InfoRow(
                                icon: Icons.lock_outline,
                                label: 'Access',
                                value: 'Premium',
                              ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    Text(
                      'Instructions',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    const Text('• Choose one option per MCQ question.'),
                    const Text('• Use Mark for review for uncertain answers.'),
                    const Text('• Official score is calculated after submit.'),
                    const Text('• Timer expiry auto-submits your attempt.'),
                    if (state.errorMessage != null) ...[
                      const SizedBox(height: 16),
                      Text(
                        state.errorMessage!,
                        style: const TextStyle(color: Color(0xFFB42318)),
                      ),
                    ],
                    if (state.isPremiumBlocked) ...[
                      const SizedBox(height: 8),
                      const Text(
                        'Upgrade your subscription to attempt this quiz.',
                      ),
                    ],
                    const SizedBox(height: 28),
                    FilledButton(
                      onPressed: state.isLoading ? null : _confirmStart,
                      child: Text(state.isLoading ? 'Starting…' : 'Start quiz'),
                    ),
                  ],
                ),
    ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: VmIconTile(
        icon: icon,
        size: 38,
        radius: 12,
        color: VmColors.brandSoft,
        foreground: VmColors.brand,
      ),
      title: Text(label),
      trailing: Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
    );
  }
}

class _ErrorBody extends StatelessWidget {
  const _ErrorBody({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 12),
            FilledButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ),
      ),
    );
  }
}
