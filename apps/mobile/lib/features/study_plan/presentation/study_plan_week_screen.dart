import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/ui/loading.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/study_plan_api.dart';
import 'study_plan_wizard_screen.dart' show weekdayName;

final studyWeekProvider = FutureProvider.autoDispose<List<WeekDay>>(
  (ref) => ref.watch(studyPlanApiProvider).week(),
);

/// Today and the next six days of the plan.
class StudyPlanWeekScreen extends ConsumerWidget {
  const StudyPlanWeekScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    final mat = MaterialLocalizations.of(context);

    String dayTitle(int index, String raw) {
      final date = DateTime.tryParse(raw);
      if (date == null) return raw;
      final name = index == 0
          ? s.t('Today', 'ഇന്ന്')
          : weekdayName(s, date.weekday % 7);
      return '$name · ${mat.formatShortMonthDay(date)}';
    }

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(s.t('This week', 'ഈ ആഴ്ച'))),
      body: ref
          .watch(studyWeekProvider)
          .when(
            loading: () => const VmLoading(),
            error: (_, _) => Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(s.t('Could not load the week.', 'ആഴ്ചയിലെ പ്ലാൻ ലോഡ് ചെയ്യാനായില്ല.')),
                  TextButton(
                    onPressed: () => ref.invalidate(studyWeekProvider),
                    child: Text(s.t('Try again', 'വീണ്ടും ശ്രമിക്കുക')),
                  ),
                ],
              ),
            ),
            data: (days) => ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                for (final (index, day) in days.indexed) ...[
                  Text(dayTitle(index, day.date), style: theme.textTheme.titleMedium),
                  if (day.tasks.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Text(s.t('Nothing planned', 'ഒന്നും പ്ലാൻ ചെയ്തിട്ടില്ല')),
                    ),
                  for (final t in day.tasks)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        t.done ? CupertinoIcons.checkmark_circle_fill : CupertinoIcons.circle,
                        semanticLabel: t.done
                            ? s.t('Done', 'പൂർത്തിയായി')
                            : s.t('Not done', 'ബാക്കി'),
                      ),
                      title: Text(s.ml ? (t.titleMl ?? t.title) : t.title),
                      subtitle: t.durationMin == null
                          ? null
                          : Text(s.t('${t.durationMin} min', '${t.durationMin} മിനിറ്റ്')),
                      onTap: t.route == null
                          ? null
                          : () async {
                              await context.push(t.route!);
                              ref.invalidate(studyWeekProvider);
                            },
                    ),
                  const SizedBox(height: 12),
                ],
              ],
            ),
          ),
    );
  }
}
