/// Word Pairs, Spell It and Balloon Pop.
library;

import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../celebration/result_celebration.dart';
import 'arcade_art.dart';
import 'arcade_logic.dart';
import 'arcade_screens.dart' show PlayLimit;

const _pad = EdgeInsets.all(16);

Duration _motion(BuildContext context, int milliseconds) =>
    MediaQuery.of(context).disableAnimations
    ? Duration.zero
    : Duration(milliseconds: milliseconds);

/// The end of a game: confetti, the result and another go.
class _Finished extends ConsumerWidget {
  const _Finished({required this.message, required this.onAgain});

  final String message;
  final VoidCallback onAgain;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return CelebrateOnce(
      spec: CelebrationSpec(
        outcome: Outcome.win,
        subtitle: message,
        primaryLabel: s.t('Play again', 'വീണ്ടും'),
        secondaryLabel: s.t('Close', 'അടയ്ക്കുക'),
      ),
      onChoice: (c) {
        if (c == CelebrationChoice.primary) onAgain();
      },
      child: _body(context, ref),
    );
  }

  Widget _body(BuildContext context, WidgetRef ref) => Confetti(
    child: Column(
      children: [
        const Mascot(mood: Mood.happy),
        Text(
          message,
          style: Theme.of(context).textTheme.titleLarge,
          textAlign: TextAlign.center,
        ),
        FilledButton(
          onPressed: onAgain,
          child: Text(ref.watch(appStringsProvider).t('Play again', 'വീണ്ടും')),
        ),
      ],
    ),
  );
}

// Word Pairs.

class PairsScreen extends ConsumerStatefulWidget {
  const PairsScreen({super.key, this.random});

  final Random? random;

  @override
  ConsumerState<PairsScreen> createState() => _PairsScreenState();
}

class _PairsScreenState extends ConsumerState<PairsScreen> {
  late final _random = widget.random ?? Random();
  late var _deck = pairDeck(_random);
  final Set<int> _found = {};
  final List<int> _up = [];
  Timer? _hide;
  int _turns = 0;
  int _game = 0;

  @override
  void dispose() {
    _hide?.cancel();
    super.dispose();
  }

  void _flip(int i) {
    if (_up.length == 2 || _up.contains(i) || _found.contains(i)) return;
    setState(() {
      _up.add(i);
      if (_up.length < 2) return;
      _turns++;
      if (_deck[_up[0]].pair == _deck[_up[1]].pair) {
        _found.addAll(_up);
        _up.clear();
      } else {
        _hide = Timer(const Duration(milliseconds: 900), () {
          setState(_up.clear);
        });
      }
    });
  }

  void _again() {
    _hide?.cancel();
    setState(() {
      _deck = pairDeck(_random);
      _found.clear();
      _up.clear();
      _turns = 0;
      _game++;
    });
  }

