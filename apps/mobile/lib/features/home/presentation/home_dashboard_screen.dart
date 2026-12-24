import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'home_banners.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../progress/data/coach_api.dart';
import '../../progress/presentation/coach_cards.dart';
import '../../../core/catalog/education_catalog.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/loading.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/notebook.dart';
import '../../family/presentation/role_widgets.dart';
import '../../countdown/exam_countdown.dart';
import '../../study_plan/presentation/study_plan_screen.dart';
import '../../mistakes/presentation/daily_five_card.dart';
import '../../learn/presentation/fix_chapter_sheet.dart';
import '../../learn/data/learn_repository.dart';
import '../../today/application/today_provider.dart';
import '../../today/presentation/today_card.dart';
import '../../habits/habit_tiles.dart';
import '../../partner/presentation/partner_card.dart';
import '../../gk/fact_of_the_day.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../notifications/data/realtime.dart';
import '../../../core/ads/ads.dart';

class HomeDashboardScreen extends ConsumerStatefulWidget {
  const HomeDashboardScreen({super.key});

  @override
  ConsumerState<HomeDashboardScreen> createState() =>
      _HomeDashboardScreenState();
}

class _HomeDashboardScreenState extends ConsumerState<HomeDashboardScreen> {
  Map<String, dynamic>? _data;
  bool _loading = true;
  String? _error;
  int _unread = 0;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    ref.invalidate(todayProvider);
    ref.invalidate(coachProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _data = demoRepository.homeDashboard();
        _unread = PresentationData.notifications
            .where((n) => n['unread'] == true)
            .length;
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/home');
      final repo = ref.read(notificationsRepositoryProvider);
      await repo.ensureDeviceRegistered();
      final unread = await repo.unreadCount();
      if (!mounted) return;
      setState(() {
        _data = Map<String, dynamic>.from(res['data'] as Map? ?? {});
        _unread = unread;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = ref.read(appStringsProvider).t(
              'Unable to load your home page. Pull to retry.',
              'ഹോം പേജ് ലോഡ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
            );
        _loading = false;
      });
    }
  }

  /// A new notification arrived over the socket: refresh the bell only.
  Future<void> _refreshUnread() async {
    try {
      final unread = await ref.read(notificationsRepositoryProvider).unreadCount();
      if (mounted) setState(() => _unread = unread);
    } catch (_) {
      // The next pull to refresh gets it.
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(notificationTickProvider, (previous, next) {
      if (next > (previous ?? 0)) _refreshUnread();
    });
    final session = ref.watch(sessionProvider);
    final s = ref.watch(appStringsProvider);
    final chapter = ref.watch(lastChapterProvider);
    final last = ref.watch(lastItemProvider) ??
        (chapter == null ? null : LastItem.fromChapter(chapter));
    final learner = _data?['learner'] as Map?;
    final daily = _data?['dailyQuiz'];
    final weak = (_data?['weakTopics'] as List?) ?? const [];
    final name = learner?['displayName']?.toString() ?? s.t('Learner', 'പഠിതാവ്');

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          // A reload keeps the page: skeleton and error are for the first load.
          child: AsyncStateView(
            loading: _loading && _data == null,
            error: _data == null ? _error : null,
            onRetry: _load,
            shape: VmLoadingShape.home,
            // Not a lazy list: it would throw away the cards above the fold and
            // load them again (with a flicker) on the way back up.
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 88),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                if (session.isDemo) const DemoBanner(),
                const LimitedModeBanner(),
                if (!session.isDemo) ...[
                  const _Grow(child: TodayCard()),
                  const SizedBox(height: 14),
                  const _Grow(child: PartnerCard()),
                  const SizedBox(height: 14),
                  const HabitTiles(),
                  const SizedBox(height: 14),
                ],
                VmReveal(child: _Header(name: name, unread: _unread, onReturn: _load)),
                const SizedBox(height: 14),
                VmReveal(index: 1, child: _SearchBar(hint: s.t('Notes, teachers, exams…', 'നോട്ടുകൾ, അധ്യാപകർ, പരീക്ഷകൾ…'))),
                const _Grow(child: HomeBanners()),
                if (last != null) ...[
                  const SizedBox(height: 14),
                  VmReveal(index: 2, child: _ContinueCard(last: last)),
                ],
                const DailyFiveCard(),
                const SizedBox(height: 12),
                const ExamCountdownCard(),
                const SizedBox(height: 12),
                const StudyPlanCard(),
                const SizedBox(height: 18),
                _SectionTitle(
                  s.t('Explore', 'പര്യവേക്ഷണം'),
                  action: s.t('See all', 'എല്ലാം'),
                  onAction: () => context.go('/learn'),
                ),
                const SizedBox(height: 10),
                const VmReveal(index: 3, child: _LevelGrid()),
                const SizedBox(height: 16),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(flex: 13, child: _DailyQuizCard(daily: daily)),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 10,
                      child: _StreakCard(streak: learner?['streak'] ?? 0),
                    ),
                  ],
                ),
                const FactOfTheDayCard(),
                CoachFocusSection(
                  fallback: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (weak.isNotEmpty) ...[
                        const SizedBox(height: 18),
                        _SectionTitle(
                            s.t('Focus areas', 'ശ്രദ്ധിക്കേണ്ടവ')),
                        const SizedBox(height: 10),
                        for (final raw in weak.take(3))
                          _FocusTopicCard(
                              topic: Map<String, dynamic>.from(raw as Map)),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                _SectionTitle(
                  s.t('Today', 'ഇന്ന്'),
                  action: s.t('News & more', 'വാർത്തകൾ'),
                  onAction: () => context.push('/feed'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: _ShortcutCard(
                        icon: CupertinoIcons.news,
                        title: s.t('News', 'വാർത്ത'),
                        subtitle: s.t('World, Kerala, education', 'ലോകം, കേരളം, വിദ്യാഭ്യാസം'),
                        onTap: () => context.push('/feed'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _ShortcutCard(
                        icon: CupertinoIcons.calendar,
                        title: s.t('Study plan', 'പഠന പദ്ധതി'),
                        subtitle: s.t('Your tasks for today', 'ഇന്നത്തെ ജോലികൾ'),
                        onTap: () => context.push('/planner'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                _ShortcutCard(
                  icon: CupertinoIcons.rosette,
                  title: s.t('Exam prep', 'പരീക്ഷാ ഒരുക്കം'),
                  subtitle: s.t(
                    'Papers, most asked, dates',
                    'പേപ്പറുകൾ, പ്രധാന അധ്യായങ്ങൾ, തീയതികൾ',
                  ),
                  onTap: () => context.push('/exam-prep'),
                ),
                const AdBanner(AdKeys.homeBanner),
              ],
              ),
            ),
          ),
        ),
      ),
      floatingActionButton: Semantics(
        button: true,
        label: s.t('Ask Mithru AI', 'മിത്രു എ.ഐ'),
        child: VmPressable(
          onTap: () => context.push('/ai'),
          haptic: VmHaptic.medium,
          child: Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(
              gradient: VmColors.brandGradient,
              shape: BoxShape.circle,
              boxShadow: VmShadows.glow,
            ),
            child: const Icon(CupertinoIcons.sparkles, color: Colors.white),
          ),
        ),
      ),
    );
  }
}

