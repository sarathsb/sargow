import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/child_plan_api.dart';

/// A parent's view of the child's study plan. Shows nothing while loading, on error, or when there is no plan.
class ChildPlanCard extends ConsumerWidget {
  const ChildPlanCard({super.key, required this.childId});
  final String childId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final plan = ref.watch(childPlanProvider(childId)).valueOrNull;
    if (plan == null) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    final next = plan.nextExamDate == null
        ? null
        : DateTime.tryParse(plan.nextExamDate!);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: VmCard(
        key: const Key('child-plan-card'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t('Study plan', 'പഠന പ്ലാൻ'),
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            if (plan.paused)
              Text(s.t('The plan is paused.', 'പ്ലാൻ നിർത്തിവെച്ചിരിക്കുന്നു.'))
            else ...[
              LinearProgressIndicator(
                value: plan.percent / 100,
                minHeight: 8,
                borderRadius: BorderRadius.circular(8),
              ),
              const SizedBox(height: 6),
              Text(
                s.t(
                  '${plan.percent}% done (${plan.done} of ${plan.total} tasks)',
                  '${plan.percent}% പൂർത്തിയായി (${plan.total} ടാസ്കിൽ ${plan.done})',
                ),
              ),
            ],
            if (next != null)
              Text(
                s.t(
                  '${plan.daysLeft} days to the next exam (${MaterialLocalizations.of(context).formatMediumDate(next)})',
                  'അടുത്ത പരീക്ഷയ്ക്ക് ${plan.daysLeft} ദിവസം (${MaterialLocalizations.of(context).formatMediumDate(next)})',
                ),
              ),
            if (plan.today.isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(s.t('Today', 'ഇന്ന്'), style: theme.textTheme.titleSmall),
              for (final t in plan.today)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Row(
                    children: [
                      Icon(
                        t.done
                            ? CupertinoIcons.checkmark_circle_fill
                            : CupertinoIcons.circle,
                        size: 18,
                        color: t.done ? theme.colorScheme.primary : null,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(s.ml ? (t.titleMl ?? t.title) : t.title),
                      ),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
