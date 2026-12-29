import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../progress/data/coach_api.dart';
import '../../study_material/presentation/viewers/material_opener.dart';
import '../data/exam_prep_api.dart';

/// Timed papers and PDF papers together, newest year first. A PDF has a `kind`.
final _papersProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, String>((ref, slug) async {
      final api = ref.watch(examPrepApiProvider);
      final (timed, pdfs) = await (api.papers(slug), api.pdfPapers(slug)).wait;
      int year(Map<String, dynamic> p) =>
          (p['paperYear'] as num?)?.toInt() ?? 0;
      return [...timed, ...pdfs]..sort((a, b) => year(b).compareTo(year(a)));
    });

final _mostAskedProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, String>(
      (ref, slug) => ref.watch(examPrepApiProvider).mostAsked(slug),
    );

final _noticesProvider = FutureProvider.autoDispose
    .family<List<Map<String, dynamic>>, String?>(
      (ref, slug) => ref.watch(examPrepApiProvider).notices(slug),
    );

/// A titled list with loading, error with retry, and empty states.
class _ListPage extends ConsumerWidget {
  const _ListPage({
    required this.title,
    required this.items,
    required this.onRetry,
    required this.empty,
    required this.row,
    this.header,
    this.filters,
  });

  final String title;
  final AsyncValue<List<Map<String, dynamic>>> items;
  final VoidCallback onRetry;
  final String empty;
  final Widget Function(Map<String, dynamic>) row;
  final String? header;
  final Widget? filters;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final list = items.valueOrNull ?? const [];
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: AsyncStateView(
        loading: items.isLoading,
        error: items.hasError
            ? s.t('Could not load. Check your connection.', 'ലോഡ് ആയില്ല.')
            : null,
        onRetry: onRetry,
        isEmpty: items.hasValue && list.isEmpty,
        emptyTitle: empty,
        emptyMessage: '',
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (header != null) Text(header!),
            ?filters,
            for (final item in list) row(item),
          ],
        ),
      ),
    );
  }
}

class ExamPapersScreen extends ConsumerStatefulWidget {
  const ExamPapersScreen({super.key});

  @override
  ConsumerState<ExamPapersScreen> createState() => _ExamPapersScreenState();
}

class _ExamPapersScreenState extends ConsumerState<ExamPapersScreen> {
  String? _subjectId;

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final slug = ref.watch(prepTrackProvider) ?? '';
    final papers = ref.watch(_papersProvider(slug));
    final subjects = {
      for (final p in papers.valueOrNull ?? const <Map<String, dynamic>>[])
        if (p['subject'] case final Map subject) subject['id']: subject['name'],
    };
    // A refresh can drop the chosen subject; show everything then.
    final chosen = subjects.containsKey(_subjectId) ? _subjectId : null;
    return _ListPage(
      title: s.t('Exam papers', 'പരീക്ഷാ പേപ്പറുകൾ'),
      items: papers.whenData(
        (list) => [
          for (final p in list)
            if (chosen == null || (p['subject'] as Map?)?['id'] == chosen) p,
        ],
      ),
      onRetry: () => ref.invalidate(_papersProvider(slug)),
      empty: s.t('No papers yet', 'പേപ്പറുകൾ ഇല്ല'),
      filters: subjects.isEmpty
          ? null
          : Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(s.t('All', 'എല്ലാം')),
                  selected: chosen == null,
                  onSelected: (_) => setState(() => _subjectId = null),
                ),
                for (final e in subjects.entries)
                  ChoiceChip(
                    label: Text(vmLocalized(e.value, ml: s.ml)),
                    selected: chosen == e.key,
                    onSelected: (_) =>
                        setState(() => _subjectId = e.key as String),
                  ),
              ],
            ),
      row: (p) {
        final isPdf = p['kind'] != null;
        final kind = p['paperType'] == 'PREVIOUS'
            ? s.t('Previous year', 'മുൻ വർഷം')
            : s.t('Model', 'മാതൃക');
        final minutes = (((p['durationSec'] as num?) ?? 0) / 60).round();
        final title = vmLocalized(p['title'], ml: s.ml);
        return ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(title),
          subtitle: Text(
            [
              kind,
              if (p['paperYear'] != null) '${p['paperYear']}',
              if (isPdf) ...[
                if (p['subject'] case final Map subject)
                  vmLocalized(subject['name'], ml: s.ml),
                'PDF',
              ] else ...[
                s.t('$minutes min', '$minutes മിനിറ്റ്'),
                s.t('${p['totalMarks']} marks', '${p['totalMarks']} മാർക്ക്'),
              ],
              if (p['isPremium'] == true) s.t('Premium', 'പ്രീമിയം'),
            ].join(' · '),
          ),
          trailing: const Icon(CupertinoIcons.chevron_forward, size: 16),
          onTap: () => isPdf
              ? openMaterial(context, ref, id: p['id'] as String, title: title)
              : context.push('/mock-test/${p['id']}'),
        );
      },
    );
  }
}

