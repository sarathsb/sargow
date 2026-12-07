import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../quizzes/presentation/widgets/share_result.dart';

/// The picture a learner shares for their leaderboard place. It shows the
/// avatar, rank, score and period only, never a name (many learners are
/// children).
class RankShareCard extends ConsumerWidget {
  const RankShareCard({
    super.key,
    required this.rank,
    required this.score,
    required this.periodLabel,
    this.avatarLabel,
    this.district,
  });

  final int rank;
  final String score;
  final String periodLabel;

  /// Avatar picture or initials; initials are left out to keep names off.
  final String? avatarLabel;
  final String? district;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(24, 28, 24, 20),
      decoration: BoxDecoration(
        gradient: VmColors.heroGradient,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (avatarLabel != null)
            Text(avatarLabel!, style: const TextStyle(fontSize: 56)),
          const SizedBox(height: 8),
          Text(
            '#$rank',
            style: const TextStyle(
              color: VmColors.marigold,
              fontSize: 52,
              fontWeight: FontWeight.w700,
            ),
          ),
          Text(
            district == null
                ? s.t('on the Sargow leaderboard', 'Sargow ലീഡർബോർഡിൽ')
                : s.t('in $district on Sargow', 'Sargow-ൽ $district ജില്ലയിൽ'),
            textAlign: TextAlign.center,
            style: const TextStyle(color: VmColors.paper, fontSize: 16),
          ),
          const SizedBox(height: 4),
          Text(
            '$periodLabel · ${s.t('$score points', '$score പോയിന്റ്')}',
            style: const TextStyle(color: VmColors.paper, fontSize: 14),
          ),
          const SizedBox(height: 20),
          Text(
            '${AppStrings.appName} · ${s.tagline}',
            textAlign: TextAlign.center,
            style: const TextStyle(color: VmColors.paper, fontSize: 12),
          ),
        ],
      ),
    );
  }
}

/// Bottom sheet with the rank card and its share button.
Future<void> showRankShareSheet(BuildContext context, RankShareCard card) {
  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
        child: ShareResult(child: card),
      ),
    ),
  );
}
