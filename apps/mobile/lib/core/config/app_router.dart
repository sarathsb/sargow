import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/devices/devices_screen.dart';
import '../../features/mistakes/presentation/mistakes_screen.dart';
import '../../features/family/presentation/managed_children_screen.dart';
import '../../features/settings/data_settings_screen.dart';
import '../../features/offline/downloads_screen.dart';
import '../../features/offline/offline_quiz_screen.dart';
import '../../features/offline/saved_notes.dart';
import '../../features/ai/presentation/ai_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/account_deletion/presentation/delete_account_screen.dart';
import '../../features/auth/presentation/forgot_password_screen.dart';
import '../../features/blogs/presentation/blogs_screen.dart';
import '../../features/classes/presentation/classes_screen.dart';
import '../../features/family/application/roles_provider.dart';
import '../../features/guest/presentation/guest_quiz_screen.dart';
import '../../features/family/data/family_api.dart' show normalizeInviteCode;
import '../../features/family/presentation/family_screen.dart';
import '../../features/family/presentation/join_family_screen.dart';
import '../../features/teach_today/presentation/batch_detail_screen.dart';
import '../../features/homework/presentation/homework_list_screen.dart';
import '../../features/homework/presentation/homework_marking_screen.dart';
import '../../features/homework/presentation/homework_screen.dart';
import '../../features/teach_today/presentation/teach_today_screen.dart';
import '../../features/feed/presentation/feed_screen.dart';
import '../../features/home/presentation/home_dashboard_screen.dart';
import '../../features/home/presentation/home_shell.dart';
import '../../features/institute/presentation/institute_attendance_screen.dart';
import '../../features/institute/presentation/institute_exams_screen.dart';
import '../../features/institute/presentation/institute_fees_screen.dart';
import '../../features/institute/presentation/institute_hub_screen.dart';
import '../../features/institute/presentation/institute_inbox_screen.dart';
import '../../features/institute/presentation/institute_timetable_screen.dart';
import '../../features/institute/presentation/parent_portal_screen.dart';
import '../../features/parent/presentation/parent_home_screen.dart';
import '../../features/badges/presentation/badges_screen.dart';
import '../../features/written/presentation/written_screen.dart';
import '../../features/notification_prefs/presentation/notification_prefs_screen.dart';
import '../../features/leaderboard/presentation/leaderboard_screen.dart';
import '../../features/contests/presentation/league_screen.dart';
import '../../features/referrals/presentation/referrals_screen.dart';
import '../../features/certificates/presentation/certificates_screen.dart';
import '../../features/contests/presentation/battles_screen.dart';
import '../../features/learn/presentation/chapter_screen.dart';
import '../../features/habits/garden_screen.dart';
import '../../features/habits/study_room.dart';
import '../../features/learn/presentation/learn_screens.dart';
import '../../features/live/presentation/booking_screen.dart';
import '../../features/live/presentation/live_coming_soon.dart';
import '../../features/live/presentation/live_class_screen.dart';
import '../../features/live/presentation/teacher_profile_screen.dart';
import '../../features/live/presentation/teacher_studio_screen.dart';
import '../../features/me/presentation/me_screen.dart';
import '../../features/dictionary/dictionary_screen.dart';
import '../../features/arcade/arcade_more_screens.dart';
import '../../features/arcade/arcade_screens.dart';
import '../../features/tools/offline_tools.dart';
import '../../features/tools/online_tools.dart';
import '../../features/exam_prep/presentation/exam_prep_lists.dart';
import '../../features/exam_prep/presentation/exam_prep_screen.dart';
import '../../features/revision/presentation/challenge_screen.dart';
import '../../features/revision/presentation/marks_screen.dart';
import '../../features/revision/presentation/past_practice_screen.dart';
import '../../features/revision/presentation/revision_screens.dart';
import '../../features/mock_tests/presentation/mock_tests_screen.dart';
import '../../features/more/presentation/more_screens.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/care/eye_break_gate.dart';
import '../../features/diary/presentation/diary_screen.dart';
import '../../features/parent/presentation/privacy_screen.dart';
import '../../features/partner/presentation/partner_screen.dart';
import '../../features/onboarding/presentation/onboarding_screen.dart';
import '../../features/premium/presentation/payments_screen.dart';
import '../../features/premium/presentation/premium_screen.dart';
import '../../features/progress/presentation/progress_screen.dart';
import '../../features/quizzes/presentation/quiz_intro_screen.dart';
import '../../features/quizzes/presentation/quiz_player_screen.dart';
import '../../features/quizzes/presentation/quiz_result_screen.dart';
import '../../features/quizzes/presentation/quiz_review_screen.dart';
import '../../features/quizzes/presentation/quizzes_screen.dart';
import '../../features/study_material/presentation/material_detail_screen.dart';
import '../../features/study_material/presentation/study_material_screen.dart';
import '../../features/study_plan/data/study_plan_api.dart';
import '../../features/study_plan/presentation/exam_day_checklist_screen.dart';
import '../../features/study_plan/presentation/study_plan_chapters_screen.dart';
import '../../features/study_plan/presentation/study_plan_week_screen.dart';
import '../../features/study_plan/presentation/study_plan_screen.dart';
import '../../features/study_plan/presentation/study_plan_wizard_screen.dart';
import '../session/session_provider.dart';
import '../i18n/app_strings.dart';
import '../ui/splash.dart';

