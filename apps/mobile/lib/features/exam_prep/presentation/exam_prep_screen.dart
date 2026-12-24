import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../study_material/presentation/viewers/material_opener.dart';
import '../data/exam_prep_api.dart';

import '../../../core/ui/loading.dart';
/// Everything for one exam: current affairs, papers, most asked, dates,
/// the 30 day plan, sheets and the target tracker.
class ExamPrepScreen extends ConsumerWidget {
  const ExamPrepScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final title = Text(s.t('Exam prep', 'പരീക്ഷാ ഒരുക്കം'));
    if (ref.watch(sessionProvider).isDemo) {
      return Scaffold(
        appBar: AppBar(title: title),
        body: Center(
          child: Text(s.t('Sign in to use exam prep.', 'സൈൻ ഇൻ ചെയ്യൂ.')),
        ),
      );
    }
    final tracks = ref.watch(prepTracksProvider);
    final chosen = ref.watch(prepTrackProvider);
    final list = tracks.valueOrNull ?? const [];
    final track = list.where((t) => t['slug'] == chosen).firstOrNull;
    return Scaffold(
      appBar: AppBar(title: title),
      body: AsyncStateView(
        loading: tracks.isLoading,
        error: tracks.hasError
            ? s.t('Could not load exams.', 'പരീക്ഷകൾ ലോഡ് ചെയ്യാനായില്ല.')
            : null,
        onRetry: () => ref.invalidate(prepTracksProvider),
        isEmpty: tracks.hasValue && list.isEmpty,
        emptyTitle: s.t('No exams yet', 'പരീക്ഷകൾ ഇല്ല'),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(s.t('Which exam are you preparing for?', 'ഏത് പരീക്ഷയാണ്?')),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final t in list)
                  ChoiceChip(
                    label: Text(vmLocalized(t['name'], ml: s.ml)),
                    selected: t['slug'] == chosen,
                    onSelected: (_) => ref
                        .read(prepTrackProvider.notifier)
                        .choose(t['slug'] as String),
                  ),
              ],
            ),
            if (track != null) ...[
              const SizedBox(height: 12),
              _CurrentAffairs(examId: track['id'] as String),
              _Link(
                CupertinoIcons.doc_text,
                s.t('Previous and model papers', 'മുൻ വർഷ, മാതൃകാ പേപ്പറുകൾ'),
                () => context.push('/exam-papers'),
              ),
              _Link(
                CupertinoIcons.rosette,
                s.t('Daily challenge and rank', 'ഇന്നത്തെ ചലഞ്ചും റാങ്കും'),
                () => context.push('/challenge'),
              ),
              _Link(
                CupertinoIcons.question_circle,
                s.t('Practise past questions', 'മുൻ ചോദ്യങ്ങൾ പരിശീലിക്കാം'),
                () => context.push('/past-practice'),
              ),
              _Link(
                CupertinoIcons.rectangle_stack,
                s.t('Revision cards', 'റിവിഷൻ കാർഡുകൾ'),
                () => context.push('/revision'),
              ),
              _Link(
                CupertinoIcons.flame,
                s.t('Most asked chapters', 'കൂടുതൽ ചോദിക്കുന്ന അധ്യായങ്ങൾ'),
                () => context.push('/most-asked'),
              ),
              _Link(
                CupertinoIcons.calendar,
                s.t('Exam dates and last dates', 'പരീക്ഷാ, അവസാന തീയതികൾ'),
                () => context.push('/exam-dates'),
              ),
              _Link(
                CupertinoIcons.scope,
                s.t('My A+ target', 'എന്റെ A+ ലക്ഷ്യം'),
                () => context.push('/target'),
              ),
              _Link(
                CupertinoIcons.percent,
                s.t('Marks calculator', 'മാർക്ക് കണക്ക്'),
                () => context.push('/marks'),
              ),
              _FinalPlanButton(trackSlug: track['slug'] as String),
              _Sheets(examId: track['id'] as String),
            ],
          ],
        ),
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link(this.icon, this.label, this.onTap);

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ListTile(
    contentPadding: EdgeInsets.zero,
    leading: Icon(icon),
    title: Text(label),
    trailing: const Icon(CupertinoIcons.chevron_forward, size: 16),
    onTap: onTap,
  );
}

