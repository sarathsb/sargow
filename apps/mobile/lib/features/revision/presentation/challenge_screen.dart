import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../exam_prep/data/exam_prep_api.dart';
import '../../leaderboard/presentation/leaderboard_screen.dart'
    show keralaDistricts;
import '../../leaderboard/presentation/nickname_button.dart';
import '../data/revision_api.dart';

final _challengeProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>?, String>(
      (ref, examId) => ref.watch(revisionApiProvider).challenge(examId),
    );

final _rankingProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, (String, String?)>(
      (ref, q) => ref.watch(revisionApiProvider).ranking(q.$1, q.$2),
    );

/// Today's ten questions for the chosen exam, ranked by district.
class ChallengeScreen extends ConsumerStatefulWidget {
  const ChallengeScreen({super.key});

  @override
  ConsumerState<ChallengeScreen> createState() => _ChallengeScreenState();
}

class _ChallengeScreenState extends ConsumerState<ChallengeScreen> {
  String? _district;

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final slug = ref.watch(prepTrackProvider);
    final tracks = ref.watch(prepTracksProvider);
    final examId =
        (tracks.valueOrNull ?? const [])
                .where((t) => t['slug'] == slug)
                .firstOrNull?['id']
            as String?;
    final quiz = examId == null ? null : ref.watch(_challengeProvider(examId));
    final data = quiz?.valueOrNull;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Daily challenge', 'ഇന്നത്തെ ചലഞ്ച്'))),
      body: AsyncStateView(
        loading: tracks.isLoading || (quiz?.isLoading ?? false),
        error: tracks.hasError || (quiz?.hasError ?? false)
            ? s.t('Could not load. Check your connection.', 'ലോഡ് ആയില്ല.')
            : null,
        onRetry: () {
          ref.invalidate(prepTracksProvider);
          if (examId != null) ref.invalidate(_challengeProvider(examId));
        },
        isEmpty: !tracks.isLoading && data == null,
        emptyTitle: s.t('No challenge today', 'ഇന്ന് ചലഞ്ച് ഇല്ല'),
        emptyMessage: '',
        child: data == null
            ? const SizedBox.shrink()
            : _body(s, data['id'] as String, data['title']),
      ),
    );
  }

  Widget _body(AppStrings s, String quizId, Object? title) {
    final query = (quizId, _district);
    final ranking = ref.watch(_rankingProvider(query));
    final value = ranking.valueOrNull;
    final rows = (value?['top'] as List?)?.cast<Map>() ?? const <Map>[];
    final mine = value?['mine'] as Map?;
    return RefreshIndicator(
      onRefresh: () async => ref.refresh(_rankingProvider(query).future),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            vmLocalized(title, ml: s.ml),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: () async {
              await context.push('/quiz/$quizId');
              if (mounted) ref.invalidate(_rankingProvider(query));
            },
            child: Text(s.t('Take the challenge', 'ചലഞ്ച് എഴുതൂ')),
          ),
          Text(
            s.t(
              'Only your first try counts. Others see your nickname only.',
              'ആദ്യ ശ്രമം മാത്രം. വിളിപ്പേര് മാത്രം കാണിക്കും.',
            ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
          NicknameButton(
            onSaved: () => ref.invalidate(_rankingProvider(query)),
          ),
          DropdownButton<String?>(
            value: _district,
            isExpanded: true,
            items: [
              DropdownMenuItem<String?>(
                value: null,
                child: Text(s.t('All districts', 'എല്ലാ ജില്ലകളും')),
              ),
              for (final d in keralaDistricts)
                DropdownMenuItem<String?>(value: d, child: Text(d)),
            ],
            onChanged: (v) => setState(() => _district = v),
          ),
          if (ranking.isLoading) const LinearProgressIndicator(),
          if (ranking.hasError)
            TextButton(
              onPressed: () => ref.invalidate(_rankingProvider(query)),
              child: Text(
                s.ageBlockMessage(ranking.error!) ??
                    s.t(
                      'Ranking did not load. Retry',
                      'റാങ്ക് ലോഡ് ആയില്ല. വീണ്ടും ശ്രമിക്കൂ',
                    ),
              ),
            ),
          if (value != null && rows.isEmpty)
            Text(s.t('No one has finished yet.', 'ആരും എഴുതിയിട്ടില്ല.')),
          if (mine != null)
            Text(
              s.t(
                'Your rank: ${mine['rank']} of ${value!['total']}',
                'നിങ്ങളുടെ റാങ്ക്: ${mine['rank']} / ${value['total']}',
              ),
              style: Theme.of(context).textTheme.titleSmall,
            ),
          for (final r in rows)
            ListTile(
              contentPadding: EdgeInsets.zero,
              selected: r['me'] == true,
              leading: Text('${r['rank']}'),
              title: Text('${r['name']}'),
              trailing: Text('${r['score']}'),
            ),
        ],
      ),
    );
  }
}
