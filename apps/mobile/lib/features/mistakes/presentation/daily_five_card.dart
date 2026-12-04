import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/mistakes_api.dart';

/// Home entry for revision. Hidden until there is something in the book, and
/// hidden on a failed load: Home never breaks because of it.
class DailyFiveCard extends ConsumerWidget {
  const DailyFiveCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final book = ref.watch(mistakeBookProvider).valueOrNull;
    if (book == null || book.total == 0) return const SizedBox.shrink();
    final today = book.dailyFive.length;
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: VmActionTile(
        icon: CupertinoIcons.arrow_counterclockwise,
        title: today > 0
            ? s.t('Revise $today today', 'ഇന്ന് $today എണ്ണം ആവർത്തിക്കുക')
            : s.t('Mistake book', 'തെറ്റുകളുടെ പുസ്തകം'),
        subtitle: s.t(
          '${book.total} in your mistake book',
          'പുസ്തകത്തിൽ ${book.total}',
        ),
        onTap: () => context.push(today > 0 ? '/daily-five' : '/mistakes'),
      ),
    );
  }
}