final _currentAffairsProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>?, String>(
      (ref, examId) => ref.watch(examPrepApiProvider).currentAffairs(examId),
    );

class _CurrentAffairs extends ConsumerWidget {
  const _CurrentAffairs({required this.examId});

  final String examId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final quiz = ref.watch(_currentAffairsProvider(examId));
    if (quiz.hasError) {
      return TextButton(
        onPressed: () => ref.invalidate(_currentAffairsProvider(examId)),
        child: Text(
          s.t(
            'Current affairs did not load. Retry',
            'ലോഡ് ആയില്ല. വീണ്ടും ശ്രമിക്കൂ',
          ),
        ),
      );
    }
    final data = quiz.valueOrNull;
    if (data == null) return const SizedBox.shrink();
    return _Link(
      CupertinoIcons.news,
      vmLocalized(data['title'], ml: s.ml),
      () => context.push('/quiz/${data['id']}'),
    );
  }
}

class _FinalPlanButton extends ConsumerStatefulWidget {
  const _FinalPlanButton({required this.trackSlug});

  final String trackSlug;

  @override
  ConsumerState<_FinalPlanButton> createState() => _FinalPlanButtonState();
}

class _FinalPlanButtonState extends ConsumerState<_FinalPlanButton> {
  bool _busy = false;

  Future<void> _make() async {
    final s = ref.read(appStringsProvider);
    final overlay = Overlay.of(context, rootOverlay: true);
    setState(() => _busy = true);
    try {
      final added = await ref
          .read(examPrepApiProvider)
          .makeFinalPlan(widget.trackSlug);
      VmToast.showOn(
        overlay,
        added == 0
            ? s.t('No chapters to plan yet.', 'അധ്യായങ്ങൾ ഇല്ല.')
            : s.t(
                '$added tasks added to your planner',
                '$added ജോലികൾ പ്ലാനറിൽ ചേർത്തു',
              ),
        type: added == 0 ? VmToastType.info : VmToastType.success,
      );
      if (added > 0 && mounted) context.push('/planner');
    } catch (_) {
      VmToast.showOn(
        overlay,
        s.t('Could not make the plan.', 'പദ്ധതി ഉണ്ടാക്കാനായില്ല.'),
        type: VmToastType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: FilledButton(
        onPressed: _busy ? null : _make,
        child: VmBusy(busy: _busy, child: Text(s.t('Make my last 30 days plan', 'അവസാന 30 ദിന പദ്ധതി'))),
      ),
    );
  }
}

final _sheetsProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, String>(
      (ref, examId) => ref.watch(examPrepApiProvider).formulaSheets(examId),
    );

class _Sheets extends ConsumerWidget {
  const _Sheets({required this.examId});

  final String examId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final sheets = ref.watch(_sheetsProvider(examId));
    if (sheets.hasError) {
      return TextButton(
        onPressed: () => ref.invalidate(_sheetsProvider(examId)),
        child: Text(
          s.t(
            'Formula sheets did not load. Retry',
            'ലോഡ് ആയില്ല. വീണ്ടും ശ്രമിക്കൂ',
          ),
        ),
      );
    }
    final items = sheets.valueOrNull ?? const [];
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        Text(
          s.t('Formula and definition sheets', 'സൂത്രവാക്യ ഷീറ്റുകൾ'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        for (final m in items)
          _Link(
            CupertinoIcons.function,
            vmLocalized(m['title'], ml: s.ml),
            () => openMaterial(
              context,
              ref,
              id: m['id'] as String,
              title: vmLocalized(m['title'], ml: s.ml),
            ),
          ),
      ],
    );
  }
}
