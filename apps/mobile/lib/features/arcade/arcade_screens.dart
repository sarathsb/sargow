import 'dart:async';
import 'dart:math';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart' hide Block;
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/i18n/app_strings.dart';
import '../celebration/result_celebration.dart';
import '../partner/data/partner_api.dart';
import '../tools/offline_tools.dart' show makeSum;
import 'arcade_art.dart';
import 'arcade_logic.dart';

const _pad = EdgeInsets.all(16);

/// The learner's own partner, or the hornbill until one is picked.
PartnerKind _partnerKind(WidgetRef ref) =>
    ref.watch(partnerProvider).valueOrNull?.partner?.kind ?? PartnerKind.vezhu;

String _today() => DateTime.now().toIso8601String().substring(0, 10);

class ArcadeScreen extends ConsumerWidget {
  const ArcadeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    Widget game(Widget art, String name, String about, String route) => Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(route),
        child: Column(
          children: [
            SizedBox(height: 120, width: double.infinity, child: art),
            ListTile(title: Text(name), subtitle: Text(about)),
          ],
        ),
      ),
    );
    final kind = _partnerKind(ref);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Games', 'കളികൾ'))),
      body: ListView(
        padding: _pad,
        children: [
          game(
            ColoredBox(
              color: const Color(0xFF9BD770),
              child: Center(child: Mascot(kind: kind)),
            ),
            s.t("Partner's Path", 'കൂട്ടുകാരന്റെ വഴി'),
            s.t(
              'Stack blocks to guide your partner to the nest.',
              'ബ്ലോക്കുകൾ അടുക്കി കൂട്ടുകാരനെ കൂട്ടിലെത്തിക്കൂ.',
            ),
            '/arcade/path',
          ),
          game(
            const ColoredBox(
              color: Color(0xFFFFE29A),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Mascot(kind: PartnerKind.deepu),
                  Mascot(kind: PartnerKind.pencho),
                  Mascot(kind: PartnerKind.kiran),
                ],
              ),
            ),
            s.t('Daily Brain Knot', 'ദിവസത്തെ ബ്രെയിൻ നോട്ട്'),
            s.t(
              'One new puzzle a day, the same for everyone.',
              'ദിവസം ഒരു പുതിയ ചോദ്യം, എല്ലാവർക്കും ഒന്നുതന്നെ.',
            ),
            '/arcade/knot',
          ),
          game(
            Looping(
              builder: (t) => CustomPaint(
                painter: RacePainter(
                  mine: 0.7,
                  rival: 0.35,
                  t: t,
                  rowing: true,
                ),
              ),
            ),
            s.t('Vallam Race', 'വള്ളംകളി'),
            s.t(
              'Every right sum rows your snake boat forward.',
              'ഓരോ ശരിയുത്തരവും വള്ളം മുന്നോട്ട് തുഴയും.',
            ),
            '/arcade/race',
          ),
          game(
            const ColoredBox(
              color: Color(0xFFD9C7F5),
              child: Center(child: Icon(Icons.style, size: 56)),
            ),
            s.t('Word Pairs', 'വാക്ക് ജോടികൾ'),
            s.t(
              'Match English words with Malayalam.',
              'ഇംഗ്ലീഷും മലയാളവും ചേർക്കൂ.',
            ),
            '/arcade/pairs',
          ),
          game(
            const ColoredBox(
              color: Color(0xFFBDEBFF),
              child: Center(child: Icon(Icons.abc, size: 56)),
            ),
            s.t('Spell It', 'സ്പെല്ലിംഗ്'),
            s.t(
              'Build the English word from its letters.',
              'അക്ഷരങ്ങൾ അടുക്കി ഇംഗ്ലീഷ് വാക്കുണ്ടാക്കൂ.',
            ),
            '/arcade/spell',
          ),
          game(
            const ColoredBox(
              color: Color(0xFFFFD3CC),
              child: Center(child: Icon(Icons.bubble_chart, size: 56)),
            ),
            s.t('Balloon Pop', 'ബലൂൺ പൊട്ടിക്കൽ'),
            s.t(
              'Pop numbers from small to large.',
              'ചെറുതിൽ നിന്ന് വലുതിലേക്ക് പൊട്ടിക്കൂ.',
            ),
            '/arcade/balloons',
          ),
          Text(
            s.t(
              'Games are limited to 15 minutes a day.',
              'കളികൾ ദിവസം 15 മിനിറ്റ് മാത്രം.',
            ),
          ),
        ],
      ),
    );
  }
}

