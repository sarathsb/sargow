import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/study_plan_api.dart';

/// Every chapter of the plan's subjects. Chapters you studied are ticked by themselves;
/// tap an unticked one to mark it done by hand (for chapters you learned from your textbook).
class StudyPlanChaptersScreen extends ConsumerWidget {
  const StudyPlanChaptersScreen({super.key});

  Future<void> _tick(BuildContext context, WidgetRef ref, ChapterRow row) async {
    final s = ref.read(appStringsProvider);
    final id = row.itemId;
    if (id == null) return;
    try {
      await ref.read(studyPlanApiProvider).markItemDone(id);
      ref.invalidate(studyChaptersProvider);
      ref.invalidate(studyPlanProvider);
    } catch (_) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            s.t('Could not save. Try again.', 'സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.'),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final groups = ref.watch(studyChaptersProvider);
    final mat = MaterialLocalizations.of(context);
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(s.t('Chapter checklist', 'അധ്യായ ചെക്ക്‌ലിസ്റ്റ്')),
      ),
      body: AsyncStateView(
        loading: groups.isLoading,
        error: groups.hasError
            ? s.t('Could not load chapters.', 'അധ്യായങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.')
            : null,
        onRetry: () => ref.invalidate(studyChaptersProvider),
        isEmpty: groups.valueOrNull?.isEmpty ?? false,
        emptyTitle: s.t('No chapters yet', 'അധ്യായങ്ങൾ ഇല്ല'),
        emptyMessage: s.t(
          'Chapters appear here once they are published.',
          'പ്രസിദ്ധീകരിച്ചാൽ ഇവിടെ കാണാം.',
        ),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            Text(
              s.t(
                'Compare with your textbook. Chapters you study here tick themselves.',
                'പാഠപുസ്തകവുമായി ഒത്തുനോക്കൂ. ഇവിടെ പഠിക്കുന്ന അധ്യായങ്ങൾ തനിയെ ടിക്ക് ആകും.',
              ),
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 12),
            for (final g in groups.valueOrNull ?? const <ChapterGroup>[]) ...[
              Text(
                vmLocalized(g.name, ml: s.ml),
                style: theme.textTheme.titleMedium,
              ),
              const SizedBox(height: 6),
              for (final c in g.chapters)
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: c.done,
                  // Only a chapter with a planned item can be ticked by hand.
                  onChanged: c.done || c.itemId == null
                      ? null
                      : (_) => _tick(context, ref, c),
                  title: Text(vmLocalized(c.name, ml: s.ml)),
                  subtitle: c.plannedOn == null
                      ? null
                      : Text(
                          s.t(
                            'Planned ${mat.formatMediumDate(DateTime.parse(c.plannedOn!))}',
                            'പ്ലാൻ ${mat.formatMediumDate(DateTime.parse(c.plannedOn!))}',
                          ),
                        ),
                ),
              const SizedBox(height: 12),
            ],
          ],
        ),
      ),
    );
  }
}
