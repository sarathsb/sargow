import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/i18n/app_strings.dart';
import '../../../../core/ui/vm_widgets.dart';
import '../../data/quiz_models.dart';

/// Rank among learners who took the same mock paper. Names nobody.
class StandingCard extends ConsumerWidget {
  const StandingCard({super.key, required this.standing});

  final MockStanding standing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final p = standing.percentile;
    final percent = p == p.roundToDouble() ? '${p.toInt()}' : p.toStringAsFixed(1);
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            s.t(
              'Rank ${standing.rank} of ${standing.total}',
              'റാങ്ക് ${standing.rank} / ${standing.total}',
            ),
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 4),
          Text(
            s.t(
              'Ahead of $percent% of the others',
              'മറ്റുള്ളവരിൽ $percent% പേരെക്കാൾ മുന്നിൽ',
            ),
          ),
        ],
      ),
    );
  }
}
