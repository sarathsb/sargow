import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/catalog/education_catalog.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../family/presentation/role_widgets.dart';
import '../../learn/data/learn_repository.dart';
import '../../today/application/today_provider.dart';
import '../../today/presentation/today_card.dart';
import '../../habits/habit_tiles.dart';
import '../../partner/presentation/partner_card.dart';
import '../../notifications/data/notifications_repository.dart';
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

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final s = ref.watch(appStringsProvider);
    final last = ref.watch(lastChapterProvider);
    final learner = _data?['learner'] as Map?;
    final daily = _data?['dailyQuiz'];
    final weak = (_data?['weakTopics'] as List?) ?? const [];
    final name = learner?['displayName']?.toString() ?? s.t('Learner', 'പഠിതാവ്');

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: AsyncStateView(
            loading: _loading,
            error: _error,
            onRetry: _load,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 88),
              children: [
                if (session.isDemo) const DemoBanner(),
                const LimitedModeBanner(),
                if (!session.isDemo) ...[
                  const TodayCard(),
                  const SizedBox(height: 14),
                  const PartnerCard(),
                  const SizedBox(height: 14),
                  const HabitTiles(),
                  const SizedBox(height: 14),
                ],
                VmReveal(child: _Header(name: name, unread: _unread, onReturn: _load)),
                const SizedBox(height: 14),
                VmReveal(index: 1, child: _SearchBar(hint: s.t('Notes, teachers, exams…', 'നോട്ടുകൾ, അധ്യാപകർ, പരീക്ഷകൾ…'))),
                if (last != null) ...[
                  const SizedBox(height: 14),
                  VmReveal(index: 2, child: _ContinueCard(last: last)),
                ],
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
                if (weak.isNotEmpty) ...[
                  const SizedBox(height: 18),
                  _SectionTitle(s.t('Focus areas', 'ശ്രദ്ധിക്കേണ്ടവ')),
                  const SizedBox(height: 10),
                  for (final raw in weak.take(3))
                    _FocusTopicCard(topic: Map<String, dynamic>.from(raw as Map)),
                ],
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
                        icon: Icons.newspaper_outlined,
                        title: s.t('News', 'വാർത്ത'),
                        subtitle: s.t('World, Kerala, education', 'ലോകം, കേരളം, വിദ്യാഭ്യാസം'),
                        onTap: () => context.push('/feed'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _ShortcutCard(
                        icon: Icons.event_note_outlined,
                        title: s.t('Study plan', 'പഠന പദ്ധതി'),
                        subtitle: s.t('Your tasks for today', 'ഇന്നത്തെ ജോലികൾ'),
                        onTap: () => context.push('/planner'),
                      ),
                    ),
                  ],
                ),
                const AdBanner(AdKeys.homeBanner),
              ],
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
            child: const Icon(Icons.auto_awesome_rounded, color: Colors.white),
          ),
        ),
      ),
    );
  }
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
    final hour = DateTime.now().hour;
    final greeting = hour < 12
        ? s.t('Good morning', 'സുപ്രഭാതം')
        : hour < 17
            ? s.t('Good afternoon', 'ശുഭ ഉച്ച')
            : s.t('Good evening', 'ശുഭ സന്ധ്യ');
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
                  fontWeight: FontWeight.w800,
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
          radius: 18,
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
                Icons.notifications_none_rounded,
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
      radius: 20,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      onTap: () => context.push('/search'),
      child: Row(
        children: [
          Icon(Icons.search_rounded, color: VmColors.brand, size: 22),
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
  final LastChapter last;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return VmCard(
      gradient: VmColors.heroGradient,
      borderColor: null,
      radius: 28,
      padding: EdgeInsets.zero,
      shadow: VmShadows.glow,
      onTap: () => context.push('/chapter/${last.trackSlug}/${last.topicId}'),
      child: Stack(
        children: [
          Positioned(
            right: -34,
            top: -34,
            child: Container(
              width: 140,
              height: 140,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: VmColors.cyan.withValues(alpha: 0.16),
              ),
            ),
          ),
          Positioned(
            right: 40,
            bottom: -48,
            child: Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: VmColors.purple.withValues(alpha: 0.35),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(99),
                  ),
                  child: Text(
                    last.subject,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  last.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    height: 1.25,
                    letterSpacing: -0.3,
                  ),
                ),
                const SizedBox(height: 18),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
                  decoration: BoxDecoration(
                    color: VmColors.cyan,
                    borderRadius: BorderRadius.circular(99),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        s.t('Continue learning', 'പഠനം തുടരുക'),
                        style: const TextStyle(
                          color: VmColors.navy,
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                        ),
                      ),
                      const SizedBox(width: 6),
                      const Icon(
                        Icons.arrow_forward_rounded,
                        size: 18,
                        color: VmColors.navy,
                      ),
                    ],
                  ),
                ),
              ],
            ),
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
              fontWeight: FontWeight.w800,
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
    // Only levels with something published, then the Live tile.
    final counts = ref.watch(levelCountsProvider).valueOrNull ?? const {};
    final tiles = <Widget>[
      for (final level in levelsWithContent(counts)) _levelTile(context, level),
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
      icon: Icons.videocam_outlined,
      caption: s.t('Live', 'ലൈവ്'),
    ),
  );

  Widget _levelTile(BuildContext context, EducationLevel level) => VmPressable(
    onTap: () => context.go('/learn/level/${level.code}'),
    haptic: VmHaptic.selection,
    child: _LevelTile(
      color: level.color,
      foreground: level.foreground,
      icon: level.icon,
      label: level.icon == null ? level.code : null,
      caption: level.caption,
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
          radius: 18,
        ),
        const SizedBox(height: 6),
        Text(
          caption,
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w700,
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
      gradient: const LinearGradient(
        colors: [Color(0xFF38D2F0), VmColors.cyan],
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ),
      borderColor: null,
      radius: 24,
      shadow: const [
        BoxShadow(
          color: Color(0x3316BDE0),
          blurRadius: 24,
          offset: Offset(0, 10),
        ),
      ],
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
                const Icon(Icons.bolt_rounded, color: VmColors.navy, size: 20),
                const SizedBox(width: 4),
                Flexible(child: Text(
                  s.t('Daily quiz', 'ഇന്നത്തെ ക്വിസ്'),
                  style: const TextStyle(
                    color: VmColors.navy,
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                  ),
                )),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              title.isEmpty ? s.t('Practice now', 'പരിശീലിക്കുക') : title,
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: VmColors.navy,
                fontSize: 16,
                fontWeight: FontWeight.w800,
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
      radius: 24,
      onTap: () => context.push('/leaderboard'),
      child: SizedBox(
        height: MediaQuery.textScalerOf(context).scale(104),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Icon(
              Icons.local_fire_department_rounded,
              color: Color(0xFFF46B3A),
              size: 28,
            ),
            const Spacer(),
            VmCountUp(
              value: (streak is num ? streak : num.tryParse('$streak') ?? 0),
              suffix: s.t(streak == 1 ? ' day' : ' days', ' ദിവസം'),
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: VmColors.ink,
              ),
            ),
            Text(
              s.t('Streak · Rankings', 'സ്ട്രീക്ക് · റാങ്ക്'),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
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
        radius: 16,
        padding: const EdgeInsets.all(12),
        onTap: slug == null || topicId == null
            ? null
            : () => context.push('/chapter/$slug/$topicId'),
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
                      fontWeight: FontWeight.w800,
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
                fontWeight: FontWeight.w800,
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
      radius: 16,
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
              fontWeight: FontWeight.w800,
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
