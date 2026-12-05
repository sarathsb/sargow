/// Game rules, kept free of widgets so they can be tested.
library;

import 'dart:math';

/// Daily play allowed in the arcade.
const dailyLimitSeconds = 15 * 60;

// Partner's Path.

enum Move { forward, left, right }

/// One block: a single move, or [times] repeats of [body].
class Block {
  Block.move(Move this.move) : times = 1, body = [];
  Block.repeat(this.times) : move = null, body = [];

  final Move? move;
  final int times;
  final List<Move> body;
}

List<Move> expand(List<Block> program) => [
  for (final b in program)
    if (b.move != null)
      b.move!
    else
      for (var i = 0; i < b.times; i++) ...b.body,
];

/// `S` start (facing east), `N` nest, `~` water, `.` land.
class Level {
  const Level(this.en, this.ml, this.rows);

  final String en;
  final String ml;
  final List<String> rows;

  Point<int> find(String mark) {
    for (var y = 0; y < rows.length; y++) {
      final x = rows[y].indexOf(mark);
      if (x >= 0) return Point(x, y);
    }
    throw StateError('no $mark in $en');
  }

  bool isLand(Point<int> p) =>
      p.y >= 0 &&
      p.y < rows.length &&
      p.x >= 0 &&
      p.x < rows[p.y].length &&
      rows[p.y][p.x] != '~';
}

const levels = [
  Level('Kasaragod', 'കാസർഗോഡ്', ['S..N']),
  Level('Kannur', 'കണ്ണൂർ', ['S..', '~~.', '~~N']),
  Level('Wayanad', 'വയനാട്', ['S.....N']),
  Level('Kozhikode', 'കോഴിക്കോട്', ['S.~~', '~..~', '~~..', '~~~N']),
  Level('Thrissur', 'തൃശ്ശൂർ', ['..N', '.~~', '.~~', 'S~~']),
  Level('Kochi', 'കൊച്ചി', ['S....', '~~~~.', 'N~~~.', '.~~~.', '.....']),
  Level('Alappuzha', 'ആലപ്പുഴ', ['S.~~~', '~.~~~', '~..~~', '~~.~~', '~~..N']),
  Level('Thiruvananthapuram', 'തിരുവനന്തപുരം', [
    '.....',
    '.~~~.',
    '.~N~.',
    '.~.~.',
    'S~...',
  ]),
];

/// East, south, west, north.
const headings = [Point(1, 0), Point(0, 1), Point(-1, 0), Point(0, -1)];

/// Every place and heading the partner passes through. Stops at water or the
/// edge, and at the nest.
List<({Point<int> at, int heading})> run(Level level, List<Move> moves) {
  var at = level.find('S');
  var heading = 0;
  final steps = [(at: at, heading: heading)];
  final nest = level.find('N');
  for (final move in moves) {
    if (move == Move.forward) {
      final next = at + headings[heading];
      if (!level.isLand(next)) break;
      at = next;
    } else {
      heading = (heading + (move == Move.right ? 1 : 3)) % 4;
    }
    steps.add((at: at, heading: heading));
    if (at == nest) break;
  }
  return steps;
}

// Daily Brain Knot.

class Knot {
  const Knot(this.en, this.ml, this.options, this.answer);

  final String en;
  final String ml;
  final List<String> options;
  final int answer;
}

int dayNumber(DateTime day) => DateTime.utc(
  day.year,
  day.month,
  day.day,
).difference(DateTime.utc(2026)).inDays;

String _letters(String word, int shift) =>
    String.fromCharCodes(word.codeUnits.map((c) => 65 + (c - 65 + shift) % 26));

const _codeWords = ['BOAT', 'LAMP', 'KITE', 'RAIN', 'TREE', 'FISH', 'STAR'];

