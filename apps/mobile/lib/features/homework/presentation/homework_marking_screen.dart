import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/loading.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/homework_api.dart';
import 'homework_widgets.dart';

/// Marks from ticked points, the same sum the server does.
int marksFromPoints(int ticked, int total, int maxMarks) =>
    total == 0 ? 0 : (maxMarks * ticked / total).round();

/// A teacher marks the handed-in answers of one homework. For a written
/// question they tick the model answer's points and the marks follow;
/// otherwise they type the marks.
class HomeworkMarkingScreen extends ConsumerStatefulWidget {
  const HomeworkMarkingScreen({
    super.key,
    required this.orgId,
    required this.id,
  });

  final String orgId;
  final String id;

  @override
  ConsumerState<HomeworkMarkingScreen> createState() =>
      _HomeworkMarkingScreenState();
}

class _HomeworkMarkingScreenState extends ConsumerState<HomeworkMarkingScreen> {
  Homework? _h;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    setState(() => _error = null);
    try {
      final h = await ref
          .read(homeworkApiProvider)
          .get(widget.orgId, widget.id);
      if (!mounted) return;
      setState(() => _h = h);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = s.t(
          'Could not load this homework.',
          'ഈ ഹോംവർക്ക് ലോഡ് ചെയ്യാനായില്ല.',
        ),
      );
    }
  }

  Future<void> _mark(Homework h, HomeworkSubmission sub) async {
    final saved = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => _MarkSheet(orgId: widget.orgId, homework: h, sub: sub),
    );
    if (saved == true && mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final h = _h;
    final handedIn = [
      for (final sub in h?.submissions ?? const <HomeworkSubmission>[])
        if (sub.submitted) sub,
    ];
    final toMark = handedIn.where((x) => !x.marked).length;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Mark homework', 'ഹോംവർക്ക് മാർക്കിടാം'))),
      body: AsyncStateView(
        loading: h == null && _error == null,
        error: _error,
        onRetry: _load,
        child: h == null
            ? const SizedBox.shrink()
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    Text(
                      h.title,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    if (h.question != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        vmLocalized(h.question!.stem, ml: s.ml),
                        style: const TextStyle(height: 1.4),
                      ),
                    ],
                    const SizedBox(height: 8),
                    Text(
                      s.t(
                        '${handedIn.length} handed in · $toMark to mark',
                        '${handedIn.length} സമർപ്പിച്ചു · $toMark മാർക്കിടാനുണ്ട്',
                      ),
                      style: TextStyle(color: VmColors.muted),
                    ),
                    const SizedBox(height: 12),
                    if (handedIn.isEmpty)
                      Text(
                        s.t(
                          'No one has handed in yet.',
                          'ആരും ഇതുവരെ സമർപ്പിച്ചിട്ടില്ല.',
                        ),
                      ),
                    for (final sub in handedIn)
                      Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          key: ValueKey('submission-${sub.id}'),
                          title: Text(
                            sub.studentName ?? s.t('Student', 'വിദ്യാർത്ഥി'),
                          ),
                          subtitle: Text(
                            sub.textAnswer ?? '',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                          trailing: Text(
                            sub.marked
                                ? '${sub.marksAwarded ?? 0}/${h.maxMarks}'
                                : s.t('Mark', 'മാർക്കിടൂ'),
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: sub.marked
                                  ? VmColors.success
                                  : VmColors.brand,
                            ),
                          ),
                          onTap: () => _mark(h, sub),
                        ),
                      ),
                  ],
                ),
              ),
      ),
    );
  }
}

class _MarkSheet extends ConsumerStatefulWidget {
  const _MarkSheet({
    required this.orgId,
    required this.homework,
    required this.sub,
  });

  final String orgId;
  final Homework homework;
  final HomeworkSubmission sub;

  @override
  ConsumerState<_MarkSheet> createState() => _MarkSheetState();
}

class _MarkSheetState extends ConsumerState<_MarkSheet> {
  late final Set<int> _ticked = {...widget.sub.pointsHit};
  late final _marks = TextEditingController(
    text: widget.sub.marksAwarded?.toString() ?? '',
  );
  late final _remarks = TextEditingController(text: widget.sub.remarks ?? '');
  bool _busy = false;

