import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import 'nickname_button.dart';

/// Must match the server's list (leaderboards/districts.ts).
const keralaDistricts = [
  'Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 'Kottayam',
  'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 'Malappuram', 'Kozhikode',
  'Wayanad', 'Kannur', 'Kasaragod',
];

Map<String, dynamic> leaderboardQuery(String period, String? district) => {
  'period': period,
  'district': ?district,
};

class LeaderboardRow {
  const LeaderboardRow(this.rank, this.name, this.score);
  final int rank;
  final String name;
  final String score;

  String get initials {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty);
    return parts.take(2).map((p) => p.characters.first).join().toUpperCase();
  }

  /// Parses `GET /leaderboard` rows: `{rank, score, user: {displayName}}`.
  factory LeaderboardRow.fromApi(Map<String, dynamic> json, String fallbackName) {
    final user = json['user'];
    final score = num.tryParse(json['score']?.toString() ?? '') ?? 0;
    return LeaderboardRow(
      (json['rank'] as num?)?.toInt() ?? 0,
      (user is Map ? user['displayName']?.toString() : null) ?? fallbackName,
      score == score.roundToDouble() ? '${score.toInt()}' : score.toStringAsFixed(1),
    );
  }
}

class LeaderboardScreen extends ConsumerStatefulWidget {
  const LeaderboardScreen({super.key});

  @override
  ConsumerState<LeaderboardScreen> createState() => _LeaderboardScreenState();
}

class _LeaderboardScreenState extends ConsumerState<LeaderboardScreen> {
  static const _periods = ['weekly', 'monthly', 'all_time'];

  List<LeaderboardRow> _rows = const [];
  bool _loading = true;
  String? _error;
  int _period = 0;
  String? _district;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final strings = ref.read(appStringsProvider);
    if (ref.read(sessionProvider).isDemo) {
      setState(() {
        _rows = [
          for (final e in PresentationData.leaderboard)
            LeaderboardRow(e['rank'] as int, e['name'] as String, '${e['score']}'),
        ];
        _loading = false;
        _error = null;
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    // A slow answer for an earlier tab must not replace a newer one.
    final request = ++_request;
    try {
      final rows = await ref.read(apiClientProvider).getList(
        '/leaderboard',
        query: leaderboardQuery(_periods[_period], _district),
      );
      if (!mounted || request != _request) return;
      setState(() {
        _rows = [
          for (final r in rows.whereType<Map>())
            LeaderboardRow.fromApi(
              Map<String, dynamic>.from(r),
              strings.t('Learner', 'പഠിതാവ്'),
            ),
        ];
        _loading = false;
      });
    } catch (e) {
      if (!mounted || request != _request) return;
      setState(() {
        _rows = const [];
        _loading = false;
        _error = strings.ageBlockMessage(e) ?? strings.t(
          'Could not load the leaderboard.',
          'ലീഡർബോർഡ് ലോഡ് ചെയ്യാനായില്ല.',
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    final podium = _rows.take(3).toList();
    final rest = _rows.skip(3).toList();

    return Scaffold(
      appBar: AppBar(
        backgroundColor: VmColors.navy,
        foregroundColor: VmColors.paper,
        title: Text(
          s.t('Leaderboard', 'ലീഡർബോർഡ്'),
          style: const TextStyle(color: VmColors.paper),
        ),
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
            decoration: const BoxDecoration(
              gradient: VmColors.heroGradient,
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(18)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                VmPillTabs(
                  onDark: true,
                  labels: [
                    s.t('This week', 'ഈ ആഴ്ച'),
                    s.t('Month', 'മാസം'),
                    s.t('All time', 'എല്ലാം'),
                  ],
                  selected: _period,
                  onSelected: (i) {
                    setState(() => _period = i);
                    _load();
                  },
                ),
                if (!isDemo) ...[
                  const SizedBox(height: 8),
                  DropdownButton<String?>(
                    value: _district,
                    isExpanded: true,
                    dropdownColor: VmColors.navy,
                    iconEnabledColor: VmColors.paper,
                    style: const TextStyle(color: VmColors.paper),
                    items: [
                      DropdownMenuItem<String?>(
                        value: null,
                        child: Text(s.t('All districts', 'എല്ലാ ജില്ലകളും')),
                      ),
                      for (final d in keralaDistricts)
                        DropdownMenuItem<String?>(value: d, child: Text(d)),
                    ],
                    onChanged: (v) {
                      setState(() => _district = v);
                      _load();
                    },
                  ),
                ],
                if (!isDemo)
                  Align(
                    alignment: Alignment.centerRight,
                    child: NicknameButton(color: VmColors.paper, onSaved: _load),
                  ),
                if (podium.length == 3) ...[
                  const SizedBox(height: 14),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Expanded(child: _PodiumColumn(row: podium[1], height: 60)),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _PodiumColumn(
                          row: podium[0],
                          height: 84,
                          first: true,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(child: _PodiumColumn(row: podium[2], height: 46)),
                    ],
                  ),
                ],
              ],
            ),
          ),
          Expanded(
            child: AsyncStateView(
              loading: _loading,
              error: _error,
              onRetry: _load,
              isEmpty: _rows.isEmpty,
              emptyTitle: s.t('No rankings yet', 'റാങ്കിംഗ് ഇല്ല'),
              emptyMessage: s.t(
                'Take a quiz to be the first on the board.',
                'ഒരു ക്വിസ് എഴുതി ആദ്യ സ്ഥാനം നേടൂ.',
              ),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
                children: [
                  if (isDemo) const DemoBanner(),
                  for (final (i, r) in (podium.length == 3 ? rest : _rows).indexed)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: VmReveal(index: i, child: VmCard(
                        radius: 12,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        child: Row(
                          children: [
                            SizedBox(
                              width: 28,
                              child: Text(
                                '${r.rank}',
                                style: TextStyle(
                                  fontWeight: FontWeight.w600,
                                  color: VmColors.muted,
                                ),
                              ),
                            ),
                            VmIconTile(
                              label: r.initials,
                              size: 38,
                              radius: 14,
                              color: VmColors.sand,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                r.name,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                  color: VmColors.ink,
                                ),
                              ),
                            ),
                            Text(
                              r.score,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: VmColors.ink,
                              ),
                            ),
                          ],
                        ),
                      )),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _PodiumColumn extends StatelessWidget {
  const _PodiumColumn({
    required this.row,
    required this.height,
    this.first = false,
  });

  final LeaderboardRow row;
  final double height;
  final bool first;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (first) ...[
          const Icon(CupertinoIcons.star_circle_fill, color: VmColors.marigold),
          const SizedBox(height: 2),
        ],
        VmIconTile(
          label: row.initials,
          size: first ? 62 : 52,
          radius: first ? 31 : 26,
          color: first ? VmColors.marigold : VmColors.tealTint,
        ),
        const SizedBox(height: 6),
        Text(
          row.name,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: VmColors.paper,
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: height),
          duration: const Duration(milliseconds: 700),
          curve: VmMotion.curve,
          builder: (_, h, _) => Container(
          height: h,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: first ? VmColors.marigold : VmColors.navySoft,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(14)),
          ),
          child: Text(
            '${row.rank}',
            style: TextStyle(
              fontSize: first ? 26 : 22,
              fontWeight: FontWeight.w600,
              color: first ? VmColors.navy : VmColors.paper,
            ),
          ),
        )),
      ],
    );
  }
}