final _rootKey = GlobalKey<NavigatorState>();

final routerProvider = Provider<GoRouter>((ref) {
  final session = ref.watch(sessionProvider);

  return GoRouter(
    navigatorKey: _rootKey,
    initialLocation: '/home',
    refreshListenable: _SessionListenable(ref),
    redirect: (context, state) {
      final status = session.status;
      final loc = state.matchedLocation;
      // Signed-out screens: sign in and create an account.
      final loggingIn =
          loc == '/login' || loc == '/register' || loc == '/forgot-password';

      // Only well-formed invite codes are kept or followed; anything else
      // under /join goes home (or to login) so a bad link never strands anyone.
      final path = state.uri.path;
      final isJoin = path == '/join' || path.startsWith('/join/');
      String? joinCode;
      if (isJoin) {
        final segments = state.uri.pathSegments;
        joinCode = segments.length == 2
            ? normalizeInviteCode(segments[1])
            : null;
        if (joinCode == null) {
          return status == AppSessionStatus.unauthenticated
              ? '/login'
              : '/home';
        }
      }

      // An invite link must survive the cold-start session check, so keep its
      // code before the session is known and while signed out. Redirects can
      // run while the tree builds, so the write happens after the frame.
      if (joinCode != null &&
          status != AppSessionStatus.authenticated &&
          status != AppSessionStatus.demo) {
        Future.microtask(
          () => ref.read(pendingJoinCodeProvider.notifier).state = joinCode,
        );
      }

      // Hold invite links on a neutral screen until the session is known.
      if (status == AppSessionStatus.unknown) {
        return joinCode != null || loc == '/home' ? '/splash' : null;
      }

      if (status == AppSessionStatus.unauthenticated) {
        // The public daily set needs no account.
        return loggingIn || loc == '/try' ? null : '/login';
      }

      // The router is rebuilt on every session change and restarts at /home,
      // so a pending invite is resumed whenever a signed-in user lands on
      // /login or /home (the join screen clears it).
      if (loggingIn || loc == '/home') {
        final code = ref.read(pendingJoinCodeProvider);
        if (code != null) {
          return '/join/${Uri.encodeComponent(code)}';
        }
      }
      // Accounts that have not finished onboarding go there (an invite, handled
      // above, comes first).
      if (ref.read(onboardingNeededProvider) && (loggingIn || loc == '/home')) {
        return '/onboarding';
      }
      if (loggingIn) return '/home';
      // Authenticated users wait on the splash until their roles are known, so
      // a parent-only user never sees the student home flash by. After sign-in
      // rolesProvider reloads (isLoading with the stale pre-login value kept),
      // which must wait; a manual refresh (isRefreshing) must not bounce a
      // student off /home. A failed roles call counts as resolved: /home.
      final rolesState = ref.read(rolesProvider);
      final rolesPending =
          status == AppSessionStatus.authenticated &&
          rolesState.isLoading &&
          !rolesState.isRefreshing;
      if (loc == '/home' && rolesPending) return '/splash';
      final onSplash = loc == '/splash' && joinCode == null;
      if (onSplash && rolesPending) return null;
      if (loc == '/home' || onSplash) {
        // A parent or teacher who is not also a student lands on their own
        // home; everyone else (and a failed roles call) gets /home. Derived
        // from the roles payload itself: effectiveRoleProvider can still hold
        // its pre-load value while a roles listener fires.
        final roles = rolesState.valueOrNull;
        final role = roles == null
            ? null
            : resolveActiveRole(
                ref.read(activeRoleProvider),
                roles.availableRoles,
              );
        if (roles != null && role != null && role != AppRole.student) {
          return roles.homeRouteFor(role);
        }
        if (onSplash) return '/home';
      }
      // A role that is gone (link revoked, membership ended) must not leave the
      // user stranded on its home: once roles have settled, send them to /home.
      if (status == AppSessionStatus.authenticated && !rolesState.isLoading) {
        final roles = rolesState.valueOrNull;
        if (roles != null) {
          final available = roles.availableRoles;
          final onParent = loc == '/parent' || loc.startsWith('/parent/');
          final onTeach =
              loc == '/teach-today' || loc.startsWith('/teach-today/');
          if ((onParent && !available.contains(AppRole.parent)) ||
              (onTeach && !available.contains(AppRole.teacher))) {
            return '/home';
          }
        }
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        // Waiting for roles after the intro: the finished picture, no replay.
        builder: (context, state) => Consumer(
          builder: (context, ref, _) => VmSplash(
            tagline: ref.watch(appStringsProvider).tagline,
            animate: false,
            busy: true,
          ),
        ),
      ),
      GoRoute(
        path: '/try',
        builder: (context, state) => const GuestQuizScreen(),
      ),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(
        path: '/devices',
        builder: (context, state) => const DevicesScreen(),
      ),
      GoRoute(
        path: '/delete-account',
        builder: (context, state) => const DeleteAccountScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (context, state) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: '/partner',
        builder: (context, state) => const PartnerScreen(),
      ),
      GoRoute(path: '/diary', builder: (context, state) => const DiaryScreen()),
      GoRoute(
        path: '/garden',
        builder: (context, state) => const GardenScreen(),
      ),
      GoRoute(
        path: '/room',
        builder: (context, state) => const StudyRoomScreen(),
      ),
      GoRoute(
        path: '/parent/privacy/:childId',
        builder: (context, state) =>
            PrivacyScreen(childId: state.pathParameters['childId']!),
      ),
      GoRoute(
        path: '/register',
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/family',
        builder: (context, state) => const FamilyScreen(),
      ),
      GoRoute(
        path: '/family/children',
        builder: (context, state) => const ManagedChildrenScreen(),
      ),
      GoRoute(
        path: '/join/:code',
        builder: (context, state) =>
            JoinFamilyScreen(code: state.pathParameters['code']!),
      ),
      GoRoute(
        path: '/parent',
        builder: (context, state) => const ParentHomeScreen(),
        routes: [
          GoRoute(
            path: 'child/:id',
            builder: (context, state) =>
                ParentHomeScreen(initialChildId: state.pathParameters['id']),
          ),
        ],
      ),
      GoRoute(
        path: '/teach-today',
        builder: (context, state) => const TeachTodayScreen(),
        routes: [
          GoRoute(
            path: ':orgId/batch/:batchId',
            builder: (context, state) => BatchDetailScreen(
              orgId: state.pathParameters['orgId']!,
              batchId: state.pathParameters['batchId']!,
            ),
          ),
          GoRoute(
            path: ':orgId/homework/:id',
            builder: (context, state) => HomeworkMarkingScreen(
              orgId: state.pathParameters['orgId']!,
              id: state.pathParameters['id']!,
            ),
          ),
        ],
      ),
      GoRoute(path: '/blogs', builder: (context, state) => const BlogsScreen()),
      GoRoute(
        path: '/bookmarks',
        builder: (context, state) => const BookmarksScreen(),
      ),
      GoRoute(
        path: '/mistakes',
        builder: (context, state) => const MistakesScreen(),
      ),
      GoRoute(
        path: '/daily-five',
        builder: (context, state) => const MistakesScreen(dailyOnly: true),
      ),
      GoRoute(
        path: '/saved-notes',
        builder: (context, state) => const SavedNotesScreen(),
      ),
      GoRoute(
        path: '/downloads',
        builder: (context, state) => const DownloadsScreen(),
        routes: [
          GoRoute(
            path: 'quiz/:packId',
            builder: (context, state) =>
                OfflineQuizScreen(packId: state.pathParameters['packId']!),
          ),
        ],
      ),
      GoRoute(
        path: '/exam-prep',
        builder: (context, state) => const ExamPrepScreen(),
      ),
      GoRoute(
        path: '/exam-papers',
        builder: (context, state) => const ExamPapersScreen(),
      ),
      GoRoute(
        path: '/most-asked',
        builder: (context, state) => const MostAskedScreen(),
      ),
      GoRoute(
        path: '/exam-dates',
        builder: (context, state) => const ExamDatesScreen(),
      ),
      GoRoute(
        path: '/target',
        builder: (context, state) => const TargetScreen(),
      ),
      GoRoute(
        path: '/arcade',
        builder: (context, state) => const ArcadeScreen(),
      ),
      GoRoute(
        path: '/arcade/path',
        builder: (context, state) => const PathScreen(),
      ),
      GoRoute(
        path: '/arcade/knot',
        builder: (context, state) => const KnotScreen(),
      ),
      GoRoute(
        path: '/arcade/race',
        builder: (context, state) => const RaceScreen(),
      ),
      GoRoute(
        path: '/arcade/pairs',
        builder: (context, state) => const PairsScreen(),
      ),
      GoRoute(
        path: '/arcade/spell',
        builder: (context, state) => const SpellScreen(),
      ),
      GoRoute(
        path: '/arcade/balloons',
        builder: (context, state) => const BalloonScreen(),
      ),
      GoRoute(path: '/tools', builder: (context, state) => const ToolsScreen()),
      GoRoute(
        path: '/tools/word',
        builder: (context, state) => const WordScreen(),
      ),
      GoRoute(
        path: '/tools/elements',
        builder: (context, state) => const ElementsScreen(),
      ),
      GoRoute(
        path: '/tools/formulas',
        builder: (context, state) => const FormulasScreen(),
      ),
      GoRoute(
        path: '/tools/units',
        builder: (context, state) => const UnitsScreen(),
      ),
      GoRoute(
        path: '/tools/percentage',
        builder: (context, state) => const PercentageScreen(),
      ),
      GoRoute(
        path: '/tools/age',
        builder: (context, state) => const AgeScreen(),
      ),
      GoRoute(
        path: '/tools/drill',
        builder: (context, state) => const DrillScreen(),
      ),
      GoRoute(
        path: '/tools/on-this-day',
        builder: (context, state) => const OnThisDayScreen(),
      ),
      GoRoute(
        path: '/tools/compounds',
        builder: (context, state) => const CompoundScreen(),
      ),
      GoRoute(
        path: '/tools/picture',
        builder: (context, state) => const PictureScreen(),
      ),
      GoRoute(
        path: '/tools/books',
        builder: (context, state) => const BooksScreen(),
      ),
      GoRoute(
        path: '/dictionary',
        builder: (context, state) => const DictionaryScreen(),
      ),
      GoRoute(
        path: '/revision',
        builder: (context, state) => const RevisionScreen(),
      ),
      GoRoute(
        path: '/past-practice',
        builder: (context, state) => const PastPracticeScreen(),
      ),
      GoRoute(
        path: '/challenge',
        builder: (context, state) => const ChallengeScreen(),
      ),
      GoRoute(path: '/marks', builder: (context, state) => const MarksScreen()),
      GoRoute(
        path: '/planner',
        builder: (context, state) => const PlannerScreen(),
      ),
      GoRoute(
        path: '/study-plan',
        builder: (context, state) => const StudyPlanScreen(),
        routes: [
          GoRoute(
            path: 'new',
            builder: (context, state) => const StudyPlanWizardScreen(),
          ),
          GoRoute(
            path: 'exam-day',
            builder: (context, state) => const ExamDayChecklistScreen(),
          ),
          GoRoute(
            path: 'chapters',
            builder: (context, state) => const StudyPlanChaptersScreen(),
          ),
          GoRoute(
            path: 'week',
            builder: (context, state) => const StudyPlanWeekScreen(),
          ),
          GoRoute(
            path: 'edit',
            builder: (context, state) => StudyPlanWizardScreen(
              existing: state.extra is StudyPlan
                  ? state.extra as StudyPlan
                  : null,
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/leaderboard',
        builder: (context, state) => const LeaderboardScreen(),
      ),
      GoRoute(
        path: '/certificates',
        builder: (context, state) => const CertificatesScreen(),
      ),
      GoRoute(
        path: '/invite',
        builder: (context, state) => const ReferralsScreen(),
      ),
      GoRoute(
        path: '/league',
        builder: (context, state) => const LeagueScreen(),
      ),
      GoRoute(
        path: '/battles',
        builder: (context, state) => const BattlesScreen(),
      ),
      GoRoute(
        path: '/badges',
        builder: (context, state) => const BadgesScreen(),
      ),
      GoRoute(
        path: '/written/:id',
        builder: (context, state) =>
            WrittenScreen(questionId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) => const NotificationsScreen(),
      ),
      GoRoute(path: '/profile', redirect: (context, state) => '/me'),
      GoRoute(path: '/feed', builder: (context, state) => const FeedScreen()),
      GoRoute(
        path: '/ai',
        builder: (context, state) => AiScreen(
          trackSlug: state.uri.queryParameters['slug'],
          topicId: state.uri.queryParameters['topicId'],
        ),
      ),
      GoRoute(
        path: '/teach',
        builder: (context, state) =>
            const LiveGate(child: TeacherStudioScreen()),
      ),
      GoRoute(
        path: '/mock',
        builder: (context, state) => const MockTestsScreen(),
      ),
      GoRoute(
        path: '/progress',
        builder: (context, state) => const ProgressScreen(),
      ),
      GoRoute(
        path: '/chapter/:trackSlug/:topicId',
        builder: (context, state) => EyeBreakGate(
          child: ChapterScreen(
            trackSlug: state.pathParameters['trackSlug']!,
            topicId: state.pathParameters['topicId']!,
          ),
        ),
      ),
      GoRoute(
        path: '/settings',
        builder: (context, state) => const SettingsScreen(),
      ),
      GoRoute(
        path: '/settings/data',
        builder: (context, state) => const DataSettingsScreen(),
      ),
      GoRoute(
        path: '/settings/notifications',
        builder: (context, state) => const NotificationPrefsScreen(),
      ),
      GoRoute(
        path: '/search',
        builder: (context, state) => const SearchScreen(),
      ),
      GoRoute(
        path: '/premium',
        builder: (context, state) => const PremiumScreen(),
      ),
      GoRoute(
        path: '/premium/payments',
        builder: (context, state) => const PaymentsScreen(),
      ),
      GoRoute(
        path: '/study',
        builder: (context, state) => const StudyMaterialScreen(isHome: false),
      ),
      GoRoute(
        path: '/materials/:id',
        builder: (context, state) =>
            MaterialDetailScreen(materialId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/mock-test/:mockId',
        builder: (context, state) => QuizIntroScreen(
          quizId: state.pathParameters['mockId']!,
          isMock: true,
        ),
        routes: [
          GoRoute(
            path: 'play',
            builder: (context, state) =>
                QuizPlayerScreen(quizId: state.pathParameters['mockId']!),
          ),
          GoRoute(
            path: 'result',
            builder: (context, state) =>
                QuizResultScreen(quizId: state.pathParameters['mockId']!),
          ),
          GoRoute(
            path: 'review',
            builder: (context, state) =>
                QuizReviewScreen(quizId: state.pathParameters['mockId']!),
          ),
        ],
      ),
      // Quiz screens sit above the tab shell: they are opened from chapters,
      // exams and the daily list, and pushing a tab route from a page above the
      // shell builds the shell twice (duplicate GlobalKey).
      GoRoute(
        path: '/quiz/:quizId',
        builder: (context, state) =>
            QuizIntroScreen(quizId: state.pathParameters['quizId']!),
        routes: [
          GoRoute(
            path: 'play',
            builder: (context, state) =>
                QuizPlayerScreen(quizId: state.pathParameters['quizId']!),
          ),
          GoRoute(
            path: 'result',
            builder: (context, state) =>
                QuizResultScreen(quizId: state.pathParameters['quizId']!),
          ),
          GoRoute(
            path: 'review',
            builder: (context, state) =>
                QuizReviewScreen(quizId: state.pathParameters['quizId']!),
          ),
        ],
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return HomeShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/home',
                builder: (context, state) => const HomeDashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/learn',
                builder: (context, state) => const LearnScreen(),
                routes: [
                  GoRoute(
                    path: 'level/:code',
                    builder: (context, state) =>
                        LevelScreen(code: state.pathParameters['code']!),
                  ),
                  GoRoute(
                    path: 'track/:slug',
                    builder: (context, state) => TrackScreen(
                      slug: state.pathParameters['slug']!,
                      title: state.uri.queryParameters['title'],
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/quiz',
                builder: (context, state) => const QuizzesScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/classes',
                builder: (context, state) => const ClassesScreen(),
                routes: [
                  GoRoute(
                    path: 'live/:id',
                    builder: (context, state) =>
                        LiveClassScreen(id: state.pathParameters['id']!),
                  ),
                  GoRoute(
                    path: 'teacher/:id',
                    builder: (context, state) =>
                        TeacherProfileScreen(id: state.pathParameters['id']!),
                  ),
                  GoRoute(
                    path: 'booking/:id',
                    builder: (context, state) =>
                        BookingScreen(id: state.pathParameters['id']!),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/me',
                builder: (context, state) => const MeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/institute',
                builder: (context, state) => const InstituteHubScreen(),
                routes: [
                  GoRoute(
                    path: 'fees',
                    builder: (context, state) => const InstituteFeesScreen(),
                  ),
                  GoRoute(
                    path: 'attendance',
                    builder: (context, state) =>
                        const InstituteAttendanceScreen(),
                  ),
                  GoRoute(
                    path: 'exams',
                    builder: (context, state) => const InstituteExamsScreen(),
                  ),
                  GoRoute(
                    path: 'inbox',
                    builder: (context, state) => const InstituteInboxScreen(),
                  ),
                  GoRoute(
                    path: 'timetable',
                    builder: (context, state) =>
                        const InstituteTimetableScreen(),
                  ),
                  GoRoute(
                    path: 'parent',
                    builder: (context, state) => const ParentPortalScreen(),
                  ),
                  GoRoute(
                    path: 'homework',
                    builder: (context, state) => const HomeworkListScreen(),
                    routes: [
                      GoRoute(
                        path: ':orgId/:id',
                        builder: (context, state) => HomeworkScreen(
                          orgId: state.pathParameters['orgId']!,
                          id: state.pathParameters['id']!,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  );
});

class _SessionListenable extends ChangeNotifier {
  _SessionListenable(this.ref) {
    ref.listen<AppSession>(sessionProvider, (_, next) {
      notifyListeners();
    });
    // Re-run the redirect once roles load or the chosen role changes.
    ref.listen<AppRole?>(effectiveRoleProvider, (_, next) {
      notifyListeners();
    });
    ref.listen<bool>(onboardingNeededProvider, (_, next) {
      notifyListeners();
    });
    ref.listen(rolesProvider, (_, next) {
      notifyListeners();
    });
  }
  final Ref ref;
}
