import 'package:flutter/cupertino.dart' show CupertinoIcons;
import '../../../core/ui/notebook.dart';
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
final allQuizzesProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>(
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
      appBar: AppBar(title: Text(s.t('Practice', 'പരിശീലനം'))),
      body: RefreshIndicator(
        onRefresh: () async {
          if (session.isDemo) return;
          ref.invalidate(allQuizzesProvider);
          await ref.read(quizSessionProvider.notifier).loadDailyIntro();
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
          children: [
            if (session.isDemo) const DemoBanner(),
            if (!session.isDemo && state.isLoading && quiz == null)
              const VmSkeleton(height: 188, radius: 18)
            else if (quiz == null)
              VmActionTile(
                icon: CupertinoIcons.calendar_today,
                title: s.t('No daily quiz today', 'ഇന്ന് ഡെയ്‌ലി ക്വിസ് ഇല്ല'),
                subtitle: s.t(
                  'Tap to check again',
                  'വീണ്ടും നോക്കാൻ ടാപ്പ് ചെയ്യുക',
                ),
                onTap: () =>
                    ref.read(quizSessionProvider.notifier).loadDailyIntro(),
              )
            else
              VmReveal(
                child: VmNotebookCard(
                  onTap: session.isDemo
                      ? null
                      : () => context.push('/quiz/${quiz.id}'),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.t('Today', 'ഇന്ന്'),
                        style: TextStyle(color: VmColors.muted, fontSize: 13),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        quiz.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      VmPenMark(
                        VmMark.underline,
                        color: VmColors.brand,
                        width: 120,
                        height: 12,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        [
                          s.t(
                            '${quiz.questionCount ?? '—'} questions',
                            '${quiz.questionCount ?? '—'} ചോദ്യങ്ങൾ',
                          ),
                          quiz.durationSec == null
                              ? s.t('no time limit', 'സമയപരിധി ഇല്ല')
                              : formatDuration(quiz.durationSec),
                        ].join(' · '),
                        style: TextStyle(color: VmColors.inkSoft),
                      ),
                      const SizedBox(height: 14),
                      Text(
                        session.isDemo
                            ? s.t(
                                'Sign in to attempt live quizzes',
                                'ക്വിസ് എഴുതാൻ സൈൻ ഇൻ ചെയ്യുക',
                              )
                            : s.t('Open', 'തുറക്കുക'),
                        style: TextStyle(
                          color: VmColors.brand,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            if (!session.isDemo) ...[
              const SizedBox(height: 24),
              Text(
                s.t('All quizzes', 'എല്ലാ ക്വിസുകളും'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 10),
              ...quizzes.when(
                loading: () => [
                  for (var i = 0; i < 3; i++)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 10),
                      child: VmSkeleton(height: 72, radius: 14),
                    ),
                ],
                error: (e, _) => [
                  AsyncStateView(
                    loading: false,
                    error: s.t(
                      'Could not load quizzes.',
                      'ക്വിസുകൾ ലോഡ് ചെയ്യാനായില്ല.',
                    ),
                    onRetry: () => ref.invalidate(allQuizzesProvider),
                    child: const SizedBox.shrink(),
                  ),
                ],
                data: (rows) => rows.isEmpty
                    ? [
                        Text(
                          s.t(
                            'New quizzes will show here.',
                            'പുതിയ ക്വിസുകൾ ഇവിടെ കാണാം.',
                          ),
                        ),
                      ]
                    : [
                        for (final (i, q) in rows.indexed)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: VmReveal(
                              index: i,
                              child: VmActionTile(
                                icon: q['isPremium'] == true
                                    ? CupertinoIcons.star_circle
                                    : CupertinoIcons.question_circle,
                                title: vmLocalized(q['title'], ml: s.ml),
                                subtitle: [
                                  if (q['exam'] is Map)
                                    vmLocalized(
                                      (q['exam'] as Map)['name'],
                                      ml: s.ml,
                                    ),
                                  s.t(
                                    '${(q['_count'] as Map?)?['questions'] ?? '—'} questions',
                                    '${(q['_count'] as Map?)?['questions'] ?? '—'} ചോദ്യങ്ങൾ',
                                  ),
                                ].join(' · '),
                                onTap: () => context.push('/quiz/${q['id']}'),
                              ),
                            ),
                          ),
                      ],
              ),
            ],
            const AdBanner(AdKeys.practiceBanner),
            const SizedBox(height: 24),
            Text(
              s.t('More practice', 'കൂടുതൽ പരിശീലനം'),
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.arrow_counterclockwise,
              title: s.t('Mistake book', 'തെറ്റുകളുടെ പുസ്തകം'),
              subtitle: s.t(
                'Retry what you got wrong',
                'തെറ്റിയവ വീണ്ടും ചെയ്യുക',
              ),
              onTap: () => context.push('/mistakes'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.square_list,
              title: s.t('Mock tests', 'മോക്ക് ടെസ്റ്റുകൾ'),
              subtitle: s.t(
                'Full-length timed tests',
                'സമയബന്ധിത മുഴുവൻ പരീക്ഷകൾ',
              ),
              onTap: () => context.push('/mock'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.rosette,
              title: s.t('Leaderboard', 'ലീഡർബോർഡ്'),
              subtitle: s.t('See how you rank', 'നിങ്ങളുടെ റാങ്ക്'),
              onTap: () => context.push('/leaderboard'),
            ),
          ],
        ),
      ),
    );
  }
}
