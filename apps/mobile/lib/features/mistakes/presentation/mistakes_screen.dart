import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ui/notebook.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../quizzes/presentation/widgets/typed_answer_field.dart';
import '../data/mistakes_api.dart';

import '../../../core/ui/loading.dart';
/// Practise wrong answers one card at a time. [dailyOnly] limits the run to
/// today's five; otherwise every open card, due ones first.
class MistakesScreen extends ConsumerStatefulWidget {
  const MistakesScreen({super.key, this.dailyOnly = false});

  final bool dailyOnly;

  @override
  ConsumerState<MistakesScreen> createState() => _MistakesScreenState();
}

class _MistakesScreenState extends ConsumerState<MistakesScreen> {
  List<MistakeCard>? _cards;
  String? _error;
  int _index = 0;
  int _right = 0;
  String? _picked;
  String _typed = '';
  MistakeResult? _result;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final book = await ref.read(mistakesApiProvider).load();
      if (!mounted) return;
      setState(() {
        _cards = widget.dailyOnly ? book.dailyFive : book.cards;
        _index = 0;
        _right = 0;
        _picked = null;
        _typed = '';
        _result = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error = ref
            .read(appStringsProvider)
            .t(
              'Could not load your mistake book.',
              'തെറ്റുകളുടെ പുസ്തകം ലോഡ് ചെയ്യാനായില്ല.',
            ),
      );
    }
  }

  Future<void> _answer(String key) async {
    if (_busy || _result != null) return;
    vmHaptic(VmHaptic.selection);
    setState(() {
      _busy = true;
      _picked = key;
    });
    try {
      final result = await ref
          .read(mistakesApiProvider)
          .answer(_cards![_index].questionId, key);
      if (!mounted) return;
      vmHaptic(result.correct ? VmHaptic.success : VmHaptic.medium);
      setState(() {
        _result = result;
        if (result.correct) _right++;
      });
      ref.invalidate(mistakeBookProvider);
    } catch (_) {
      if (!mounted) return;
      setState(() => _picked = null);
      VmToast.show(
        context,
        ref
            .read(appStringsProvider)
            .t(
              'Could not check that answer. Try again.',
              'ഉത്തരം പരിശോധിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
            ),
        type: VmToastType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final cards = _cards;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.dailyOnly
              ? s.t('Daily 5', 'ഇന്നത്തെ 5')
              : s.t('Mistake book', 'തെറ്റുകളുടെ പുസ്തകം'),
        ),
      ),
      body: AsyncStateView(
        loading: cards == null && _error == null,
        error: _error,
        onRetry: _load,
        isEmpty: cards != null && cards.isEmpty,
        emptyTitle: s.t('Nothing to revise', 'ആവർത്തിക്കാൻ ഒന്നുമില്ല'),
        emptyMessage: s.t(
          'Questions you get wrong in quizzes come here.',
          'ക്വിസിൽ തെറ്റുന്ന ചോദ്യങ്ങൾ ഇവിടെ വരും.',
        ),
        child: cards == null || cards.isEmpty
            ? const SizedBox.shrink()
            : _index >= cards.length
            ? _done(s, cards.length)
            : _card(s, cards),
      ),
    );
  }

  Widget _done(AppStrings s, int count) => ListView(
    padding: const EdgeInsets.all(20),
    children: [
      VmNotebookCard(
        child: Column(
          children: [
            VmPenMark(
              VmMark.tick,
              color: VmColors.success,
              width: 72,
              height: 72,
              stroke: 5,
            ),
            const SizedBox(height: 12),
            Text(
              s.t('$_right of $count right', '$count-ൽ $_right ശരി'),
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 4),
            Text(
              s.t(
                'Missed ones return tomorrow.',
                'തെറ്റിയവ നാളെ വീണ്ടും വരും.',
              ),
              textAlign: TextAlign.center,
              style: TextStyle(color: VmColors.muted),
            ),
          ],
        ),
      ),
      const SizedBox(height: 16),
      FilledButton(
        onPressed: () => context.pop(),
        child: Text(s.t('Done', 'കഴിഞ്ഞു')),
      ),
    ],
  );

  Widget _card(AppStrings s, List<MistakeCard> cards) {
    final card = cards[_index];
    final result = _result;
    return ListView(
      key: ValueKey(card.questionId),
      padding: const EdgeInsets.all(20),
      children: [
        VmProgressBar(value: _index / cards.length, height: 6),
        const SizedBox(height: 16),
        Text(
          [
            '${_index + 1} / ${cards.length}',
            if (card.topic != null) card.topic!,
          ].join(' · '),
          style: TextStyle(color: VmColors.muted, fontSize: 13),
        ),
        const SizedBox(height: 8),
        Text(card.stem, style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 16),
        if (card.isTyped) ...[
          TypedAnswerField(
            numeric: card.type == 'NUMERIC',
            initial: _typed,
            strings: s,
            correct: result?.correct,
            enabled: result == null && !_busy,
            onChanged: (v) => setState(() => _typed = v),
          ),
          if (result == null) ...[
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _busy || _typed.trim().isEmpty
                  ? null
                  : () => _answer(_typed.trim()),
              child: VmBusy(busy: _busy, child: Text(s.t('Check', 'പരിശോധിക്കുക'))),
            ),
          ],
          if (result != null && !result.correct && result.correctAnswer != null) ...[
            const SizedBox(height: 8),
            Text(
              s.t(
                'Answer: ${result.correctAnswer}',
                'ഉത്തരം: ${result.correctAnswer}',
              ),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          ],
        ],
        for (final (key, text) in card.options)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: _option(key, text, result),
          ),
        if (result != null) ...[
          const SizedBox(height: 8),
          Semantics(
            liveRegion: true,
            child: Text(
              result.resolved
                  ? s.t('Learnt. Removed from the book.', 'പഠിച്ചു. നീക്കി.')
                  : result.correct
                  ? s.t('Right', 'ശരി')
                  : s.t('Not yet. Back tomorrow.', 'ആയില്ല. നാളെ വീണ്ടും.'),
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: result.correct ? VmColors.success : VmColors.danger,
              ),
            ),
          ),
          if (result.explanation?.isNotEmpty ?? false) ...[
            const SizedBox(height: 8),
            Text(result.explanation!),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => setState(() {
              _index++;
              _picked = null;
              _typed = '';
              _result = null;
            }),
            child: Text(s.t('Next', 'അടുത്തത്')),
          ),
        ],
      ],
    );
  }

  Widget _option(String key, String text, MistakeResult? result) {
    final correct = result?.correctKeys.contains(key) ?? false;
    final wrong = result != null && _picked == key && !correct;
    return VmCard(
      onTap: result == null ? () => _answer(key) : null,
      radius: 12,
      padding: const EdgeInsets.all(16),
      color: correct
          ? VmColors.success.withValues(alpha: 0.12)
          : wrong
          ? VmColors.danger.withValues(alpha: 0.12)
          : null,
      child: Row(
        children: [
          Expanded(
            child: Text('$key. $text', style: TextStyle(color: VmColors.ink)),
          ),
          if (correct)
            VmPenMark(VmMark.tick, color: VmColors.success)
          else if (wrong)
            VmPenMark(VmMark.cross, color: VmColors.danger)
          else
            const SizedBox(width: 20, height: 20),
        ],
      ),
    );
  }
}
