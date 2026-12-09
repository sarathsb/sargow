import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/avatars.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/contests_api.dart';

String tierName(AppStrings s, String tier) => switch (tier) {
  'SILVER' => s.t('Silver', 'സിൽവർ'),
  'GOLD' => s.t('Gold', 'ഗോൾഡ്'),
  'PLATINUM' => s.t('Platinum', 'പ്ലാറ്റിനം'),
  'DIAMOND' => s.t('Diamond', 'ഡയമണ്ട്'),
  _ => s.t('Bronze', 'ബ്രോൺസ്'),
};

/// "2 days 3 hours left", short enough for a header.
String timeLeft(AppStrings s, Duration d) {
  if (d.isNegative) return s.t('Ending now', 'ഇപ്പോൾ അവസാനിക്കുന്നു');
  if (d.inDays >= 1) {
    return s.t(
      '${d.inDays}d ${d.inHours % 24}h left',
      '${d.inDays}ദി ${d.inHours % 24}മ ബാക്കി',
    );
  }
  return s.t('${d.inHours}h left', '${d.inHours}മ ബാക്കി');
}

/// Weekly league: a group of up to 30 learners, ranked by this week's XP.
class LeagueScreen extends ConsumerStatefulWidget {
  const LeagueScreen({super.key});

  @override
  ConsumerState<LeagueScreen> createState() => _LeagueScreenState();
}

class _LeagueScreenState extends ConsumerState<LeagueScreen> {
  LeagueWeek? _week;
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
    try {
      final w = await ref.read(contestsApiProvider).league();
      if (!mounted) return;
      setState(() {
        _week = w;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load your league.', 'ലീഗ് ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final w = _week;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Weekly league', 'ആഴ്ചയിലെ ലീഗ്')),
        actions: [
          TextButton(
            key: const ValueKey('open-battles'),
            onPressed: () => context.push('/battles'),
            child: Text(s.t('Battles', 'ബാറ്റിലുകൾ')),
          ),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: false,
        child: w == null
            ? const SizedBox.shrink()
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
                  children: [
                    _Header(week: w, s: s),
                    const SizedBox(height: 12),
                    if (!w.joined)
                      VmCard(
                        radius: 16,
                        padding: const EdgeInsets.all(16),
                        child: Text(
                          s.t(
                            'Earn XP with any quiz this week to join a league group.',
                            'ഈ ആഴ്ച ഏതെങ്കിലും ക്വിസിൽ XP നേടി ലീഗിൽ ചേരൂ.',
                          ),
                          key: const ValueKey('league-empty'),
                        ),
                      ),
                    for (final r in w.standings) _Row(row: r, s: s),
                  ],
                ),
              ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.week, required this.s});
  final LeagueWeek week;
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    final last = switch (week.lastOutcome) {
      'PROMOTED' => s.t('Last week: moved up', 'കഴിഞ്ഞ ആഴ്ച: മുകളിലേക്ക്'),
      'DEMOTED' => s.t('Last week: moved down', 'കഴിഞ്ഞ ആഴ്ച: താഴേക്ക്'),
      'STAYED' => s.t('Last week: stayed', 'കഴിഞ്ഞ ആഴ്ച: മാറ്റമില്ല'),
      _ => null,
    };
    return VmCard(
      radius: 16,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            tierName(s, week.tier),
            key: const ValueKey('league-tier'),
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 4),
          Text(
            '${s.t('This week', 'ഈ ആഴ്ച')}: ${week.myXp} XP'
            '${week.myRank == null ? '' : '  ·  #${week.myRank}'}',
          ),
          Text(
            timeLeft(s, week.endsAt.difference(DateTime.now())),
            style: TextStyle(color: VmColors.muted),
          ),
          if (week.up > 0)
            Text(
              s.t(
                'Top ${week.up} move up (at least ${week.minXpToPromote} XP).',
                'ആദ്യ ${week.up} പേർ മുകളിലേക്ക് (കുറഞ്ഞത് ${week.minXpToPromote} XP).',
              ),
              style: TextStyle(color: VmColors.muted),
            ),
          if (week.down > 0)
            Text(
              s.t(
                'Bottom ${week.down} move down.',
                'അവസാന ${week.down} പേർ താഴേക്ക്.',
              ),
              style: TextStyle(color: VmColors.muted),
            ),
          if (last != null) Text(last, style: TextStyle(color: VmColors.muted)),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.row, required this.s});
  final LeagueRow row;
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    final color = row.zone == 'PROMOTE'
        ? Colors.green.shade700
        : row.zone == 'DEMOTE'
        ? Colors.red.shade700
        : VmColors.muted;
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: VmCard(
        radius: 14,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        child: Row(
          children: [
            SizedBox(
              width: 32,
              child: Text(
                '${row.rank}',
                style: TextStyle(color: color, fontWeight: FontWeight.w700),
              ),
            ),
            Text(avatarEmoji(row.avatar) ?? '🙂'),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                row.me ? s.t('You', 'നിങ്ങൾ') : row.name,
                style: TextStyle(
                  fontWeight: row.me ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ),
            Text('${row.xp} XP'),
          ],
        ),
      ),
    );
  }
}
