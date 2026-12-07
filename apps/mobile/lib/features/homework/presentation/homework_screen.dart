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

/// One homework for a student: write and hand in; once the teacher has
/// marked it, see the marks, the remarks, the model answer and which
/// marking points were covered.
class HomeworkScreen extends ConsumerStatefulWidget {
  const HomeworkScreen({super.key, required this.orgId, required this.id});

  final String orgId;
  final String id;

  @override
  ConsumerState<HomeworkScreen> createState() => _HomeworkScreenState();
}

class _HomeworkScreenState extends ConsumerState<HomeworkScreen> {
  final _text = TextEditingController();
  Homework? _h;
  String? _error;
  bool _busy = false;
  bool _editing = false;

  @override
  void initState() {
    super.initState();
    _text.addListener(() => setState(() {}));
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    setState(() => _error = null);
    try {
      final h = await ref
          .read(homeworkApiProvider)
          .get(widget.orgId, widget.id);
      if (!mounted) return;
      setState(() {
        _h = h;
        _text.text = h.mine?.textAnswer ?? '';
        _editing = h.open && !(h.mine?.submitted ?? false);
      });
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

  Future<void> _submit() async {
    final text = _text.text.trim();
    if (text.isEmpty || _busy) return;
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      await ref.read(homeworkApiProvider).submit(widget.orgId, widget.id, text);
      if (!mounted) return;
      vmHaptic(VmHaptic.success);
      VmToast.show(
        context,
        s.t('Handed in.', 'സമർപ്പിച്ചു.'),
        type: VmToastType.success,
      );
      await _load();
    } catch (_) {
      if (mounted) {
        VmToast.show(
          context,
          s.t(
            'Could not hand in. Try again.',
            'സമർപ്പിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
          ),
          type: VmToastType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final h = _h;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Homework', 'ഹോംവർക്ക്'))),
      body: AsyncStateView(
        loading: h == null && _error == null,
        error: _error,
        onRetry: _load,
        child: h == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                children: _body(s, h),
              ),
      ),
    );
  }

  List<Widget> _body(AppStrings s, Homework h) {
    final q = h.question;
    final mine = h.mine;
    final marked = mine?.marked ?? false;
    final due = homeworkDue(s, h.dueAt);
    return [
      Text(h.title, style: Theme.of(context).textTheme.titleLarge),
      const SizedBox(height: 4),
      Text(
        [
          if (h.batchName != null) h.batchName!,
          if (due.isNotEmpty) due,
          s.t('${h.maxMarks} marks', '${h.maxMarks} മാർക്ക്'),
        ].join(' · '),
        style: TextStyle(color: VmColors.muted, fontSize: 13),
      ),
      if ((h.instructions ?? '').isNotEmpty) ...[
        const SizedBox(height: 12),
        Text(h.instructions!, style: const TextStyle(height: 1.5)),
      ],
      if (q != null) ...[
        const SizedBox(height: 16),
        Text(
          vmLocalized(q.stem, ml: s.ml),
          style: Theme.of(context).textTheme.titleMedium?.copyWith(height: 1.4),
        ),
      ],
      const SizedBox(height: 16),
      if (marked) ..._marked(s, h, mine!) else ..._answer(s, h, mine),
    ];
  }

  List<Widget> _answer(AppStrings s, Homework h, HomeworkSubmission? mine) {
    final submitted = mine?.submitted ?? false;
    if (!_editing) {
      return [
        if (submitted)
          HomeworkBlock(
            label: s.t('Your answer', 'നിങ്ങളുടെ ഉത്തരം'),
            child: Text(
              mine?.textAnswer ?? '',
              style: const TextStyle(height: 1.5),
            ),
          ),
        const SizedBox(height: 12),
        Text(
          submitted
              ? s.t(
                  'Handed in. Your teacher will mark it.',
                  'സമർപ്പിച്ചു. അധ്യാപകർ മാർക്ക് ഇടും.',
                )
              : s.t('This homework is closed.', 'ഈ ഹോംവർക്ക് അടച്ചു.'),
          style: TextStyle(color: VmColors.muted),
        ),
        if (submitted && h.open) ...[
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () => setState(() => _editing = true),
            child: Text(s.t('Change my answer', 'ഉത്തരം മാറ്റാം')),
          ),
        ],
      ];
    }
    return [
      TextField(
        key: const ValueKey('homework-answer'),
        controller: _text,
        enabled: !_busy,
        minLines: (h.question?.isLong ?? true) ? 8 : 4,
        maxLines: null,
        maxLength: h.question?.maxLength ?? 20000,
        keyboardType: TextInputType.multiline,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(
          hintText: s.t('Write your answer.', 'ഉത്തരം എഴുതൂ.'),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
      const SizedBox(height: 12),
      FilledButton(
        onPressed: _busy || _text.text.trim().isEmpty ? null : _submit,
        child: VmBusy(
          busy: _busy,
          child: Text(
            submitted
                ? s.t('Hand in again', 'വീണ്ടും സമർപ്പിക്കൂ')
                : s.t('Hand in', 'സമർപ്പിക്കൂ'),
          ),
        ),
      ),
    ];
  }

  List<Widget> _marked(AppStrings s, Homework h, HomeworkSubmission mine) {
    final q = h.question;
    return [
      VmReveal(
        dy: 12,
        child: HomeworkBlock(
          label: s.t('Your marks', 'നിങ്ങളുടെ മാർക്ക്'),
          tint: VmColors.brand,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${mine.marksAwarded ?? 0} / ${h.maxMarks}',
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if ((mine.remarks ?? '').isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(mine.remarks!, style: const TextStyle(height: 1.5)),
              ],
            ],
          ),
        ),
      ),
      const SizedBox(height: 12),
      HomeworkBlock(
        label: s.t('Your answer', 'നിങ്ങളുടെ ഉത്തരം'),
        child: Text(mine.textAnswer ?? '', style: const TextStyle(height: 1.5)),
      ),
      if (q != null && q.revealed) ...[
        const SizedBox(height: 12),
        HomeworkBlock(
          label: s.t('Model answer', 'മാതൃകാ ഉത്തരം'),
          tint: VmColors.success,
          child: Text(
            vmLocalized(q.modelAnswer, ml: s.ml),
            style: const TextStyle(height: 1.5),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          s.t(
            'Points you covered: ${mine.pointsHit.length} of ${q.points.length}',
            '${q.points.length}-ൽ ${mine.pointsHit.length} പോയിന്റുകൾ ഉൾപ്പെടുത്തി',
          ),
          style: Theme.of(context).textTheme.titleSmall,
        ),
        const SizedBox(height: 6),
        MarkedPoints(points: q.points, hit: mine.pointsHit, ml: s.ml),
      ],
    ];
  }
}
