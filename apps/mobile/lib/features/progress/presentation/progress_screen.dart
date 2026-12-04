import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'study_calendar.dart';
import 'coach_cards.dart';
import '../data/coach_api.dart';
import '../../../core/ui/motion.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';

class ProgressScreen extends ConsumerStatefulWidget {
  const ProgressScreen({super.key});

  @override
  ConsumerState<ProgressScreen> createState() => _ProgressScreenState();
}

class _ProgressScreenState extends ConsumerState<ProgressScreen> {
  Map<String, dynamic>? _data;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    ref.invalidate(coachProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _data = demoRepository.progress();
        _loading = false;
      });
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).get('/progress');
      setState(() {
        _data = Map<String, dynamic>.from(res['data'] as Map? ?? {});
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Unable to load progress.', 'പുരോഗതി ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final s = ref.watch(appStringsProvider);
    final data = _data ?? {};
    final streak = data['streak'] as Map?;
    final xp = data['xp'] as Map?;
    final accuracy = data['accuracy'];
    final weekly = data['weeklyMinutes'] ?? 0;
    final weak = (data['weakTopics'] as List?) ?? [];

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(s.t('Progress', 'പുരോഗതി'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: AsyncStateView(
          loading: _loading,
          error: _error,
          onRetry: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              if (session.isDemo) const DemoBanner(),
              // Older servers do not send study days: leave the calendar out.
              if (data['studyDays'] is List) ...[
                StudyCalendar(
                  days: {
                    for (final d in data['studyDays'] as List) d.toString(),
                  },
                  strings: ref.watch(appStringsProvider),
                ),
                const SizedBox(height: 12),
              ],
              Row(
                children: [
                  Expanded(
                    child: VmStatTile(
                      label: s.t('Streak', 'തുടർച്ച'),
                      value: '${streak?['currentStreak'] ?? 0}d',
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: VmStatTile(
                      label: s.t('Level', 'ലെവൽ'),
                      value: '${xp?['level'] ?? 1}',
                      delta: '${xp?['totalXp'] ?? 0} XP',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: VmStatTile(
                      label: s.t('Accuracy', 'കൃത്യത'),
                      value: accuracy == null ? '—' : '$accuracy%',
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: VmStatTile(
                      label: s.t('This week', 'ഈ ആഴ്ച'),
                      value: '${weekly}m',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              VmActionTile(
                icon: CupertinoIcons.rosette,
                title: s.t('Leaderboard', 'ലീഡർബോർഡ്'),
                subtitle: s.t('Weekly ranks', 'ആഴ്ചയിലെ റാങ്കുകൾ'),
                onTap: () => context.push('/leaderboard'),
              ),
              const SizedBox(height: 10),
              VmActionTile(
                icon: CupertinoIcons.calendar,
                title: s.t('Study planner', 'പഠന പ്ലാനർ'),
                subtitle: s.t(
                  'Turn weak topics into tasks',
                  'ദുർബല വിഷയങ്ങൾ ജോലികളാക്കാം',
                ),
                onTap: () => context.push('/planner'),
              ),
              const SizedBox(height: 18),
              const CoachProgressSection(),
              // Demo has no coach: it keeps the sample list.
              if (session.isDemo) ...[
                VmSectionHeader(title: s.t('Focus areas', 'ശ്രദ്ധിക്കേണ്ടവ')),
                const SizedBox(height: 8),
                if (weak.isEmpty)
                  Text(
                    'Topics you score below 60% in will appear here.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ...vmStagger(
                  weak.map((raw) {
                    final item = Map<String, dynamic>.from(raw as Map);
                    final topic = item['topic'] as Map?;
                    final name =
                        ((topic?['name'] as Map?)?['en'] ??
                                item['name'] ??
                                'Topic')
                            .toString();
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(name),
                      onTap: () {
                        final slug =
                            ((topic?['subject'] as Map?)?['exam']
                                as Map?)?['slug'];
                        final topicId = item['topicId'];
                        if (slug != null && topicId != null) {
                          context.push('/chapter/$slug/$topicId');
                        }
                      },
                      trailing: Text(
                        '${num.tryParse('${item['accuracy']}')?.round() ?? 0}%',
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: VmColors.brand,
                        ),
                      ),
                    );
                  }),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
