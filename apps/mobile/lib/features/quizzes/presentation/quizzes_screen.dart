import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/ads/ads.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../learn/data/learn_repository.dart';
import '../application/quiz_session_notifier.dart';
import '../data/quiz_models.dart';
import 'widgets/quiz_widgets.dart';

/// Every published platform quiz, newest first.
final allQuizzesProvider = FutureProvider.autoDispose<List<Map<String, dynamic>>>(
  (ref) => ref.watch(learnRepositoryProvider).allQuizzes(),
);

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
    final s = ref.watch(appStringsProvider);
    final quizzes = ref.watch(allQuizzesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Practice')),
      body: RefreshIndicator(
        onRefresh: () async {
          if (session.isDemo) return;
          ref.invalidate(allQuizzesProvider);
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
              VmActionTile(
                icon: Icons.today_outlined,
                title: s.t('No daily quiz today', 'ഇന്ന് ഡെയ്‌ലി ക്വിസ് ഇല്ല'),
                subtitle: s.t('Tap to check again', 'വീണ്ടും നോക്കാൻ ടാപ്പ് ചെയ്യുക'),
                onTap: () => ref.read(quizSessionProvider.notifier).loadDailyIntro(),
              )
            else
              VmReveal(
                index: 1,
                child: VmCard(
                gradient: VmColors.heroGradient,
                borderColor: null,
                radius: 28,
                shadow: VmShadows.glow,
                padding: const EdgeInsets.all(22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.bolt_rounded,
                            color: VmColors.cyan, size: 20),
                        const SizedBox(width: 4),
                        Flexible(child: Text(
                          s.t('Daily quiz', 'ഇന്നത്തെ ക്വിസ്'),
                          style: const TextStyle(
                            color: VmColors.cyan,
                            fontWeight: FontWeight.w800,
                            fontSize: 13,
                          ),
                        )),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      quiz.title,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        height: 1.25,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      quiz.description ??
                          'Practice today’s questions and track your accuracy.',
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.82),
                        height: 1.4,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        _HeroChip('${quiz.questionCount ?? '—'} Qs'),
                        _HeroChip(
                          quiz.durationSec == null
                              ? 'No limit'
                              : formatDuration(quiz.durationSec),
                        ),
                        _HeroChip('${quiz.totalMarks ?? '—'} marks'),
                      ],
                    ),
                    const SizedBox(height: 18),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: VmColors.cyan,
                          foregroundColor: VmColors.navy,
                        ),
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
              ),
            if (!session.isDemo) ...[
              const SizedBox(height: 22),
              Text(s.t('All quizzes', 'എല്ലാ ക്വിസുകളും'), style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 10),
              ...quizzes.when(
                loading: () => [const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))],
                error: (e, _) => [
                  AsyncStateView(
                    loading: false,
                    error: s.t('Could not load quizzes.', 'ക്വിസുകൾ ലോഡ് ചെയ്യാനായില്ല.'),
                    onRetry: () => ref.invalidate(allQuizzesProvider),
                    child: const SizedBox.shrink(),
                  ),
                ],
                data: (rows) => rows.isEmpty
                    ? [Text(s.t('New quizzes will show here.', 'പുതിയ ക്വിസുകൾ ഇവിടെ കാണാം.'))]
                    : [
                        for (final q in rows)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: VmActionTile(
                              icon: q['isPremium'] == true ? Icons.workspace_premium_outlined : Icons.quiz_outlined,
                              title: vmLocalized(q['title'], ml: s.ml),
                              subtitle: [
                                if (q['exam'] is Map) vmLocalized((q['exam'] as Map)['name'], ml: s.ml),
                                s.t('${(q['_count'] as Map?)?['questions'] ?? '—'} questions', '${(q['_count'] as Map?)?['questions'] ?? '—'} ചോദ്യങ്ങൾ'),
                              ].join(' · '),
                              onTap: () => context.push('/quiz/${q['id']}'),
                            ),
                          ),
                      ],
              ),
            ],
            const AdBanner(AdKeys.practiceBanner),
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

class _HeroChip extends StatelessWidget {
  const _HeroChip(this.label);
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
