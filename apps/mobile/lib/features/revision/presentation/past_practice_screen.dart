import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../exam_prep/data/exam_prep_api.dart';
import '../../report/presentation/report_sheet.dart';
import '../data/revision_api.dart';

final _pastProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, (String, int?, String?)>(
      (ref, q) =>
          ref.watch(revisionApiProvider).pastQuestions(q.$1, q.$2, q.$3),
    );

/// Previous year questions, untimed, marked one at a time.
class PastPracticeScreen extends ConsumerStatefulWidget {
  const PastPracticeScreen({super.key});

  @override
  ConsumerState<PastPracticeScreen> createState() => _PastPracticeScreenState();
}

class _PastPracticeScreenState extends ConsumerState<PastPracticeScreen> {
  int? _year;
  String? _topicId;

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final query = (ref.watch(prepTrackProvider) ?? '', _year, _topicId);
    final chapters =
        (ref
                .watch(_pastProvider((query.$1, null, null)))
                .valueOrNull?['chapters']
            as List?) ??
        const [];
    final data = ref.watch(_pastProvider(query));
    final years = (data.valueOrNull?['years'] as List?) ?? const [];
    final questions = (data.valueOrNull?['questions'] as List?) ?? const [];
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Past questions', 'മുൻ വർഷ ചോദ്യങ്ങൾ'))),
      body: AsyncStateView(
        loading: data.isLoading,
        error: data.hasError
            ? s.t('Could not load. Check your connection.', 'ലോഡ് ആയില്ല.')
            : null,
        onRetry: () => ref.invalidate(_pastProvider(query)),
        isEmpty: data.hasValue && questions.isEmpty,
        emptyTitle: s.t('No past questions yet', 'ചോദ്യങ്ങൾ ഇല്ല'),
        emptyMessage: '',
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (chapters.isNotEmpty)
              DropdownButton<String?>(
                value: _topicId,
                isExpanded: true,
                items: [
                  DropdownMenuItem<String?>(
                    value: null,
                    child: Text(s.t('All chapters', 'എല്ലാ അധ്യായങ്ങളും')),
                  ),
                  for (final c in chapters.cast<Map>())
                    DropdownMenuItem<String?>(
                      value: c['id'] as String,
                      child: Text(vmLocalized(c['name'], ml: s.ml)),
                    ),
                ],
                onChanged: (v) => setState(() {
                  _topicId = v;
                  _year = null;
                }),
              ),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: Text(s.t('All years', 'എല്ലാ വർഷവും')),
                  selected: _year == null,
                  onSelected: (_) => setState(() => _year = null),
                ),
                for (final y in years)
                  ChoiceChip(
                    label: Text('${(y as Map)['year']} (${y['count']})'),
                    selected: _year == y['year'],
                    onSelected: (_) => setState(() => _year = y['year'] as int),
                  ),
              ],
            ),
            for (final q in questions)
              PastQuestionCard(
                key: ValueKey((q as Map)['id']),
                question: Map<String, dynamic>.from(q),
              ),
          ],
        ),
      ),
    );
  }
}

class PastQuestionCard extends ConsumerStatefulWidget {
  const PastQuestionCard({super.key, required this.question});

  final Map<String, dynamic> question;

  @override
  ConsumerState<PastQuestionCard> createState() => _PastQuestionCardState();
}

class _PastQuestionCardState extends ConsumerState<PastQuestionCard>
    with AutomaticKeepAliveClientMixin {
  final _chosen = <String>{};
  Map<String, dynamic>? _result;
  bool _busy = false;

  // Scrolling away must not forget an answered question.
  @override
  bool get wantKeepAlive => true;

  Future<void> _check() async {
    final s = ref.read(appStringsProvider);
    final overlay = Overlay.of(context, rootOverlay: true);
    setState(() => _busy = true);
    try {
      final result = await ref
          .read(revisionApiProvider)
          .check(widget.question['id'] as String, _chosen.toList());
      if (mounted) setState(() => _result = result);
    } catch (_) {
      VmToast.showOn(
        overlay,
        s.t('Could not check the answer.', 'പരിശോധിക്കാനായില്ല.'),
        type: VmToastType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final s = ref.watch(appStringsProvider);
    final q = widget.question;
    final result = _result;
    final correct = ((result?['correctKeys'] as List?) ?? const []).toSet();
    final explanation = result?['explanation'] == null
        ? ''
        : vmLocalized(result!['explanation'], ml: s.ml);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              [
                '${q['year']}',
                if (q['paperCode'] != null) '${q['paperCode']}',
              ].join(' · '),
              style: Theme.of(context).textTheme.bodySmall,
            ),
            Text(vmLocalized(q['stem'], ml: s.ml)),
            for (final o in (q['options'] as List).cast<Map>())
              ListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                selected: _chosen.contains(o['key']),
                leading: Icon(
                  result == null
                      ? (_chosen.contains(o['key'])
                            ? CupertinoIcons.largecircle_fill_circle
                            : CupertinoIcons.circle)
                      : correct.contains(o['key'])
                      ? CupertinoIcons.checkmark_circle_fill
                      : _chosen.contains(o['key'])
                      ? CupertinoIcons.xmark_circle_fill
                      : CupertinoIcons.circle,
                ),
                title: Text(vmLocalized(o['text'], ml: s.ml)),
                onTap: result != null
                    ? null
                    : () => setState(() {
                        final key = o['key'] as String;
                        // Tap again to unpick: some questions take two.
                        if (!_chosen.remove(key)) _chosen.add(key);
                      }),
              ),
            if (result == null)
              FilledButton(
                onPressed: _chosen.isEmpty || _busy ? null : _check,
                child: Text(s.t('Check', 'പരിശോധിക്കൂ')),
              )
            else ...[
              Text(
                result['correct'] == true
                    ? s.t('Correct', 'ശരി')
                    : s.t('Not correct', 'തെറ്റ്'),
                style: Theme.of(context).textTheme.titleSmall,
              ),
              if (explanation.isNotEmpty) Text(explanation),
              if (result['correct'] != true)
                Text(
                  s.t('Added to your mistake book.', 'തെറ്റുകളിൽ ചേർത്തു.'),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
            ],
            ReportQuestionButton(questionId: q['id'] as String),
          ],
        ),
      ),
    );
  }
}
