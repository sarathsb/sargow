import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/contests_api.dart';

import '../../../core/ui/loading.dart';
/// Turns an API failure into a sentence the learner can act on.
String battleErrorText(AppStrings s, Object e) {
  if (e is DioException) {
    final data = e.response?.data;
    final code = data is Map
        ? (data['error'] is Map ? (data['error'] as Map)['code'] : data['code'])
        : null;
    switch (code) {
      case 'BATTLE_NOT_FOUND':
        return s.t('No open battle with that code.', 'ആ കോഡുള്ള ബാറ്റിൽ ഇല്ല.');
      case 'OWN_BATTLE':
        return s.t(
          'That is your own battle. Share the code with a friend.',
          'ഇത് നിങ്ങളുടെ ബാറ്റിലാണ്. കോഡ് കൂട്ടുകാരന് നൽകൂ.',
        );
      case 'BATTLE_FULL':
        return s.t(
          'Someone already joined that battle.',
          'ആരോ ഇതിനകം ചേർന്നു.',
        );
      case 'TOO_MANY_BATTLES':
        return s.t(
          'You have 5 open battles. Finish one first.',
          'നിങ്ങൾക്ക് 5 ബാറ്റിലുകൾ തുറന്നിരിക്കുന്നു. ഒന്ന് തീർക്കൂ.',
        );
      case 'NOT_ENOUGH_QUESTIONS':
        return s.t(
          'Not enough questions in that exam yet.',
          'ആ പരീക്ഷയിൽ ആവശ്യത്തിന് ചോദ്യങ്ങൾ ഇല്ല.',
        );
    }
  }
  return s.t(
    'Something went wrong. Try again.',
    'എന്തോ പിഴച്ചു. വീണ്ടും ശ്രമിക്കൂ.',
  );
}

/// 1v1 battles: both play the same 10 questions, best score wins XP.
class BattlesScreen extends ConsumerStatefulWidget {
  const BattlesScreen({super.key});

  @override
  ConsumerState<BattlesScreen> createState() => _BattlesScreenState();
}