  @override
  void dispose() {
    _marks.dispose();
    _remarks.dispose();
    super.dispose();
  }

  HomeworkQuestion? get _q {
    final q = widget.homework.question;
    return q != null && q.revealed ? q : null;
  }

  int? get _typedMarks {
    final v = int.tryParse(_marks.text.trim());
    if (v == null || v < 0 || v > widget.homework.maxMarks) return null;
    return v;
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    final q = _q;
    if (q == null && _typedMarks == null) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(homeworkApiProvider)
          .grade(
            widget.orgId,
            widget.homework.id,
            widget.sub.id,
            pointsHit: q == null ? null : (_ticked.toList()..sort()),
            marksAwarded: q == null ? _typedMarks : null,
            remarks: _remarks.text,
          );
      if (!mounted) return;
      vmHaptic(VmHaptic.success);
      Navigator.of(context).pop(true);
    } catch (_) {
      if (mounted) {
        VmToast.show(
          context,
          s.t(
            'Could not save the marks. Try again.',
            'മാർക്ക് സൂക്ഷിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
          ),
          type: VmToastType.error,
        );
        setState(() => _busy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final h = widget.homework;
    final q = _q;
    final total = q?.points.length ?? 0;
    final marks = q == null
        ? null
        : marksFromPoints(_ticked.length, total, h.maxMarks);
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.85,
        maxChildSize: 0.95,
        builder: (context, controller) => ListView(
          controller: controller,
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          children: [
            Text(
              widget.sub.studentName ?? s.t('Student', 'വിദ്യാർത്ഥി'),
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            HomeworkBlock(
              label: s.t('Answer', 'ഉത്തരം'),
              child: Text(
                widget.sub.textAnswer ?? '',
                style: const TextStyle(height: 1.5),
              ),
            ),
            if (q != null) ...[
              const SizedBox(height: 12),
              HomeworkBlock(
                label: s.t('Model answer', 'മാതൃകാ ഉത്തരം'),
                tint: VmColors.success,
                child: Text(
                  vmLocalized(q.modelAnswer, ml: s.ml),
                  style: const TextStyle(height: 1.5),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                s.t(
                  'Tick the points covered',
                  'ഉൾപ്പെടുത്തിയ പോയിന്റുകളിൽ ടിക്ക് ചെയ്യൂ',
                ),
                style: Theme.of(context).textTheme.titleSmall,
              ),
              for (final (i, p) in q.points.indexed)
                CheckboxListTile(
                  key: ValueKey('mark-point-$i'),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  value: _ticked.contains(i),
                  onChanged: _busy
                      ? null
                      : (v) => setState(() {
                          v == true ? _ticked.add(i) : _ticked.remove(i);
                        }),
                  title: Text(vmLocalized(p, ml: s.ml)),
                ),
              Semantics(
                liveRegion: true,
                child: Text(
                  s.t(
                    'Marks: $marks / ${h.maxMarks}',
                    'മാർക്ക്: $marks / ${h.maxMarks}',
                  ),
                  key: const ValueKey('mark-total'),
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ] else ...[
              const SizedBox(height: 12),
              TextField(
                key: const ValueKey('mark-marks'),
                controller: _marks,
                enabled: !_busy,
                keyboardType: TextInputType.number,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: s.t(
                    'Marks out of ${h.maxMarks}',
                    '${h.maxMarks}-ൽ മാർക്ക്',
                  ),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
            ],
            const SizedBox(height: 12),
            TextField(
              key: const ValueKey('mark-remarks'),
              controller: _remarks,
              enabled: !_busy,
              maxLength: 4000,
              minLines: 2,
              maxLines: 5,
              decoration: InputDecoration(
                labelText: s.t(
                  'Remarks (optional)',
                  'അഭിപ്രായം (ആവശ്യമെങ്കിൽ)',
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _busy || (q == null && _typedMarks == null)
                  ? null
                  : _save,
              child: VmBusy(
                busy: _busy,
                child: Text(s.t('Save marks', 'മാർക്ക് സൂക്ഷിക്കൂ')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
