import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../family/application/roles_provider.dart';
import '../../family/presentation/managed_children_screen.dart';
import '../../auth/application/sign_out.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/avatars.dart';
import '../../leaderboard/presentation/avatar_picker.dart';

class MeScreen extends ConsumerStatefulWidget {
  const MeScreen({super.key});

  @override
  ConsumerState<MeScreen> createState() => _MeScreenState();
}

class _MeScreenState extends ConsumerState<MeScreen> {
  Map<String, dynamic> _me = const {};
  Map<String, dynamic> _progress = const {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    if (ref.read(sessionProvider).isDemo) {
      setState(() {
        _me = {
          'displayName': PresentationData.profile['name'],
          'subscriptions': [
            {
              'plan': {
                'name': {'en': PresentationData.profile['plan']},
              },
            },
          ],
        };
        _progress = demoRepository.progress();
        _loading = false;
      });
      return;
    }
    try {
      final api = ref.read(apiClientProvider);
      final results = await Future.wait([
        api.get('/users/me'),
        api.get('/progress'),
      ]);
      if (!mounted) return;
      setState(() {
        _me = Map<String, dynamic>.from(results[0]['data'] as Map? ?? {});
        _progress = Map<String, dynamic>.from(results[1]['data'] as Map? ?? {});
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load your profile.', 'പ്രൊഫൈൽ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    final managed = ref.watch(rolesProvider).valueOrNull?.managed ?? false;
    final name = _me['displayName']?.toString() ?? s.t('Learner', 'പഠിതാവ്');
    final subs = (_me['subscriptions'] as List?) ?? const [];
    final plan = subs.isEmpty ? null : (subs.first as Map)['plan'] as Map?;
    final streak = (_progress['streak'] as Map?)?['currentStreak'] ?? 0;
    final xp = (_progress['xp'] as Map?)?['totalXp'] ?? 0;
    final accuracy = _progress['accuracy'] as num?;
    final avatar = (_me['preference'] as Map?)?['avatar']?.toString();

    return Scaffold(
      body: SafeArea(
        child: AsyncStateView(
          loading: _loading,
          error: _error,
          onRetry: _load,
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
              children: [
                if (isDemo) const DemoBanner(),
                VmReveal(
                  child: Column(
                    children: [
                      Semantics(
                        button: !isDemo,
                        label: s.t('Change avatar', 'അവതാർ മാറ്റുക'),
                        child: GestureDetector(
                          onTap: isDemo
                              ? null
                              : () async {
                                  if (await showAvatarPicker(
                                    context,
                                    current: avatar,
                                  )) {
                                    _load();
                                  }
                                },
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: const BoxDecoration(
                              gradient: VmColors.goldGradient,
                              shape: BoxShape.circle,
                            ),
                            child: Container(
                              width: 92,
                              height: 92,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(
                                gradient: VmColors.brandGradient,
                                shape: BoxShape.circle,
                              ),
                              child: Text(
                                avatarEmoji(avatar) ??
                                    (name.isEmpty
                                        ? ''
                                        : name.characters.first.toUpperCase()),
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: avatarEmoji(avatar) != null
                                      ? 48
                                      : 36,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        name,
                        maxLines: 2,
                        textAlign: TextAlign.center,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(letterSpacing: -0.5),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                VmReveal(
                  index: 1,
                  child: VmCard(
                    gradient: VmColors.goldGradient,
                    borderColor: null,
                    radius: 16,
                    shadow: VmShadows.lifted,
                    onTap: () => context.push('/premium'),
                    child: Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            color: VmColors.gold.withValues(alpha: 0.2),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Icon(
                            CupertinoIcons.star_circle_fill,
                            color: VmColors.gold,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                s.t('Your plan', 'നിങ്ങളുടെ പ്ലാൻ'),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.white70,
                                ),
                              ),
                              Text(
                                plan == null
                                    ? s.t('Free', 'സൗജന്യം')
                                    : vmLocalized(plan['name'], ml: s.ml),
                                style: const TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: VmColors.gold,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            s.t('Manage', 'മാനേജ്'),
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: VmColors.navy,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                VmCard(
                  radius: 16,
                  onTap: () => context.push('/progress'),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.t('Your progress', 'നിങ്ങളുടെ പുരോഗതി'),
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w600,
                          color: VmColors.ink,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Row(
                        children: [
                          _Stat('$streak', s.t('Day streak', 'സ്ട്രീക്ക്')),
                          _Stat('$xp', 'XP'),
                          _Stat(
                            accuracy == null ? '—' : '${accuracy.round()}%',
                            s.t('Quiz accuracy', 'കൃത്യത'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                _Link(
                  CupertinoIcons.calendar,
                  s.t('Study plan', 'പഠന പദ്ധതി'),
                  () => context.push('/planner'),
                ),
                _Link(
                  CupertinoIcons.heart,
                  s.t('Favourites', 'പ്രിയപ്പെട്ടവ'),
                  () => context.push('/bookmarks'),
                ),
                _Link(
                  CupertinoIcons.rosette,
                  s.t('Leaderboard', 'ലീഡർബോർഡ്'),
                  () => context.push('/leaderboard'),
                ),
                _Link(
                  CupertinoIcons.checkmark_seal,
                  s.t('Certificates', 'സർട്ടിഫിക്കറ്റുകൾ'),
                  () => context.push('/certificates'),
                ),
                _Link(
                  CupertinoIcons.gift,
                  s.t('Invite friends', 'കൂട്ടുകാരെ ക്ഷണിക്കൂ'),
                  () => context.push('/invite'),
                ),
                _Link(
                  CupertinoIcons.flame,
                  s.t('Weekly league', 'ആഴ്ചയിലെ ലീഗ്'),
                  () => context.push('/league'),
                ),
                _Link(
                  CupertinoIcons.star_circle,
                  s.t('My badges', 'എന്റെ ബാഡ്ജുകൾ'),
                  () => context.push('/badges'),
                ),
                _Link(
                  CupertinoIcons.arrow_counterclockwise,
                  s.t('Mistake book', 'തെറ്റുകളുടെ പുസ്തകം'),
                  () => context.push('/mistakes'),
                ),
                _Link(
                  CupertinoIcons.arrow_down_circle,
                  s.t('Downloads', 'ഡൗൺലോഡുകൾ'),
                  () => context.push('/downloads'),
                ),
                _Link(
                  CupertinoIcons.rosette,
                  s.t('Exam prep', 'പരീക്ഷാ ഒരുക്കം'),
                  () => context.push('/exam-prep'),
                ),
                _Link(
                  CupertinoIcons.book,
                  s.t('Study tools', 'പഠന സഹായികൾ'),
                  () => context.push('/tools'),
                ),
                _Link(
                  CupertinoIcons.game_controller,
                  s.t('Games', 'കളികൾ'),
                  () => context.push('/arcade'),
                ),
                _Link(
                  CupertinoIcons.square_list,
                  s.t('Mock tests', 'മോക്ക് ടെസ്റ്റുകൾ'),
                  () => context.push('/mock'),
                ),
                if (!managed) ...[
                  _Link(
                    CupertinoIcons.person_2_fill,
                    s.familyTitle,
                    () => context.push('/family'),
                  ),
                  _Link(
                    CupertinoIcons.smiley,
                    s.t('Child profiles', 'കുട്ടികളുടെ പ്രൊഫൈൽ'),
                    () => context.push('/family/children'),
                  ),
                  _Link(
                    CupertinoIcons.person_crop_rectangle,
                    s.t('Teach on Sargow', 'Sargow-ൽ പഠിപ്പിക്കുക'),
                    () => context.push('/teach'),
                  ),
                ],
                _Link(
                  CupertinoIcons.gear,
                  s.t('Settings', 'ക്രമീകരണങ്ങൾ'),
                  () => context.push('/settings'),
                ),
                if (managed)
                  // A child profile has no sign-out: only the parent PIN
                  // gets back to the parent (FR-AUTH-06).
                  _Link(
                    CupertinoIcons.lock_fill,
                    s.t('Back to parent', 'പാരന്റിലേക്ക് മടങ്ങുക'),
                    () => leaveChildProfile(context, ref),
                  )
                else
                  _Link(
                    CupertinoIcons.square_arrow_right,
                    s.t('Sign out', 'സൈൻ ഔട്ട്'),
                    () async {
                      await ref.read(signOutProvider)();
                      if (context.mounted) context.go('/login');
                    },
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // "62%" counts up with its suffix; "—" (no data yet) stays text.
          VmStatValue(
            value,
            style: TextStyle(
              fontSize: 24,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
              letterSpacing: -0.4,
            ),
          ),
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: VmColors.muted,
            ),
          ),
        ],
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link(this.icon, this.title, this.onTap);
  final IconData icon;
  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: VmCard(
        radius: 14,
        padding: const EdgeInsets.all(12),
        onTap: onTap,
        child: Row(
          children: [
            VmIconTile(
              icon: icon,
              size: 40,
              radius: 13,
              color: VmColors.brandSoft,
              foreground: VmColors.brand,
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Text(
                title,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: VmColors.ink,
                ),
              ),
            ),
            Icon(CupertinoIcons.chevron_forward, color: VmColors.muted),
          ],
        ),
      ),
    );
  }
}
