import '../../../core/ui/notebook.dart';
import '../../../core/i18n/app_strings.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../application/quiz_session_notifier.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/vm_widgets.dart';
import 'widgets/quiz_widgets.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/toast.dart';
import '../../offline/downloads_screen.dart';
import '../../../core/ui/loading.dart';

class QuizIntroScreen extends ConsumerStatefulWidget {
  const QuizIntroScreen({super.key, required this.quizId, this.isMock = false});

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
      if (current.quiz?.id == widget.quizId && active.contains(current.phase)) {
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

  bool _savingOffline = false;

  Future<void> _saveOffline() async {
    setState(() => _savingOffline = true);
    String message;
    var ok = true;
    try {
      message = await downloadQuizForOffline(ref, widget.quizId);
    } catch (e) {
      ok = false;
      message = e.toString();
    }
    if (!mounted) return;
    setState(() => _savingOffline = false);
    VmToast.show(
      context,
      message,
      type: ok ? VmToastType.success : VmToastType.error,
    );
  }

  Future<void> _start() async {
    final started = await ref.read(quizSessionProvider.notifier).startAttempt();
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
    final s = ref.watch(appStringsProvider);
    final quiz = state.quiz;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.isMock
              ? s.t('Mock test', 'മോക്ക് ടെസ്റ്റ്')
              : s.t('Quiz', 'ക്വിസ്'),
        ),
      ),
      body: state.isLoading && quiz == null
          ? const VmLoading(shape: VmLoadingShape.detail)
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
                  child: VmNotebookCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          quiz.title,
                          style: Theme.of(context).textTheme.headlineSmall,
                        ),
                        if (quiz.description?.isNotEmpty == true) ...[
                          const SizedBox(height: 8),
                          Text(
                            quiz.description!,
                            style: TextStyle(
                              color: VmColors.inkSoft,
                              height: 1.45,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                VmReveal(
                  index: 1,
                  child: IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(
                          child: _Fact(
                            value: '${quiz.questionCount ?? '—'}',
                            label: s.t('Questions', 'ചോദ്യങ്ങൾ'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _Fact(
                            value: quiz.durationSec == null
                                ? '∞'
                                : formatDuration(quiz.durationSec),
                            label: quiz.durationSec == null
                                ? s.t('No time limit', 'സമയപരിധി ഇല്ല')
                                : s.t('Time', 'സമയം'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _Fact(
                            value: '${quiz.totalMarks ?? '—'}',
                            label: s.t('Marks', 'മാർക്ക്'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                VmReveal(
                  index: 2,
                  child: Text(
                    widget.isMock
                        ? s.t(
                            'Exam style: answers are shown after you submit. When time ends, it submits itself.',
                            'പരീക്ഷാ രീതി: സമർപ്പിച്ച ശേഷം ഉത്തരങ്ങൾ കാണാം. സമയം തീർന്നാൽ തനിയെ സമർപ്പിക്കും.',
                          )
                        : s.t(
                            'Pick an answer and press Check to see if you are right. A checked answer cannot be changed.',
                            'ഉത്തരം തിരഞ്ഞെടുത്ത് പരിശോധിക്കുക അമർത്തുക. പരിശോധിച്ച ഉത്തരം മാറ്റാനാവില്ല.',
                          ),
                    style: TextStyle(color: VmColors.muted, height: 1.5),
                  ),
                ),
                if (!widget.isMock &&
                    !quiz.isDaily &&
                    !ref.watch(sessionProvider).isDemo) ...[
                  const SizedBox(height: 16),
                  OutlinedButton.icon(
                    key: const ValueKey('quiz-save-offline'),
                    onPressed: _savingOffline ? null : _saveOffline,
                    icon: const Icon(Icons.download_for_offline_outlined),
                    label: Text(
                      s.t('Save for offline', 'ഓഫ്‌ലൈനായി സേവ് ചെയ്യുക'),
                    ),
                  ),
                ],
                if (state.errorMessage != null) ...[
                  const SizedBox(height: 16),
                  Text(
                    state.errorMessage!,
                    style: TextStyle(color: VmColors.danger),
                  ),
                ],
                if (state.isPremiumBlocked) ...[
                  const SizedBox(height: 8),
                  OutlinedButton(
                    onPressed: () => context.push('/premium'),
                    child: Text(s.t('See Premium', 'പ്രീമിയം കാണുക')),
                  ),
                ],
              ],
            ),
      bottomNavigationBar: quiz == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                child: FilledButton(
                  onPressed: state.isLoading ? null : _start,
                  child: Text(
                    state.isLoading
                        ? s.t('Starting…', 'തുടങ്ങുന്നു…')
                        : s.t('Start', 'തുടങ്ങുക'),
                  ),
                ),
              ),
            ),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact({required this.value, required this.label});
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return VmCard(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 14),
      child: Column(
        children: [
          FittedBox(
            child: Text(
              value,
              style: TextStyle(
                color: VmColors.ink,
                fontSize: 22,
                fontWeight: FontWeight.w600,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(color: VmColors.muted, fontSize: 12),
          ),
        ],
      ),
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
