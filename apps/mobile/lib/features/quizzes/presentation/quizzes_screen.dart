import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../application/quiz_session_notifier.dart';
import '../data/quiz_models.dart';
import 'widgets/quiz_widgets.dart';

class QuizzesScreen extends ConsumerStatefulWidget {
  const QuizzesScreen({super.key});

  @override
  ConsumerState<QuizzesScreen> createState() => _QuizzesScreenState();
}

class _QuizzesScreenState extends ConsumerState<QuizzesScreen> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      if (ref.read(sessionProvider).isDemo) return;
      // This tab is also built when a quiz opened elsewhere moves into its
      // branch; loading here would wipe that running attempt.
      if (ref.read(quizSessionProvider).phase != QuizPlayerPhase.idle) return;
      ref.read(quizSessionProvider.notifier).loadDailyIntro();
    });
  }

  QuizSummary get _demoQuiz {
    final d = PresentationData.dailyQuiz;
    return QuizSummary(
      id: d['id'] as String,
      title: d['title'] as String,
      description: d['description'] as String,
      durationSec: d['durationSec'] as int,
      totalMarks: d['totalMarks'] as int,
      questionCount: d['questionCount'] as int,
      isPremium: d['isPremium'] as bool,
      isDaily: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final state = ref.watch(quizSessionProvider);
    final quiz = session.isDemo ? _demoQuiz : state.quiz;

    return Scaffold(
      appBar: AppBar(title: const Text('Practice')),
      body: RefreshIndicator(
        onRefresh: () async {
          if (session.isDemo) return;
          await ref.read(quizSessionProvider.notifier).loadDailyIntro();
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (session.isDemo) const DemoBanner(),
            Text(
              'Warm up. Score. Improve.',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 6),
            Text(
              'Daily and topic practice with server-side scoring.',
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            const SizedBox(height: 20),
            if (!session.isDemo && state.isLoading && quiz == null)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 48),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (quiz == null)
              AsyncStateView(
                loading: false,
                error: state.errorMessage ?? 'No daily quiz available.',
                onRetry: () =>
                    ref.read(quizSessionProvider.notifier).loadDailyIntro(),
                child: const SizedBox.shrink(),
              )
            else
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: VmColors.line),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      quiz.title,
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                            color: VmColors.brandDeep,
                          ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      quiz.description ??
                          'Practice today’s questions and track your accuracy.',
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        VmChip('${quiz.questionCount ?? '—'} Qs'),
                        VmChip(
                          quiz.durationSec == null
                              ? 'No limit'
                              : formatDuration(quiz.durationSec),
                        ),
                        VmChip('${quiz.totalMarks ?? '—'} marks'),
                      ],
                    ),
                    const SizedBox(height: 18),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: session.isDemo
                            ? null
                            : () => context.push('/quiz/${quiz.id}'),
                        child: Text(
                          session.isDemo
                              ? 'Sign in to attempt live quizzes'
                              : 'Open instructions',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 14),
            VmActionTile(
              icon: Icons.assignment_outlined,
              title: 'Mock tests',
              subtitle: 'Full-length timed tests',
              onTap: () => context.push('/mock'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: Icons.emoji_events_outlined,
              title: 'Leaderboard',
              subtitle: 'See how you rank',
              onTap: () => context.push('/leaderboard'),
            ),
          ],
        ),
      ),
    );
  }
}
