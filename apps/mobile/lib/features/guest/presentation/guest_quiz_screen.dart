import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../quizzes/data/quiz_models.dart' show isTypedQuestionType;
import '../../quizzes/presentation/widgets/typed_answer_field.dart';
import '../data/guest_api.dart';

class GuestQuizScreen extends ConsumerStatefulWidget {
  const GuestQuizScreen({super.key});

  @override
  ConsumerState<GuestQuizScreen> createState() => _GuestQuizScreenState();
}

class _GuestQuizScreenState extends ConsumerState<GuestQuizScreen> {
  Map<String, dynamic>? _quiz;
  Map<String, dynamic>? _result;
  final _answers = <String, Set<String>>{};
  bool _loading = true;
  bool _checking = false;
  String? _error;
  String? _checkError;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final quiz = await ref.read(guestApiProvider).daily();
      if (!mounted) return;
      setState(() {
        _quiz = quiz;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = s.t('Could not load the questions.', 'ചോദ്യങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.');
      });
    }
  }

  Future<void> _check() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _checking = true;
      _checkError = null;
    });
    try {
      final result = await ref.read(guestApiProvider).check('${_quiz!['id']}', {
        for (final e in _answers.entries) e.key: e.value.toList(),
      });
      if (mounted) setState(() => _result = result);
    } catch (_) {
      if (mounted) {
        setState(() => _checkError = s.t(
          'Could not check your answers. Try again.',
          'ഉത്തരങ്ങൾ പരിശോധിക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.',
        ));
      }
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final questions = ((_quiz?['questions'] as List?) ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final results = {
      for (final r in ((_result?['results'] as List?) ?? const []).whereType<Map>())
        '${r['questionId']}': r,
    };

    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Try 10 questions', '10 ചോദ്യങ്ങൾ പരീക്ഷിക്കൂ')),
        leading: BackButton(onPressed: () => context.go('/login')),
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: questions.isEmpty,
        emptyTitle: s.t('No questions yet', 'ചോദ്യങ്ങൾ ഇല്ല'),
        emptyMessage: s.t('Please come back tomorrow.', 'നാളെ വീണ്ടും വരൂ.'),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_result != null) ...[
              Text(
                s.t(
                  'You got ${_result!['correct']} of ${_result!['total']}',
                  '${_result!['total']}-ൽ ${_result!['correct']} ശരി',
                ),
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: () => context.go('/register'),
                child: Text(s.t('Create a free account', 'സൗജന്യ അക്കൗണ്ട് തുടങ്ങൂ')),
              ),
              const SizedBox(height: 12),
            ],
            for (final (i, q) in questions.indexed) ...[
              _question(s, i, q, results['${q['id']}']),
              const SizedBox(height: 12),
            ],
            if (_result == null)
              FilledButton(
                onPressed: _answers.isEmpty || _checking ? null : _check,
                child: Text(s.t('Check answers', 'ഉത്തരം പരിശോധിക്കൂ')),
              ),
            if (_checkError != null)
              Text(_checkError!, style: TextStyle(color: VmColors.danger)),
          ],
        ),
      ),
    );
  }

  Widget _question(AppStrings s, int index, Map<String, dynamic> q, Map? result) {
    final id = '${q['id']}';
    final chosen = _answers[id] ?? const <String>{};
    final correct = ((result?['correctKeys'] as List?) ?? const []).map((k) => '$k').toSet();
    final explanation = vmLocalized(result?['explanation'], ml: s.ml);
    final typed = isTypedQuestionType(q['type']?.toString());
    final rightAnswer = typed
        ? (result?['correctAnswer']?.toString() ?? '')
        : correct.join(', ');
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            '${index + 1}. ${vmLocalized(q['stem'], ml: s.ml)}',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          if (typed)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: TypedAnswerField(
                key: ValueKey(id),
                numeric: q['type'] == 'NUMERIC',
                initial: chosen.firstOrNull ?? '',
                strings: s,
                correct: result == null ? null : result['isCorrect'] == true,
                enabled: result == null,
                onChanged: (v) => setState(() {
                  if (v.trim().isEmpty) {
                    _answers.remove(id);
                  } else {
                    _answers[id] = {v.trim()};
                  }
                }),
              ),
            ),
          for (final o in ((q['options'] as List?) ?? const []).whereType<Map>())
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  alignment: Alignment.centerLeft,
                  backgroundColor: result == null
                      ? (chosen.contains('${o['key']}')
                            ? VmColors.royal.withValues(alpha: 0.12)
                            : null)
                      : correct.contains('${o['key']}')
                      ? VmColors.success.withValues(alpha: 0.12)
                      : chosen.contains('${o['key']}')
                      ? VmColors.danger.withValues(alpha: 0.12)
                      : null,
                ),
                // One answer per question; tapping another replaces it.
                onPressed: result != null
                    ? null
                    : () => setState(() => _answers[id] = {'${o['key']}'}),
                child: Text(
                  '${o['key']}. ${vmLocalized(o['text'], ml: s.ml)}',
                  style: TextStyle(color: VmColors.ink),
                ),
              ),
            ),
          if (result != null)
            Text(
              result['isCorrect'] == true
                  ? s.t('Correct', 'ശരി')
                  : s.t(
                      'Correct answer: $rightAnswer',
                      'ശരിയുത്തരം: $rightAnswer',
                    ),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          if (explanation.isNotEmpty) Text(explanation),
        ],
      ),
    );
  }
}
