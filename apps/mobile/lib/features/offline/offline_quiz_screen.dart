import 'dart:async';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ui/async_state_view.dart';
import '../../core/ui/loading.dart';
import '../../core/ui/motion.dart';
import '../../core/ui/vm_widgets.dart';
import '../quizzes/application/quiz_session_notifier.dart';
import '../quizzes/data/quiz_models.dart';
import 'offline_store.dart';
import 'offline_sync.dart';

/// Plays a downloaded quiz without a network. Answers are kept on the phone
/// as the learner goes; on Finish they are queued and sent when online. The
/// server scores them, so there is no checking of answers here.
class OfflineQuizScreen extends ConsumerStatefulWidget {
  const OfflineQuizScreen({super.key, required this.packId});

  final String packId;

  @override
  ConsumerState<OfflineQuizScreen> createState() => _OfflineQuizScreenState();
}

class _OfflineQuizScreenState extends ConsumerState<OfflineQuizScreen>
    with WidgetsBindingObserver {
  OfflinePack? _pack;
  OfflineProgress? _progress;
  bool _missing = false;
  int _index = 0;
  bool _busy = false;

  /// Finished but not yet scored: waiting for a network.
  bool _queued = false;
  final _typed = TextEditingController();
  Timer? _typedSave;
  final _clock = Stopwatch();

  /// Read once: `ref` can't be used in dispose, where progress is saved last.
  late final OfflineStore _store = ref.read(offlineStoreProvider);

  @override
  void initState() {
    super.initState();
    _store;
    WidgetsBinding.instance.addObserver(this);
    Future.microtask(_load);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _typedSave?.cancel();
    _persist();
    _typed.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _clock.start();
    } else if (state == AppLifecycleState.paused) {
      _persist();
      _clock.stop();
    }
  }

  Future<void> _load() async {
    final pack = await _store.pack(widget.packId);
    if (!mounted) return;
    if (pack == null || pack.expired(DateTime.now())) {
      setState(() => _missing = true);
      return;
    }
    final saved = await _store.progress(pack.packId);
    if (!mounted) return;
    setState(() {
      _pack = pack;
      _progress =
          saved ??
          OfflineProgress(
            packId: pack.packId,
            answers: const {},
            startedAt: DateTime.now(),
          );
    });
    _syncTyped();
    _clock.start();
  }

  List<Map<String, dynamic>> get _questions => _pack?.questions ?? const [];

  Map<String, dynamic> get _current => _questions[_index];

  String _type(Map<String, dynamic> q) => q['type']?.toString() ?? 'MCQ';

  List<String> _keys(String id) => _progress?.answers[id] ?? const [];

  int get _answered =>
      _progress?.answers.values.where((k) => k.isNotEmpty).length ?? 0;

  /// Saves the answers and the time spent so far.
  void _persist() {
    final p = _progress;
    if (p == null) return;
    final now = p.copyWith(activeSec: p.activeSec + _clock.elapsed.inSeconds);
    _clock.reset();
    _progress = now;
    unawaited(_store.saveProgress(now).catchError((Object _) {}));
  }

  void _set(String questionId, List<String> keys) {
    final p = _progress;
    if (p == null) return;
    setState(() {
      _progress = p.copyWith(answers: {...p.answers, questionId: keys});
    });
    _persist();
  }

  void _pick(Map<String, dynamic> q, String key) {
    final id = q['id'].toString();
    final picked = _keys(id);
    if (_type(q) == 'MULTIPLE_CORRECT') {
      final next = picked.contains(key)
          ? ([...picked]..remove(key))
          : [...picked, key];
      _set(id, next..sort());
    } else {
      _set(id, [key]);
    }
    vmHaptic(VmHaptic.selection);
  }

  void _onTyped(String text) {
    final id = _current['id'].toString();
    _typedSave?.cancel();
    _typedSave = Timer(const Duration(milliseconds: 500), () {
      final v = text.trim();
      final capped = v.length > maxTypedAnswerLength
          ? v.substring(0, maxTypedAnswerLength)
          : v;
      _set(id, capped.isEmpty ? const [] : [capped]);
    });
  }

  void _syncTyped() {
    if (_questions.isEmpty) return;
    final keys = _keys(_current['id'].toString());
    _typed.text = keys.isEmpty ? '' : keys.first;
  }

  void _go(int index) {
    _typedSave?.cancel();
    if (isTypedQuestionType(_type(_current))) {
      final v = _typed.text.trim();
      _set(_current['id'].toString(), v.isEmpty ? const [] : [v]);
    }
    setState(() => _index = index);
    _syncTyped();
  }

  Future<void> _finish() async {
    final s = ref.read(appStringsProvider);
    final pack = _pack;
    if (pack == null || _busy) return;
    _go(_index); // keeps a typed answer still in the field
    final left = _questions.length - _answered;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(s.t('Finish this quiz?', 'ക്വിസ് പൂർത്തിയാക്കണോ?')),
        content: Text(
          left > 0
              ? s.t(
                  '$left questions are not answered. Your answers will be marked when you are online.',
                  '$left ചോദ്യങ്ങൾക്ക് ഉത്തരമില്ല. ഓൺലൈനാകുമ്പോൾ ഉത്തരങ്ങൾക്ക് മാർക്ക് ലഭിക്കും.',
                )
              : s.t(
                  'Your answers will be marked when you are online.',
                  'ഓൺലൈനാകുമ്പോൾ ഉത്തരങ്ങൾക്ക് മാർക്ക് ലഭിക്കും.',
                ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(s.t('Keep going', 'തുടരുക')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(s.t('Finish', 'പൂർത്തിയാക്കുക')),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    _persist();
    final p = _progress!;
    final item = PendingSync(
      packId: pack.packId,
      quizId: pack.quizId,
      title: pack.title,
      answers: {
        for (final e in p.answers.entries)
          if (e.value.isNotEmpty) e.key: e.value,
      },
      startedAt: p.startedAt,
      finishedAt: DateTime.now(),
      timeTakenSec: p.activeSec,
    );
    await _store.finish(item);
    _progress = null; // finished: nothing more to save for this pack
    final report = await ref.read(offlineSyncProvider).syncAll();
    if (!mounted) return;
    final result = report.synced[pack.packId];
    if (result == null) {
      setState(() {
        _busy = false;
        _queued = true;
      });
      return;
    }
    ref
        .read(quizSessionProvider.notifier)
        .showSyncedResult(
          QuizSummary(
            id: pack.quizId,
            title: pack.title,
            totalMarks: pack.totalMarks,
            questionCount: pack.questions.length,
          ),
          result,
        );
    context.pushReplacement('/quiz/${pack.quizId}/result');
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final pack = _pack;
    if (_queued) return _queuedView(s);
    return Scaffold(
      appBar: AppBar(
        title: Text(pack?.title ?? s.t('Offline quiz', 'ഓഫ്‌ലൈൻ ക്വിസ്')),
      ),
      body: AsyncStateView(
        loading: pack == null && !_missing,
        error: _missing
            ? s.t(
                'This quiz is no longer on this phone. Download it again.',
                'ഈ ക്വിസ് ഫോണിലില്ല. വീണ്ടും ഡൗൺലോഡ് ചെയ്യുക.',
              )
            : null,
        child: pack == null || _questions.isEmpty
            ? const SizedBox.shrink()
            : _question(s),
      ),
      bottomNavigationBar: pack == null || _questions.isEmpty
          ? null
          : SafeArea(child: _controls(s)),
    );
  }

  Widget _question(AppStrings s) {
    final q = _current;
    final id = q['id'].toString();
    final picked = _keys(id);
    final typed = isTypedQuestionType(_type(q));
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        Row(
          children: [
            Text(
              s.t(
                'Question ${_index + 1} of ${_questions.length}',
                'ചോദ്യം ${_index + 1} / ${_questions.length}',
              ),
              style: TextStyle(color: VmColors.muted, fontSize: 13),
            ),
            const Spacer(),
            Icon(CupertinoIcons.wifi_slash, size: 14, color: VmColors.muted),
            const SizedBox(width: 4),
            Text(
              s.t('Offline', 'ഓഫ്‌ലൈൻ'),
              style: TextStyle(color: VmColors.muted, fontSize: 13),
            ),
          ],
        ),
        const SizedBox(height: 8),
        LinearProgressIndicator(
          value: _answered / _questions.length,
          minHeight: 4,
          borderRadius: BorderRadius.circular(4),
        ),
        const SizedBox(height: 16),
        Text(
          vmLocalized(q['stem'], ml: s.ml),
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(height: 1.45),
        ),
        const SizedBox(height: 16),
        if (typed)
          TextField(
            key: ValueKey('offline-typed-$id'),
            controller: _typed,
            onChanged: _onTyped,
            maxLength: maxTypedAnswerLength,
            keyboardType: _type(q) == 'NUMERIC'
                ? const TextInputType.numberWithOptions(
                    signed: true,
                    decimal: true,
                  )
                : TextInputType.text,
            decoration: InputDecoration(
              labelText: _type(q) == 'NUMERIC'
                  ? s.t('Your answer (a number)', 'നിങ്ങളുടെ ഉത്തരം (സംഖ്യ)')
                  : s.t('Your answer', 'നിങ്ങളുടെ ഉത്തരം'),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          )
        else
          for (final raw in (q['options'] as List? ?? const []))
            _option(s, q, Map<String, dynamic>.from(raw as Map), picked),
      ],
    );
  }

  Widget _option(
    AppStrings s,
    Map<String, dynamic> q,
    Map<String, dynamic> o,
    List<String> picked,
  ) {
    final key = o['key'].toString();
    final on = picked.contains(key);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: on
            ? Color.alphaBlend(
                VmColors.brand.withValues(alpha: 0.1),
                VmColors.card,
              )
            : VmColors.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: on ? VmColors.brand : VmColors.line),
        ),
        child: InkWell(
          key: ValueKey('offline-option-$key'),
          borderRadius: BorderRadius.circular(12),
          onTap: () => _pick(q, key),
          child: Semantics(
            selected: on,
            button: true,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                children: [
                  Text(
                    key,
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: on ? VmColors.brand : VmColors.muted,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text(vmLocalized(o['text'], ml: s.ml))),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _controls(AppStrings s) {
    final last = _index == _questions.length - 1;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Row(
        children: [
          Expanded(
            child: OutlinedButton(
              onPressed: _index == 0 || _busy ? null : () => _go(_index - 1),
              child: Text(s.t('Back', 'പിന്നോട്ട്')),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: last
                ? FilledButton(
                    key: const ValueKey('offline-finish'),
                    onPressed: _busy ? null : _finish,
                    child: VmBusy(
                      busy: _busy,
                      child: Text(s.t('Finish', 'പൂർത്തിയാക്കുക')),
                    ),
                  )
                : FilledButton(
                    onPressed: _busy ? null : () => _go(_index + 1),
                    child: VmBusy(busy: _busy, child: Text(s.t('Next', 'അടുത്തത്'))),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _queuedView(AppStrings s) => Scaffold(
    appBar: AppBar(title: Text(_pack?.title ?? '')),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(CupertinoIcons.cloud_upload, size: 48, color: VmColors.brand),
            const SizedBox(height: 12),
            Text(
              s.t('Answers saved on this phone', 'ഉത്തരങ്ങൾ ഫോണിൽ സേവ് ചെയ്തു'),
              style: Theme.of(context).textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              s.t(
                'They will be marked as soon as you are online. See Downloads for your score.',
                'ഓൺലൈനാകുമ്പോൾ തന്നെ മാർക്ക് ലഭിക്കും. സ്കോർ ഡൗൺലോഡുകളിൽ കാണാം.',
              ),
              textAlign: TextAlign.center,
              style: TextStyle(color: VmColors.muted),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => context.pushReplacement('/downloads'),
              child: Text(s.t('Open Downloads', 'ഡൗൺലോഡുകൾ തുറക്കുക')),
            ),
          ],
        ),
      ),
    ),
  );
}