/// Counts time on a game and closes it when today's 15 minutes are used.
/// Held on the phone, so it is a habit guard, not a lock.
class PlayLimit extends ConsumerStatefulWidget {
  const PlayLimit({super.key, required this.title, required this.child});

  final String title;
  final Widget child;

  @override
  ConsumerState<PlayLimit> createState() => _PlayLimitState();
}

class _PlayLimitState extends ConsumerState<PlayLimit> {
  Timer? _timer;
  int? _used;
  late final String _key = 'arcade.seconds.${_today()}';

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() => _used = prefs.getInt(_key) ?? 0);
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      final state = WidgetsBinding.instance.lifecycleState;
      if (state != null && state != AppLifecycleState.resumed) return;
      if (_used! >= dailyLimitSeconds) return;
      setState(() => _used = _used! + 1);
      prefs.setInt(_key, _used!);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final used = _used;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: used == null
          ? const SizedBox.shrink()
          : used >= dailyLimitSeconds
          ? Center(
              child: Padding(
                padding: _pad,
                child: Text(
                  s.t(
                    "That's 15 minutes of games today. See you tomorrow!",
                    'ഇന്നത്തെ 15 മിനിറ്റ് കളി കഴിഞ്ഞു. നാളെ കാണാം!',
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
            )
          : widget.child,
    );
  }
}

// Partner's Path.

class PathScreen extends ConsumerStatefulWidget {
  const PathScreen({super.key});

  @override
  ConsumerState<PathScreen> createState() => _PathScreenState();
}

class _PathScreenState extends ConsumerState<PathScreen> {
  static const _key = 'arcade.path.level';

  int _level = 0;
  final List<Block> _program = [];

