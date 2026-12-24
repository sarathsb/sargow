import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/loading.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/written_api.dart';

/// Write an answer, compare it with the model answer, tick the marking points
/// covered. The marks are the learner's own and never reach any ranking.
class WrittenScreen extends ConsumerStatefulWidget {
  const WrittenScreen({super.key, required this.questionId});

  final String questionId;

  @override
  ConsumerState<WrittenScreen> createState() => _WrittenScreenState();
}

class _WrittenScreenState extends ConsumerState<WrittenScreen> {
  final _text = TextEditingController();
  WrittenDetail? _q;
  String? _error;
  bool _busy = false;

  /// True while writing (first time, or after "Write again").
  bool _writing = true;
  Set<int> _ticked = {};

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
    setState(() => _error = null);
    try {
      final q = await ref.read(writtenApiProvider).get(widget.questionId);
      if (!mounted) return;
      setState(() {
        _q = q;
        _writing = !q.revealed;
        _text.text = q.mine?.text ?? '';
        _ticked = {...?q.mine?.pointsHit};
      });
    } catch (e) {
      if (!mounted) return;
      final s = ref.read(appStringsProvider);
      setState(
        () => _error =
            s.ageBlockMessage(e) ??
            s.t(
              'Could not load this question.',
              'ഈ ചോദ്യം ലോഡ് ചെയ്യാനായില്ല.',
            ),
      );
    }
  }

  Future<void> _submit() async {
    final q = _q;
    final text = _text.text.trim();
    if (q == null || text.isEmpty || _busy) return;
    setState(() => _busy = true);
    try {
      final res = await ref.read(writtenApiProvider).answer(q.id, text);
      if (!mounted) return;
      vmHaptic(VmHaptic.selection);
      setState(() {
        _q = q.merge(res);
        _writing = false;
        _ticked = {};
      });
    } catch (_) {
      if (mounted) {
        _toast(
          'Could not save your answer. Try again.',
          'ഉത്തരം സൂക്ഷിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveMarks() async {
    final q = _q;
    if (q == null || _busy) return;
    setState(() => _busy = true);
    try {
      final res = await ref
          .read(writtenApiProvider)
          .check(q.id, (_ticked.toList()..sort()));
      if (!mounted) return;
      vmHaptic(VmHaptic.success);
      setState(() => _q = q.merge(res));
    } catch (_) {
      if (mounted) {
        _toast(
          'Could not save your marks. Try again.',
          'മാർക്ക് സൂക്ഷിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _toast(String en, String ml) => VmToast.show(
    context,
    ref.read(appStringsProvider).t(en, ml),
    type: VmToastType.error,
  );

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final q = _q;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Write the answer', 'ഉത്തരം എഴുതാം'))),
      body: AsyncStateView(
        loading: q == null && _error == null,
        error: _error,
        onRetry: _load,
        child: q == null
            ? const SizedBox.shrink()
            : ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                children: [
                  Text(
                    q.type == 'LONG_ANSWER'
                        ? s.t('Long answer', 'ദീർഘ ഉത്തരം')
                        : s.t('Short answer', 'ഹ്രസ്വ ഉത്തരം'),
                    style: TextStyle(color: VmColors.muted, fontSize: 13),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    vmLocalized(q.stem, ml: s.ml),
                    style: Theme.of(
                      context,
                    ).textTheme.titleLarge?.copyWith(height: 1.4),
                  ),
                  const SizedBox(height: 16),
                  ...(_writing ? _writeView(s, q) : _compareView(s, q)),
                ],
              ),
      ),
    );
  }

  List<Widget> _writeView(AppStrings s, WrittenDetail q) => [
    TextField(
      key: const ValueKey('written-answer'),
      controller: _text,
      enabled: !_busy,
      minLines: q.type == 'LONG_ANSWER' ? 8 : 4,
      maxLines: null,
      maxLength: q.maxLength,
      keyboardType: TextInputType.multiline,
      textCapitalization: TextCapitalization.sentences,
      decoration: InputDecoration(
        hintText: s.t(
          'Write as you would in the exam.',
          'പരീക്ഷയിൽ എഴുതുന്നതുപോലെ എഴുതൂ.',
        ),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    const SizedBox(height: 4),
    Text(
      s.t(
        'Then compare with the model answer and tick the ${q.pointCount} marking points you covered.',
        'പിന്നെ മാതൃകാ ഉത്തരവുമായി ഒത്തുനോക്കി, ഉൾപ്പെടുത്തിയ ${q.pointCount} പോയിന്റുകളിൽ ടിക്ക് ചെയ്യൂ.',
      ),
      style: TextStyle(color: VmColors.muted, fontSize: 13),
    ),
    const SizedBox(height: 16),
    FilledButton(
      onPressed: _busy || _text.text.trim().isEmpty ? null : _submit,
      child: VmBusy(
        busy: _busy,
        child: Text(
          s.t('Compare with model answer', 'മാതൃകാ ഉത്തരവുമായി ഒത്തുനോക്കൂ'),
        ),
      ),
    ),
  ];

  List<Widget> _compareView(AppStrings s, WrittenDetail q) {
    final mine = q.mine;
    final checked = mine?.checked ?? false;
    final total = q.points.length;
    final explanation = vmLocalized(q.explanation, ml: s.ml);
    return [
      _block(
        s.t('Your answer', 'നിങ്ങളുടെ ഉത്തരം'),
        Text(mine?.text ?? '', style: const TextStyle(height: 1.5)),
      ),
      const SizedBox(height: 12),
      _block(
        s.t('Model answer', 'മാതൃകാ ഉത്തരം'),
        Text(
          vmLocalized(q.modelAnswer, ml: s.ml),
          style: const TextStyle(height: 1.5),
        ),
        tint: VmColors.success,
      ),
      const SizedBox(height: 16),
      Text(
        s.t(
          'Tick the points your answer covers',
          'നിങ്ങളുടെ ഉത്തരത്തിലുള്ള പോയിന്റുകളിൽ ടിക്ക് ചെയ്യൂ',
        ),
        style: Theme.of(context).textTheme.titleSmall,
      ),
      const SizedBox(height: 6),
      for (final (i, p) in q.points.indexed)
        CheckboxListTile(
          key: ValueKey('point-$i'),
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
      if (checked) ...[
        const SizedBox(height: 8),
        VmReveal(
          dy: 12,
          child: Semantics(
            liveRegion: true,
            child: _block(
              s.t('Your marks', 'നിങ്ങളുടെ മാർക്ക്'),
              Text(
                s.t(
                  'You covered ${mine!.pointsHit.length} of ${mine.pointsTotal ?? total} points.',
                  '${mine.pointsTotal ?? total}-ൽ ${mine.pointsHit.length} പോയിന്റുകൾ ഉൾപ്പെടുത്തി.',
                ),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w600,
                ),
              ),
              tint: VmColors.brand,
            ),
          ),
        ),
      ],
      if (explanation.isNotEmpty) ...[
        const SizedBox(height: 12),
        Text(
          s.t('Why', 'വിശദീകരണം'),
          style: Theme.of(context).textTheme.labelLarge,
        ),
        Text(explanation),
      ],
      const SizedBox(height: 16),
      FilledButton(
        onPressed: _busy ? null : _saveMarks,
        child: VmBusy(
          busy: _busy,
          child: Text(
            checked
                ? s.t('Update my marks', 'മാർക്ക് പുതുക്കൂ')
                : s.t('Save my marks', 'മാർക്ക് സൂക്ഷിക്കൂ'),
          ),
        ),
      ),
      const SizedBox(height: 8),
      OutlinedButton.icon(
        onPressed: _busy ? null : () => setState(() => _writing = true),
        icon: const Icon(CupertinoIcons.pencil),
        label: VmBusy(busy: _busy, child: Text(s.t('Write again', 'വീണ്ടും എഴുതൂ'))),
      ),
      const SizedBox(height: 8),
      Text(
        s.t(
          'These marks are yours alone. They never count towards ranks or leaderboards.',
          'ഈ മാർക്ക് നിങ്ങൾക്ക് മാത്രം. റാങ്കിലോ ലീഡർബോർഡിലോ കണക്കാക്കില്ല.',
        ),
        textAlign: TextAlign.center,
        style: TextStyle(color: VmColors.muted, fontSize: 12),
      ),
    ];
  }

  Widget _block(String label, Widget child, {Color? tint}) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: tint == null
          ? VmColors.card
          : Color.alphaBlend(tint.withValues(alpha: 0.08), VmColors.card),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: VmColors.line),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            color: VmColors.muted,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        child,
      ],
    ),
  );
}