class _BattlesScreenState extends ConsumerState<BattlesScreen> {
  final _code = TextEditingController();
  List<Battle> _battles = const [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(contestsApiProvider).battles();
      if (!mounted) return;
      setState(() {
        _battles = list;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load battles.', 'ബാറ്റിലുകൾ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  Future<void> _run(Future<void> Function() job) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await job();
      await _load();
    } catch (e) {
      if (!mounted) return;
      final s = ref.read(appStringsProvider);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(battleErrorText(s, e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _start() async {
    final s = ref.read(appStringsProvider);
    final api = ref.read(contestsApiProvider);
    List<ExamOption> exams;
    try {
      exams = await api.exams();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(battleErrorText(s, e))));
      return;
    }
    if (!mounted) return;
    final picked = await showModalBottomSheet<ExamOption>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                s.t('Pick a subject area', 'വിഷയം തിരഞ്ഞെടുക്കൂ'),
                style: Theme.of(ctx).textTheme.titleMedium,
              ),
            ),
            for (final e in exams)
              ListTile(
                key: ValueKey('exam-${e.id}'),
                title: Text((s.ml ? e.name['ml'] : null) ?? e.name['en'] ?? ''),
                onTap: () => Navigator.pop(ctx, e),
              ),
          ],
        ),
      ),
    );
    if (picked == null) return;
    await _run(() async {
      await api.create(picked.id);
    });
  }

  Future<void> _join() async {
    final code = _code.text.trim();
    if (code.length < 4) return;
    await _run(() async {
      await ref.read(contestsApiProvider).join(code);
      _code.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Quiz battles', 'ക്വിസ് ബാറ്റിലുകൾ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: false,
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            children: [
              Text(
                s.t(
                  'Challenge a friend: you both answer the same 10 questions. The better score wins more XP.',
                  'കൂട്ടുകാരനെ വെല്ലുവിളിക്കൂ: ഇരുവരും ഒരേ 10 ചോദ്യങ്ങൾ ചെയ്യും. മികച്ച സ്കോറിന് കൂടുതൽ XP.',
                ),
                style: TextStyle(color: VmColors.muted),
              ),
              const SizedBox(height: 12),
              FilledButton(
                key: const ValueKey('start-battle'),
                onPressed: _busy ? null : _start,
                child: VmBusy(busy: _busy, child: Text(s.t('Start a battle', 'ബാറ്റിൽ തുടങ്ങൂ'))),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      key: const ValueKey('battle-code'),
                      controller: _code,
                      textCapitalization: TextCapitalization.characters,
                      maxLength: 12,
                      decoration: InputDecoration(
                        labelText: s.t('Friend\'s code', 'കൂട്ടുകാരന്റെ കോഡ്'),
                        counterText: '',
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    key: const ValueKey('join-battle'),
                    onPressed: _busy ? null : _join,
                    child: VmBusy(busy: _busy, child: Text(s.t('Join', 'ചേരൂ'))),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              if (_battles.isEmpty)
                Text(
                  s.t('No battles yet.', 'ബാറ്റിലുകൾ ഇല്ല.'),
                  key: const ValueKey('no-battles'),
                ),
              for (final b in _battles)
                _BattleCard(
                  battle: b,
                  s: s,
                  onPlay: () async {
                    await context.push('/quiz/${b.quizId}');
                    if (mounted) await _load();
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BattleCard extends StatelessWidget {
  const _BattleCard({
    required this.battle,
    required this.s,
    required this.onPlay,
  });
  final Battle battle;
  final AppStrings s;
  final VoidCallback onPlay;

  String _status() {
    final b = battle;
    if (b.state == 'DONE') {
      final r = switch (b.result) {
        'WIN' => s.t('You won', 'നിങ്ങൾ ജയിച്ചു'),
        'LOSE' => s.t('You lost', 'നിങ്ങൾ തോറ്റു'),
        _ => s.t('Draw', 'സമനില'),
      };
      return '$r · ${_n(b.myScore)} – ${_n(b.theirScore)} · +${b.xpEarned} XP';
    }
    if (b.state == 'EXPIRED') {
      return s.t('Expired', 'സമയം കഴിഞ്ഞു');
    }
    if (b.state == 'WAITING') {
      return s.t(
        'Waiting for a friend to join',
        'കൂട്ടുകാരൻ ചേരുന്നതും കാത്ത്',
      );
    }
    if (b.myDone) {
      return s.t('Waiting for them to finish', 'അവർ തീർക്കുന്നതും കാത്ത്');
    }
    if (b.theirDone) {
      return s.t('They finished. Your turn!', 'അവർ തീർത്തു. ഇനി നിങ്ങൾ!');
    }
    return s.t('Ready to play', 'കളിക്കാം');
  }

  static String _n(double? v) => v == null
      ? '-'
      : (v == v.roundToDouble() ? '${v.toInt()}' : v.toStringAsFixed(1));

  @override
  Widget build(BuildContext context) {
    final b = battle;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: VmCard(
        radius: 16,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              b.opponentName == null
                  ? s.t('Open battle', 'തുറന്ന ബാറ്റിൽ')
                  : s.t('vs ${b.opponentName}', '${b.opponentName}-നെതിരെ'),
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 2),
            Text(
              _status(),
              key: ValueKey('status-${b.id}'),
              style: TextStyle(color: VmColors.muted),
            ),
            if (b.code != null) ...[
              const SizedBox(height: 6),
              Row(
                children: [
                  Text(
                    b.code!,
                    key: ValueKey('code-${b.id}'),
                    style: const TextStyle(
                      fontSize: 20,
                      letterSpacing: 3,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  IconButton(
                    tooltip: s.t('Copy code', 'കോഡ് പകർത്തൂ'),
                    icon: const Icon(Icons.copy, size: 18),
                    onPressed: () =>
                        Clipboard.setData(ClipboardData(text: b.code!)),
                  ),
                ],
              ),
            ],
            if (b.canPlay)
              Align(
                alignment: Alignment.centerRight,
                child: FilledButton(
                  key: ValueKey('play-${b.id}'),
                  onPressed: onPlay,
                  child: Text(s.t('Play', 'കളിക്കൂ')),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