  Widget _card(int i) {
    final scheme = Theme.of(context).colorScheme;
    final shown = _up.contains(i) || _found.contains(i);
    return GestureDetector(
      key: Key('card-$i'),
      onTap: () => _flip(i),
      child: TweenAnimationBuilder<double>(
        key: ValueKey(_game),
        tween: Tween(end: shown ? pi : 0),
        duration: _motion(context, 300),
        builder: (context, angle, _) {
          final face = angle > pi / 2;
          return Transform(
            alignment: Alignment.center,
            transform: Matrix4.identity()
              ..setEntry(3, 2, 0.001)
              // The far side is turned back so the word is not mirrored.
              ..rotateY(face ? angle - pi : angle),
            child: Card(
              color: !face
                  ? scheme.primary
                  : _found.contains(i)
                  ? scheme.tertiaryContainer
                  : scheme.surface,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(6),
                  child: FittedBox(
                    child: face
                        ? Text(
                            _deck[i].text,
                            style: Theme.of(context).textTheme.titleMedium,
                          )
                        : Icon(Icons.question_mark, color: scheme.onPrimary),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return PlayLimit(
      title: s.t('Word Pairs', 'വാക്ക് ജോടികൾ'),
      child: ListView(
        padding: _pad,
        children: [
          Text(
            s.t(
              'Match each English word with its Malayalam meaning.',
              'ഓരോ ഇംഗ്ലീഷ് വാക്കും അതിന്റെ മലയാളവുമായി ചേർക്കൂ.',
            ),
          ),
          Text(s.t('Turns: $_turns', 'നീക്കങ്ങൾ: $_turns')),
          GridView.count(
            crossAxisCount: 3,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            children: [for (var i = 0; i < _deck.length; i++) _card(i)],
          ),
          if (_found.length == _deck.length)
            _Finished(
              message: s.t(
                'All pairs found in $_turns turns!',
                '$_turns നീക്കങ്ങളിൽ എല്ലാ ജോടിയും കിട്ടി!',
              ),
              onAgain: _again,
            ),
        ],
      ),
    );
  }
}

// Spell It.

class SpellScreen extends ConsumerStatefulWidget {
  const SpellScreen({super.key, this.random});

  final Random? random;

  @override
  ConsumerState<SpellScreen> createState() => _SpellScreenState();
}

class _SpellScreenState extends ConsumerState<SpellScreen> {
  late final _random = widget.random ?? Random();
  late List<int> _round;
  late List<String> _letters;

  /// Places in [_letters], in the order tapped.
  final List<int> _used = [];
  int _at = 0;

  @override
  void initState() {
    super.initState();
    _newRound();
  }

  void _newRound() {
    _round = spellRound(_random);
    _at = 0;
    _newWord();
  }

  void _newWord() {
    _used.clear();
    _letters = scramble(words[_round[_at]].en, _random);
  }

  void _next() => setState(() {
    _at++;
    if (_at < _round.length) _newWord();
  });

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final style = Theme.of(context).textTheme.headlineMedium;
    final done = _at >= _round.length;

    List<Widget> play() {
      final word = words[_round[_at]];
      final built = [for (final i in _used) _letters[i]].join();
      final right = built == word.en;
      final wrong = !right && built.length == word.en.length;
      return [
        Text('${_at + 1}/${_round.length}'),
        Text(word.ml, style: style, textAlign: TextAlign.center),
        const SizedBox(height: 12),
        AnimatedSwitcher(
          duration: _motion(context, 200),
          transitionBuilder: (child, animation) =>
              ScaleTransition(scale: animation, child: child),
          child: Text(
            [
              for (var i = 0; i < word.en.length; i++)
                i < built.length ? built[i] : '_',
            ].join(' '),
            key: ValueKey('$_at$built'),
            style: style,
            textAlign: TextAlign.center,
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          alignment: WrapAlignment.center,
          children: [
            for (final (i, letter) in _letters.indexed)
              FilledButton.tonal(
                key: Key('letter-$i'),
                onPressed: _used.contains(i) || right || wrong
                    ? null
                    : () => setState(() => _used.add(i)),
                child: Text(letter),
              ),
          ],
        ),
        if (wrong)
          Text(
            s.t(
              'Not quite. Clear and try again.',
              'ശരിയായില്ല. മായ്ച്ച് വീണ്ടും ശ്രമിക്കൂ.',
            ),
            textAlign: TextAlign.center,
          ),
        if (right) ...[
          Confetti(
            child: Center(child: Text(s.t('Correct!', 'ശരി!'), style: style)),
          ),
          FilledButton(
            key: const Key('spell-next'),
            onPressed: _next,
            child: Text(s.t('Next', 'അടുത്തത്')),
          ),
        ] else
          TextButton(
            onPressed: () => setState(_used.clear),
            child: Text(s.t('Clear', 'മായ്ക്കുക')),
          ),
      ];
    }

    return PlayLimit(
      title: s.t('Spell It', 'സ്പെല്ലിംഗ്'),
      child: ListView(
        padding: _pad,
        children: done
            ? [
                _Finished(
                  message: s.t(
                    'You spelt all $spellCount words!',
                    '$spellCount വാക്കുകളും എഴുതി!',
                  ),
                  onAgain: () => setState(_newRound),
                ),
              ]
            : play(),
      ),
    );
  }
}

// Balloon Pop.

const _balloonColors = [
  Color(0xFF1255A5),
  Color(0xFF6A2FB3),
  Color(0xFFC0392B),
  Color(0xFF1E7A46),
  Color(0xFF9A4D00),
  Color(0xFF071B35),
];

class BalloonScreen extends ConsumerStatefulWidget {
  const BalloonScreen({super.key, this.random});

  final Random? random;

  @override
  ConsumerState<BalloonScreen> createState() => _BalloonScreenState();
}

class _BalloonScreenState extends ConsumerState<BalloonScreen> {
  late final _random = widget.random ?? Random();
  late var _balloons = balloonRound(0, _random);
  final Set<int> _popped = {};
  int _round = 0;
  int _mistakes = 0;
  bool _missed = false;

  void _pop(int i) {
    final smallest = [
      for (var j = 0; j < _balloons.length; j++)
        if (!_popped.contains(j)) _balloons[j].value,
    ].reduce(min);
    setState(() {
      _missed = _balloons[i].value != smallest;
      if (_missed) {
        _mistakes++;
        return;
      }
      _popped.add(i);
      if (_popped.length == _balloons.length) {
        _round++;
        if (_round < balloonRounds) {
          _balloons = balloonRound(_round, _random);
          _popped.clear();
        }
      }
    });
  }

  void _again() => setState(() {
    _round = 0;
    _mistakes = 0;
    _missed = false;
    _popped.clear();
    _balloons = balloonRound(0, _random);
  });

  Widget _balloon(int i) {
    final gone = _popped.contains(i);
    return Looping(
      period: const Duration(seconds: 3),
      builder: (t) => Transform.translate(
        offset: Offset(0, sin(t * 2 * pi + i) * 8),
        child: AnimatedScale(
          scale: gone ? 0 : 1,
          duration: _motion(context, 200),
          curve: Curves.easeInBack,
          child: GestureDetector(
            key: Key('balloon-$i'),
            onTap: gone ? null : () => _pop(i),
            child: Container(
              width: 96,
              height: 116,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: _balloonColors[i % _balloonColors.length],
                borderRadius: const BorderRadius.all(Radius.elliptical(48, 58)),
              ),
              child: Text(
                _balloons[i].text,
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(color: Colors.white),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return PlayLimit(
      title: s.t('Balloon Pop', 'ബലൂൺ പൊട്ടിക്കൽ'),
      child: ListView(
        padding: _pad,
        children: _round >= balloonRounds
            ? [
                _Finished(
                  message: s.t(
                    'All popped! Mistakes: $_mistakes',
                    'എല്ലാം പൊട്ടിച്ചു! തെറ്റുകൾ: $_mistakes',
                  ),
                  onAgain: _again,
                ),
              ]
            : [
                Text(
                  s.t(
                    'Pop from the smallest to the largest.',
                    'ചെറുതിൽ നിന്ന് വലുതിലേക്ക് പൊട്ടിക്കൂ.',
                  ),
                ),
                Text('${_round + 1}/$balloonRounds'),
                const SizedBox(height: 16),
                Wrap(
                  key: ValueKey(_round),
                  spacing: 16,
                  runSpacing: 24,
                  alignment: WrapAlignment.center,
                  children: [
                    for (var i = 0; i < _balloons.length; i++) _balloon(i),
                  ],
                ),
                if (_missed)
                  Padding(
                    padding: _pad,
                    child: Text(
                      s.t('There is a smaller one!', 'ഇതിലും ചെറുത് ഉണ്ട്!'),
                      textAlign: TextAlign.center,
                    ),
                  ),
              ],
      ),
    );
  }
}