class MostAskedScreen extends ConsumerWidget {
  const MostAskedScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final slug = ref.watch(prepTrackProvider) ?? '';
    return _ListPage(
      title: s.t('Most asked', 'കൂടുതൽ ചോദിക്കുന്നവ'),
      items: ref.watch(_mostAskedProvider(slug)),
      onRetry: () => ref.invalidate(_mostAskedProvider(slug)),
      empty: s.t('No past questions yet', 'മുൻ ചോദ്യങ്ങൾ ഇല്ല'),
      header: s.t(
        'Counted from the past questions in Sargow. It does not predict the next paper.',
        'Sargow-ലെ മുൻ ചോദ്യങ്ങളിൽ നിന്ന് എണ്ണിയത്. അടുത്ത പേപ്പർ പ്രവചിക്കുന്നില്ല.',
      ),
      row: (t) {
        final years = (t['years'] as List).join(', ');
        return ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(vmLocalized(t['name'], ml: s.ml)),
          subtitle: Text(
            '${vmLocalized(t['subjectName'], ml: s.ml)} · '
            '${s.t('${t['count']} questions', '${t['count']} ചോദ്യങ്ങൾ')}'
            ' · $years',
          ),
          trailing: const Icon(CupertinoIcons.chevron_forward, size: 16),
          onTap: () => context.push('/chapter/$slug/${t['topicId']}'),
        );
      },
    );
  }
}

class ExamDatesScreen extends ConsumerWidget {
  const ExamDatesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    // Without a chosen exam (opened from a reminder) every date is listed.
    final slug = ref.watch(prepTrackProvider);
    return _ListPage(
      title: s.t('Exam dates', 'പരീക്ഷാ തീയതികൾ'),
      items: ref.watch(_noticesProvider(slug)),
      onRetry: () => ref.invalidate(_noticesProvider(slug)),
      empty: s.t('No dates yet', 'തീയതികൾ ഇല്ല'),
      header: s.t(
        'Always check the official notice. Turn on the bell to be reminded.',
        'ഔദ്യോഗിക അറിയിപ്പ് പരിശോധിക്കുക. ഓർമ്മിപ്പിക്കാൻ ബെൽ ഓണാക്കൂ.',
      ),
      row: (n) {
        final kind = switch (n['kind']) {
          'APPLY_LAST' => s.t('Last date to apply', 'അപേക്ഷ അവസാന തീയതി'),
          'EXAM' => s.t('Exam day', 'പരീക്ഷാ ദിവസം'),
          'SCHOLARSHIP' => s.t(
            'Scholarship last date',
            'സ്കോളർഷിപ്പ് അവസാന തീയതി',
          ),
          'FEE_LAST' => s.t('Fee last date', 'ഫീസ് അവസാന തീയതി'),
          _ => s.t('Result day', 'ഫല ദിവസം'),
        };
        final following = n['following'] == true;
        final date = (n['date'] as String).substring(0, 10).split('-');
        return ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(vmLocalized(n['title'], ml: s.ml)),
          subtitle: Text('$kind · ${date[2]}/${date[1]}/${date[0]}'),
          trailing: IconButton(
            tooltip: following
                ? s.t('Stop reminding me', 'ഓർമ്മിപ്പിക്കേണ്ട')
                : s.t('Remind me', 'ഓർമ്മിപ്പിക്കൂ'),
            icon: Icon(
              following ? CupertinoIcons.bell_fill : CupertinoIcons.bell,
            ),
            onPressed: () async {
              final overlay = Overlay.of(context, rootOverlay: true);
              try {
                await ref
                    .read(examPrepApiProvider)
                    .follow(n['id'] as String, !following);
                ref.invalidate(_noticesProvider(slug));
              } catch (_) {
                VmToast.showOn(
                  overlay,
                  s.t('Could not save the reminder.', 'സേവ് ചെയ്യാനായില്ല.'),
                  type: VmToastType.error,
                );
              }
            },
          ),
        );
      },
    );
  }
}

/// Aim per subject against quiz accuracy so far.
class TargetScreen extends ConsumerWidget {
  const TargetScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final coach = ref.watch(coachProvider);
    final targets = ref.watch(targetsProvider);
    return _ListPage(
      title: s.t('My A+ target', 'എന്റെ A+ ലക്ഷ്യം'),
      items: coach.whenData((data) => data?.subjects ?? const []),
      onRetry: () => ref.invalidate(coachProvider),
      empty: s.t('Take a quiz to start tracking', 'ഒരു ക്വിസ് ചെയ്ത് തുടങ്ങൂ'),
      header: s.t(
        'This is your quiz accuracy, not a predicted grade.',
        'ഇത് ക്വിസുകളിലെ കൃത്യതയാണ്, ഗ്രേഡ് പ്രവചനമല്ല.',
      ),
      row: (subject) {
        final id = subject['subjectId'] as String;
        final now = (subject['accuracy'] as num).toInt();
        final target = targets[id] ?? 90;
        final gap = target - now;
        return Padding(
          padding: const EdgeInsets.only(top: 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                vmLocalized(subject['name'], ml: s.ml),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 6),
              LinearProgressIndicator(value: (now / target).clamp(0, 1)),
              const SizedBox(height: 4),
              Text(
                gap <= 0
                    ? s.t(
                        'Now $now%, target $target% reached',
                        'ഇപ്പോൾ $now%, ലക്ഷ്യം $target% നേടി',
                      )
                    : s.t(
                        'Now $now%, target $target%: $gap% to go',
                        'ഇപ്പോൾ $now%, ലക്ഷ്യം $target%: ഇനി $gap%',
                      ),
              ),
              Wrap(
                spacing: 8,
                children: [
                  for (final percent in const [60, 70, 80, 90])
                    ChoiceChip(
                      label: Text('$percent%'),
                      selected: target == percent,
                      onSelected: (_) =>
                          ref.read(targetsProvider.notifier).set(id, percent),
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