  /// The repeat block still being filled.
  Block? _open;
  ({Point<int> at, int heading})? _now;
  Timer? _walk;
  int _turns = 0;
  bool _arrived = false;
  bool _missed = false;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      final saved = prefs.getInt(_key) ?? 0;
      if (mounted) setState(() => _level = saved % levels.length);
    });
  }

  @override
  void dispose() {
    _walk?.cancel();
    super.dispose();
  }

  void _reset({bool clear = false}) {
    _walk?.cancel();
    setState(() {
      _now = null;
      _arrived = false;
      _missed = false;
      if (clear) {
        _program.clear();
        _open = null;
      }
    });
  }

  void _add(Move move) {
    _reset();
    setState(() {
      if (_open != null) {
        _open!.body.add(move);
      } else {
        _program.add(Block.move(move));
      }
    });
  }

  void _go() {
    _reset();
    setState(() => _open = null);
    final level = levels[_level];
    final steps = run(level, expand(_program));
    var i = 0;
    _walk = Timer.periodic(const Duration(milliseconds: 350), (timer) {
      if (i < steps.length) {
        setState(() => _now = steps[i++]);
        return;
      }
      timer.cancel();
      setState(() {
        _arrived = steps.last.at == level.find('N');
        _missed = !_arrived;
      });
      if (_arrived && ref.read(celebrationsEnabledProvider)) {
        final t = ref.read(appStringsProvider);
        showResultCelebration(
          context,
          CelebrationSpec(
            outcome: Outcome.win,
            title: t.t('You reached the nest!', 'കൂട്ടിലെത്തി!'),
            primaryLabel: t.t('Next place', 'അടുത്ത സ്ഥലം'),
            secondaryLabel: t.t('Stay here', 'ഇവിടെ നിൽക്കാം'),
          ),
        ).then((c) {
          if (c == CelebrationChoice.primary && mounted) _nextLevel();
        });
      }
    });
  }

  void _nextLevel() {
    setState(() => _level = (_level + 1) % levels.length);
    SharedPreferences.getInstance().then((p) => p.setInt(_key, _level));
    _reset(clear: true);
  }

  String _label(AppStrings s, Move move) => switch (move) {
    Move.forward => s.t('Move', 'നടക്കുക'),
    Move.left => s.t('Turn left', 'ഇടത്തോട്ട്'),
    Move.right => s.t('Turn right', 'വലത്തോട്ട്'),
  };

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final level = levels[_level];
    final now = _now ?? (at: level.find('S'), heading: 0);
    final columns = level.rows.first.length;
    final kind = _partnerKind(ref);
    // Kept turning the short way: 3 to 0 is a right turn, not three left.
    _turns += ((now.heading - _turns) % 4 + 6) % 4 - 2;
    const glide = Duration(milliseconds: 320);

    Widget map(double width) {
      final cell = min(64.0, width / columns);
      return Center(
        child: SizedBox(
          width: cell * columns,
          height: cell * level.rows.length,
          child: Stack(
            children: [
              Positioned.fill(
                child: RepaintBoundary(
                  child: Looping(
                    builder: (t) =>
                        CustomPaint(painter: MapPainter(level.rows, t)),
                  ),
                ),
              ),
              AnimatedPositioned(
                key: ValueKey(_level),
                duration: glide,
                curve: Curves.easeInOut,
                left: now.at.x * cell,
                top: now.at.y * cell,
                width: cell,
                height: cell,
                child: Stack(
                  children: [
                    Center(
                      child: Mascot(
                        kind: kind,
                        size: cell * 0.72,
                        mood: _arrived
                            ? Mood.happy
                            : _missed
                            ? Mood.sad
                            : Mood.calm,
                      ),
                    ),
                    AnimatedRotation(
                      turns: _turns / 4,
                      duration: glide,
                      child: CustomPaint(
                        size: Size.square(cell),
                        painter: FacingPainter(),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    return PlayLimit(
      title: s.t("Partner's Path", 'കൂട്ടുകാരന്റെ വഴി'),
      child: ListView(
        padding: _pad,
        children: [
          Text(
            '${_level + 1}/${levels.length}  ${s.t(level.en, level.ml)}',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          LayoutBuilder(builder: (context, box) => map(box.maxWidth)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              for (final move in Move.values)
                FilledButton.tonal(
                  key: Key('path-${move.name}'),
                  onPressed: () => _add(move),
                  child: Text(_label(s, move)),
                ),
              if (_open == null)
                for (final times in [2, 3, 4])
                  OutlinedButton(
                    onPressed: () {
                      _reset();
                      setState(() {
                        _open = Block.repeat(times);
                        _program.add(_open!);
                      });
                    },
                    child: Text(s.t('Repeat $times', '$times തവണ')),
                  )
              else
                OutlinedButton(
                  onPressed: () => setState(() => _open = null),
                  child: Text(s.t('End repeat', 'ആവർത്തനം തീർത്തു')),
                ),
            ],
          ),
          Wrap(
            spacing: 4,
            children: [
              for (final b in _program)
                Chip(
                  label: Text(
                    b.move != null
                        ? _label(s, b.move!)
                        : '${b.times}× [${b.body.map((m) => _label(s, m)).join(', ')}]',
                  ),
                ),
            ],
          ),
          Row(
            children: [
              FilledButton(
                key: const Key('path-go'),
                onPressed: _program.isEmpty ? null : _go,
                child: Text(s.t('Go', 'പോകാം')),
              ),
              TextButton(
                onPressed: () => _reset(clear: true),
                child: Text(s.t('Clear', 'മായ്ക്കുക')),
              ),
            ],
          ),
          if (_arrived) ...[
            Confetti(
              child: Text(
                s.t('You reached the nest!', 'കൂട്ടിലെത്തി!'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            FilledButton(
              onPressed: _nextLevel,
              child: Text(s.t('Next place', 'അടുത്ത സ്ഥലം')),
            ),
          ],
          if (_missed)
            Text(
              s.t(
                'Not there yet. Change the blocks and try again.',
                'എത്തിയില്ല. ബ്ലോക്കുകൾ മാറ്റി വീണ്ടും ശ്രമിക്കൂ.',
              ),
            ),
        ],
      ),
    );
  }
}

// Daily Brain Knot.

class KnotScreen extends ConsumerStatefulWidget {
  const KnotScreen({super.key});

  @override
  ConsumerState<KnotScreen> createState() => _KnotScreenState();
}

class _KnotScreenState extends ConsumerState<KnotScreen> {
  final _knot = knotFor(DateTime.now());
  late final String _key = 'arcade.knot.${_today()}';
  int? _chosen;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) setState(() => _chosen = prefs.getInt(_key));
    });
  }

  void _choose(int option) {
    setState(() => _chosen = option);
    SharedPreferences.getInstance().then((p) => p.setInt(_key, option));
    if (ref.read(celebrationsEnabledProvider)) {
      final win = option == _knot.answer;
      showResultCelebration(
        context,
        CelebrationSpec(
          outcome: win ? Outcome.win : Outcome.lose,
          title: win
              ? ref.read(appStringsProvider).t('Solved!', 'ശരിയാക്കി!')
              : ref.read(appStringsProvider).t('Not today', 'ഇന്നല്ല'),
          subtitle: ref
              .read(appStringsProvider)
              .t('Daily Brain Knot', 'ദിവസത്തെ ബ്രെയിൻ നോട്ട്'),
          primaryLabel: ref.read(appStringsProvider).t('Continue', 'തുടരുക'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final right = _chosen == _knot.answer;
    return PlayLimit(
      title: s.t('Daily Brain Knot', 'ദിവസത്തെ ബ്രെയിൻ നോട്ട്'),
      child: ListView(
        padding: _pad,
        children: [
          Confetti(
            key: ValueKey(_chosen != null && right),
            child: Center(
              child: Mascot(
                kind: _partnerKind(ref),
                size: 120,
                mood: _chosen == null
                    ? Mood.calm
                    : right
                    ? Mood.happy
                    : Mood.sad,
              ),
            ),
          ),
          Text(
            s.t(_knot.en, _knot.ml),
            style: Theme.of(context).textTheme.titleLarge,
          ),
          for (final (i, option) in _knot.options.indexed)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: FilledButton.tonal(
                key: Key('knot-$i'),
                onPressed: _chosen == null ? () => _choose(i) : null,
                child: Text(option),
              ),
            ),
          if (_chosen != null) ...[
            Text(
              right
                  ? s.t('Correct! A new knot tomorrow.', 'ശരി! നാളെ പുതിയത്.')
                  : s.t(
                      'The answer is ${_knot.options[_knot.answer]}. Try again tomorrow.',
                      'ശരിയുത്തരം ${_knot.options[_knot.answer]}. നാളെ വീണ്ടും ശ്രമിക്കൂ.',
                    ),
            ),
            // No name or score of anyone else: safe for children to send.
            OutlinedButton.icon(
              onPressed: () => SharePlus.instance.share(
                ShareParams(
                  text:
                      'Sargow Brain Knot ${_today()}: ${right ? 'solved ✅' : 'tried ❌'}',
                ),
              ),
              icon: const Icon(CupertinoIcons.share),
              label: Text(s.t('Share', 'പങ്കിടുക')),
            ),
          ],
        ],
      ),
    );
  }
}

// Vallam Race.

class RaceScreen extends ConsumerStatefulWidget {
  const RaceScreen({super.key});

  @override
  ConsumerState<RaceScreen> createState() => _RaceScreenState();
}

class _RaceScreenState extends ConsumerState<RaceScreen> {
  final _random = Random();
  final _text = TextEditingController();
  late var _sum = makeSum(_random);
  Timer? _timer;
  int _mine = 0;
  int _rival = 0;
  int _seconds = 0;

  bool get _over => _mine >= raceLength || _rival >= raceLength;

  @override
  void dispose() {
    _timer?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _start() {
    _timer?.cancel();
    setState(() {
      _mine = 0;
      _rival = 0;
      _seconds = 0;
      _sum = makeSum(_random);
      _text.clear();
    });
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return timer.cancel();
      setState(() {
        if (++_seconds % rivalSeconds == 0) _rival++;
      });
      if (_over) {
        timer.cancel();
        _celebrate();
      }
    });
  }

  void _answer() {
    final given = int.tryParse(_text.text);
    if (given == null || _over) return;
    setState(() {
      if (given == _sum.answer) _mine++;
      _sum = makeSum(_random);
      _text.clear();
    });
    if (_over) {
      _timer?.cancel();
      _celebrate();
    }
  }

  void _celebrate() {
    if (!ref.read(celebrationsEnabledProvider)) return;
    final s = ref.read(appStringsProvider);
    final win = _mine >= raceLength;
    showResultCelebration(
      context,
      CelebrationSpec(
        outcome: win ? Outcome.win : Outcome.lose,
        title: win
            ? s.t('You won the race!', 'നിങ്ങൾ ജയിച്ചു!')
            : s.t('So close!', 'തൊട്ടടുത്ത്!'),
        subtitle: s.t('Vallam Race', 'വള്ളംകളി'),
        scoreText: '$_mine / $raceLength',
        scoreFraction: _mine / raceLength,
        primaryLabel: s.t('Row again', 'വീണ്ടും തുഴയാം'),
        secondaryLabel: s.t('Close', 'അടയ്ക്കുക'),
      ),
    ).then((c) {
      if (c == CelebrationChoice.primary && mounted) _start();
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final rowing = _timer != null && !_over;
    final river = TweenAnimationBuilder<Offset>(
      // dx is your boat, dy the other one.
      tween: Tween(end: Offset(_mine / raceLength, _rival / raceLength)),
      duration: const Duration(milliseconds: 600),
      curve: Curves.easeOut,
      builder: (context, at, _) => RepaintBoundary(
        child: Looping(
          builder: (t) => CustomPaint(
            size: const Size(double.infinity, 220),
            painter: RacePainter(
              mine: at.dx,
              rival: at.dy,
              t: t,
              rowing: rowing,
            ),
          ),
        ),
      ),
    );
    return PlayLimit(
      title: s.t('Vallam Race', 'വള്ളംകളി'),
      child: ListView(
        padding: _pad,
        children: [
          if (_mine >= raceLength) Confetti(child: river) else river,
          const SizedBox(height: 8),
          Text(
            s.t(
              'You (blue) $_mine/$raceLength  ·  Other (red) $_rival/$raceLength',
              'നിങ്ങൾ (നീല) $_mine/$raceLength  ·  എതിർ (ചുവപ്പ്) $_rival/$raceLength',
            ),
          ),
          if (_timer == null || _over) ...[
            if (_over)
              Text(
                _mine >= raceLength
                    ? s.t('You won the race!', 'നിങ്ങൾ ജയിച്ചു!')
                    : s.t(
                        'The other boat won. Row again!',
                        'എതിർ വള്ളം ജയിച്ചു. വീണ്ടും തുഴയൂ!',
                      ),
              ),
            FilledButton(
              key: const Key('race-start'),
              onPressed: _start,
              child: Text(s.t('Start', 'തുടങ്ങാം')),
            ),
          ] else ...[
            Text(
              '${_sum.text} = ?',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            TextField(
              controller: _text,
              autofocus: true,
              keyboardType: TextInputType.number,
              inputFormatters: [
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(6),
              ],
              // Keeps the keyboard up between strokes.
              onEditingComplete: _answer,
            ),
            FilledButton(onPressed: _answer, child: Text(s.t('Row', 'തുഴയുക'))),
          ],
        ],
      ),
    );
  }
}