/// The same puzzle for everyone on [day].
Knot knotFor(DateTime day) {
  final number = dayNumber(day);
  final random = Random(number);
  final a = random.nextInt(8) + 2;
  final d = random.nextInt(6) + 2;

  Knot series(List<int> shown, int next) {
    final options = {next, next + d, next - 1, next + 1}.toList()
      ..shuffle(random);
    final text = shown.join(', ');
    return Knot(
      'What comes next?  $text, ?',
      'അടുത്തത് ഏത്?  $text, ?',
      [for (final o in options) '$o'],
      options.indexOf(next),
    );
  }

  switch (number % 4) {
    case 0:
      return series([for (var i = 0; i < 4; i++) a + i * d], a + 4 * d);
    case 1:
      // The gap grows by one each time.
      int term(int i) => a + i * d + i * (i - 1) ~/ 2;
      return series([for (var i = 0; i < 4; i++) term(i)], term(4));
    case 2:
      return series([for (var i = 0; i < 4; i++) a << i], a << 4);
    default:
      final shift = random.nextInt(3) + 1;
      final first = _codeWords[random.nextInt(_codeWords.length)];
      final second =
          _codeWords[(_codeWords.indexOf(first) + 1) % _codeWords.length];
      final right = _letters(second, shift);
      final options = [
        right,
        _letters(second, shift + 1),
        _letters(second, -shift),
        right.split('').reversed.join(),
      ]..shuffle(random);
      final coded = _letters(first, shift);
      return Knot(
        'If $first is written $coded, how is $second written?',
        '$first എന്നത് $coded എന്നെഴുതിയാൽ $second എങ്ങനെ എഴുതും?',
        options,
        options.indexOf(right),
      );
  }
}

// Vallam Race.

/// Right answers needed to reach the finish.
const raceLength = 15;

/// The other boat takes one stroke in this many seconds.
const rivalSeconds = 5;

// Word Pairs and Spell It.

typedef Word = ({String en, String ml});

const words = <Word>[
  (en: 'WATER', ml: 'വെള്ളം'),
  (en: 'TREE', ml: 'മരം'),
  (en: 'FLOWER', ml: 'പൂവ്'),
  (en: 'BOOK', ml: 'പുസ്തകം'),
  (en: 'HOUSE', ml: 'വീട്'),
  (en: 'RIVER', ml: 'പുഴ'),
  (en: 'RAIN', ml: 'മഴ'),
  (en: 'SUN', ml: 'സൂര്യൻ'),
  (en: 'MOON', ml: 'ചന്ദ്രൻ'),
  (en: 'STAR', ml: 'നക്ഷത്രം'),
  (en: 'BIRD', ml: 'പക്ഷി'),
  (en: 'FISH', ml: 'മീൻ'),
  (en: 'ELEPHANT', ml: 'ആന'),
  (en: 'SCHOOL', ml: 'വിദ്യാലയം'),
  (en: 'FRIEND', ml: 'സുഹൃത്ത്'),
  (en: 'MOTHER', ml: 'അമ്മ'),
  (en: 'FATHER', ml: 'അച്ഛൻ'),
  (en: 'MILK', ml: 'പാൽ'),
  (en: 'FIRE', ml: 'തീ'),
  (en: 'MOUNTAIN', ml: 'മല'),
  (en: 'SEA', ml: 'കടൽ'),
  (en: 'SKY', ml: 'ആകാശം'),
  (en: 'ROAD', ml: 'വഴി'),
  (en: 'BOAT', ml: 'വള്ളം'),
];

/// One card: [pair] is the word's place in [words].
typedef PairCard = ({int pair, String text});

const pairCount = 6;

List<int> _pickWords(Random random, int count) =>
    (List.generate(words.length, (i) => i)..shuffle(random)).sublist(0, count);

List<PairCard> pairDeck(Random random) => [
  for (final i in _pickWords(random, pairCount)) ...[
    (pair: i, text: words[i].en),
    (pair: i, text: words[i].ml),
  ],
]..shuffle(random);

const spellCount = 8;

/// Places in [words] to spell in one game.
List<int> spellRound(Random random) => _pickWords(random, spellCount);

List<String> scramble(String word, Random random) {
  final letters = word.split('');
  do {
    letters.shuffle(random);
  } while (letters.join() == word);
  return letters;
}

// Balloon Pop.

typedef Balloon = ({String text, int value});

const balloonRounds = 6;

/// Four to six balloons; sums instead of plain numbers from the fourth round.
List<Balloon> balloonRound(int round, Random random) {
  final balloons = <int, Balloon>{};
  while (balloons.length < 4 + round ~/ 2) {
    if (round < 3) {
      final n = random.nextInt(99) + 1;
      balloons[n] = (text: '$n', value: n);
    } else {
      final a = random.nextInt(20) + 1;
      final b = random.nextInt(20) + 1;
      balloons[a + b] = (text: '$a + $b', value: a + b);
    }
  }
  return balloons.values.toList();
}