/// Cards that arrive late open smoothly instead of jumping the page.
class _Grow extends StatelessWidget {
  const _Grow({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => AnimatedSize(
    duration: VmMotion.reduced(context) ? Duration.zero : VmMotion.base,
    curve: VmMotion.curve,
    alignment: Alignment.topCenter,
    child: child,
  );
}

class _Header extends ConsumerWidget {
  const _Header({
    required this.name,
    required this.unread,
    required this.onReturn,
  });

  final String name;
  final int unread;
  final Future<void> Function() onReturn;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final greeting = MaterialLocalizations.of(
      context,
    ).formatMediumDate(DateTime.now());
    final initial = name.trim().isEmpty ? 'S' : name.trim()[0].toUpperCase();
    return Row(
      children: [
        Semantics(
          label: s.t('Profile', 'പ്രൊഫൈൽ'),
          button: true,
          child: VmPressable(
            onTap: () => context.go('/me'),
            haptic: VmHaptic.light,
            child: Container(
              width: 50,
              height: 50,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                gradient: VmColors.brandGradient,
                shape: BoxShape.circle,
                boxShadow: VmShadows.glow,
              ),
              child: Text(
                initial,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 20,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(greeting, style: Theme.of(context).textTheme.bodyMedium),
              Text(
                name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontSize: 22,
                      letterSpacing: -0.4,
                    ),
              ),
            ],
          ),
        ),
        VmCard(
          padding: const EdgeInsets.all(13),
          radius: 14,
          onTap: () async {
            await context.push('/notifications');
            await onReturn();
          },
          child: Semantics(
            label: s.t('Notifications', 'അറിയിപ്പുകൾ'),
            child: Badge(
              isLabelVisible: unread > 0,
              label: Text('$unread'),
              backgroundColor: VmColors.danger,
              child: Icon(
                CupertinoIcons.bell,
                color: VmColors.ink,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _SearchBar extends StatelessWidget {
  const _SearchBar({required this.hint});
  final String hint;

  @override
  Widget build(BuildContext context) {
    return VmCard(
      radius: 14,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      onTap: () => context.push('/search'),
      child: Row(
        children: [
          Icon(CupertinoIcons.search, color: VmColors.brand, size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Text(hint, style: Theme.of(context).textTheme.bodyMedium),
          ),
        ],
      ),
    );
  }
}

class _ContinueCard extends ConsumerWidget {
  const _ContinueCard({required this.last});
  final LastItem last;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return VmNotebookCard(
      onTap: () => context.push(last.route),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            switch (last.kind) {
              LastKind.chapter => last.subject,
              LastKind.quiz => s.t('Quiz', 'ക്വിസ്'),
              LastKind.material => last.subject == 'NOTE'
                  ? s.t('Note', 'നോട്ട്')
                  : s.t('Study material', 'പഠനസാമഗ്രി'),
            },
            style: TextStyle(color: VmColors.muted, fontSize: 13),
          ),
          const SizedBox(height: 8),
          Text(
            last.title,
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
          const SizedBox(height: 16),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Flexible(
                child: Text(
                  s.t('Continue learning', 'പഠനം തുടരുക'),
                  style: TextStyle(
                    color: VmColors.brand,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(width: 4),
              Icon(CupertinoIcons.arrow_right, size: 16, color: VmColors.brand),
            ],
          ),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.title, {this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
        ),
        if (action != null)
          TextButton(
            onPressed: onAction,
            style: TextButton.styleFrom(
              foregroundColor: VmColors.teal,
              minimumSize: const Size(48, 40),
            ),
            child: Text(action!),
          ),
      ],
    );
  }
}

class _LevelGrid extends ConsumerWidget {
  const _LevelGrid();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    // Every group (ones with nothing published look faded), then the Live tile.
    final groups = ref.watch(levelEntriesProvider).valueOrNull ?? const <LevelEntry>[];
    final tiles = <Widget>[
      for (final e in groups) _levelTile(context, e.level, soon: !e.hasContent),
      _liveTile(context, s),
    ];
    final rows = (tiles.length / 5).ceil();
    return Column(
      children: [
        for (var row = 0; row < rows; row++) ...[
          if (row > 0) const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (var col = 0; col < 5; col++)
                Expanded(
                  child: row * 5 + col < tiles.length
                      ? tiles[row * 5 + col]
                      : const SizedBox.shrink(),
                ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _liveTile(BuildContext context, AppStrings s) => VmPressable(
    onTap: () => context.go('/classes'),
    child: _LevelTile(
      color: VmColors.alertTint,
      foreground: VmColors.danger,
      icon: CupertinoIcons.videocam,
      caption: s.t('Live', 'ലൈവ്'),
    ),
  );

  Widget _levelTile(BuildContext context, EducationLevel level, {bool soon = false}) => VmPressable(
    onTap: () => context.go('/learn/level/${level.code}'),
    haptic: VmHaptic.selection,
    child: Opacity(
      key: soon ? Key('soon-${level.code}') : null,
      opacity: soon ? 0.5 : 1,
      child: _LevelTile(
      color: level.color,
      foreground: level.foreground,
      icon: level.icon,
      label: level.icon == null ? level.badge : null,
      caption: level.caption,
    ),
    ),
  );
}

class _LevelTile extends StatelessWidget {
  const _LevelTile({
    required this.color,
    required this.foreground,
    required this.caption,
    this.icon,
    this.label,
  });

  final Color color;
  final Color foreground;
  final String caption;
  final IconData? icon;
  final String? label;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        VmIconTile(
          icon: icon,
          label: label,
          color: color,
          foreground: foreground,
          size: 56,
          radius: 14,
        ),
        const SizedBox(height: 6),
        Text(
          caption,
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            color: VmColors.ink,
          ),
        ),
      ],
    );
  }
}

class _DailyQuizCard extends ConsumerWidget {
  const _DailyQuizCard({required this.daily});
  final dynamic daily;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final id = daily is Map ? daily['id']?.toString() : null;
    final title = daily is Map ? vmLocalized(daily['title'], ml: s.ml) : '';
    return VmCard(
      radius: 14,
      onTap: () => id != null && !ref.read(sessionProvider).isDemo
          ? context.push('/quiz/$id')
          : context.go('/quiz'),
      child: SizedBox(
        height: MediaQuery.textScalerOf(context).scale(104),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(CupertinoIcons.bolt_fill, color: VmColors.brand, size: 20),
                const SizedBox(width: 4),
                Flexible(child: Text(
                  s.t('Daily quiz', 'ഇന്നത്തെ ക്വിസ്'),
                  style: TextStyle(
                    color: VmColors.ink,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                )),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              title.isEmpty ? s.t('Practice now', 'പരിശീലിക്കുക') : title,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: VmColors.ink,
                fontSize: 16,
                fontWeight: FontWeight.w600,
                height: 1.25,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StreakCard extends ConsumerWidget {
  const _StreakCard({required this.streak});
  final dynamic streak;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return VmCard(
      radius: 16,
      onTap: () => context.push('/leaderboard'),
      child: SizedBox(
        height: MediaQuery.textScalerOf(context).scale(104),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              CupertinoIcons.flame_fill,
              color: Color(0xFFC8713F),
              size: 28,
            ),
            const Spacer(),
            VmCountUp(
              value: (streak is num ? streak : num.tryParse('$streak') ?? 0),
              suffix: s.t(streak == 1 ? ' day' : ' days', ' ദിവസം'),
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
            Text(
              s.t('Streak · Rankings', 'സ്ട്രീക്ക് · റാങ്ക്'),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: VmColors.muted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FocusTopicCard extends ConsumerWidget {
  const _FocusTopicCard({required this.topic});
  final Map<String, dynamic> topic;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final slug = topic['examSlug'];
    final topicId = topic['topicId'];
    final accuracy = (topic['accuracy'] as num?)?.round() ?? 0;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: VmCard(
        radius: 12,
        padding: const EdgeInsets.all(12),
        onTap: slug == null || topicId == null
            ? null
            : () => showFixChapterSheet(
                  context,
                  trackSlug: '$slug',
                  topicId: '$topicId',
                  title: vmLocalized(topic['name'], ml: s.ml),
                ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    vmLocalized(topic['name'], ml: s.ml),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: VmColors.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  VmProgressBar(value: accuracy / 100, height: 6),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Text(
              s.t('$accuracy% correct', '$accuracy% ശരി'),
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: VmColors.muted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ShortcutCard extends StatelessWidget {
  const _ShortcutCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return VmCard(
      radius: 12,
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: VmColors.teal),
          const SizedBox(height: 6),
          Text(
            title,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            subtitle,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 12, color: VmColors.muted),
          ),
        ],
      ),
    );
  }
}
