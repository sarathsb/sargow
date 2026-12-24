// Game rules ported from the app's lib/features/arcade/arcade_logic.dart.

/** Daily play allowed in the games. */
export const dailyLimitSeconds = 15 * 60;

/** A source of whole numbers from 0 up to, not including, max. */
export type Dice = (max: number) => number;
export const randomDice: Dice = (max) => Math.floor(Math.random() * max);

export function shuffled<T>(items: readonly T[], dice: Dice): T[] {
  const list = [...items];
  for (let length = list.length; length > 1;) {
    const pick = dice(length--);
    [list[length], list[pick]] = [list[pick], list[length]];
  }
  return list;
}

/** Whole days from 1 January 2026 to a YYYY-MM-DD date. */
export function dayNumber(day: string) {
  return Math.round((Date.parse(`${day.slice(0, 10)}T00:00:00Z`) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

const mask64 = (1n << 64n) - 1n;
const mask32 = (1n << 32n) - 1n;

/** The sequence Dart's Random(seed) gives, so the daily puzzle matches the app. */
export function dartDice(seed: number): Dice {
  let hash = BigInt.asUintN(64, BigInt(seed));
  hash = (~hash & mask64) + (hash << 21n) & mask64;
  hash ^= hash >> 24n;
  hash = hash * 265n & mask64;
  hash ^= hash >> 14n;
  hash = hash * 21n & mask64;
  hash ^= hash >> 28n;
  hash = hash + (hash << 31n) & mask64;
  let state = hash || 0x5a17n;
  const step = () => { state = 0xffffda61n * (state & mask32) + (state >> 32n) & mask64; };
  for (let turn = 0; turn < 4; turn++) step();
  return (max) => {
    const limit = BigInt(max);
    if ((max & (max - 1)) === 0) {
      step();
      return Number(state & mask32 & (limit - 1n));
    }
    let value: bigint;
    let result: bigint;
    do {
      step();
      value = state & mask32;
      result = value % limit;
    } while (value - result + limit > 1n << 32n);
    return Number(result);
  };
}

// Partner's Path

export type Move = 'forward' | 'left' | 'right';
export interface Block { times: number; moves: Move[]; repeat: boolean }
export interface Point { x: number; y: number }
export interface Step extends Point { heading: number }

/** `S` start (facing east), `N` nest, `~` water, `.` land. */
export const levels = [
  { name: { en: 'Kasaragod', ml: 'കാസർഗോഡ്' }, rows: ['S..N'] },
  { name: { en: 'Kannur', ml: 'കണ്ണൂർ' }, rows: ['S..', '~~.', '~~N'] },
  { name: { en: 'Wayanad', ml: 'വയനാട്' }, rows: ['S.....N'] },
  { name: { en: 'Kozhikode', ml: 'കോഴിക്കോട്' }, rows: ['S.~~', '~..~', '~~..', '~~~N'] },
  { name: { en: 'Thrissur', ml: 'തൃശ്ശൂർ' }, rows: ['..N', '.~~', '.~~', 'S~~'] },
  { name: { en: 'Kochi', ml: 'കൊച്ചി' }, rows: ['S....', '~~~~.', 'N~~~.', '.~~~.', '.....'] },
  { name: { en: 'Alappuzha', ml: 'ആലപ്പുഴ' }, rows: ['S.~~~', '~.~~~', '~..~~', '~~.~~', '~~..N'] },
  { name: { en: 'Thiruvananthapuram', ml: 'തിരുവനന്തപുരം' }, rows: ['.....', '.~~~.', '.~N~.', '.~.~.', 'S~...'] },
];
export type Level = typeof levels[number];

export function findMark(level: Level, mark: string): Point {
  const y = level.rows.findIndex((row) => row.includes(mark));
  return { x: level.rows[y].indexOf(mark), y };
}

/** East, south, west, north. */
const headings = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Every place and heading the partner passes through. Stops at water, the edge or the nest. */
export function walk(level: Level, program: Block[]): Step[] {
  const nest = findMark(level, 'N');
  let at: Step = { ...findMark(level, 'S'), heading: 0 };
  const steps = [at];
  for (const move of program.flatMap((block) => Array.from({ length: block.times }, () => block.moves).flat())) {
    if (move === 'forward') {
      const [dx, dy] = headings[at.heading];
      const next = { ...at, x: at.x + dx, y: at.y + dy };
      const tile = level.rows[next.y]?.[next.x];
      if (!tile || tile === '~') break;
      at = next;
    } else at = { ...at, heading: (at.heading + (move === 'right' ? 1 : 3)) % 4 };
    steps.push(at);
    if (at.x === nest.x && at.y === nest.y) break;
  }
  return steps;
}

// Daily Brain Knot

export interface Knot { question: string; options: string[]; answer: number }
const codeWords = ['BOAT', 'LAMP', 'KITE', 'RAIN', 'TREE', 'FISH', 'STAR'];

function shiftLetters(word: string, shift: number) {
  return String.fromCharCode(...Array.from(word, (letter) => 65 + ((letter.charCodeAt(0) - 65 + shift) % 26 + 26) % 26));
}

/** The same puzzle for everyone on that day, on the web and in the app. */
export function knotFor(day: string): Knot {
  const number = dayNumber(day);
  const dice = dartDice(number);
  const a = dice(8) + 2;
  const d = dice(6) + 2;

  function series(term: (index: number) => number): Knot {
    const next = term(4);
    const options = shuffled([...new Set([next, next + d, next - 1, next + 1])], dice);
    return { question: `What comes next? ${[0, 1, 2, 3].map(term).join(', ')}, ?`, options: options.map(String), answer: options.indexOf(next) };
  }

  switch (number % 4) {
    case 0: return series((i) => a + i * d);
    case 1: return series((i) => a + i * d + i * (i - 1) / 2);
    case 2: return series((i) => a * 2 ** i);
    default: {
      const shift = dice(3) + 1;
      const place = dice(codeWords.length);
      const first = codeWords[place];
      const second = codeWords[(place + 1) % codeWords.length];
      const right = shiftLetters(second, shift);
      const options = shuffled([right, shiftLetters(second, shift + 1), shiftLetters(second, -shift), [...right].reverse().join('')], dice);
      return { question: `If ${first} is written ${shiftLetters(first, shift)}, how is ${second} written?`, options, answer: options.indexOf(right) };
    }
  }
}

// Mental maths and Vallam Race

export interface Sum { text: string; answer: number }
export function makeSum(dice: Dice): Sum {
  const a = dice(11) + 2;
  const b = dice(11) + 2;
  switch (dice(4)) {
    case 0: return { text: `${a * 7} + ${b * 9}`, answer: a * 7 + b * 9 };
    case 1: return { text: `${a * 9 + b * 3} − ${b * 3}`, answer: a * 9 };
    case 2: return { text: `${a} × ${b}`, answer: a * b };
    default: return { text: `${a * b} ÷ ${a}`, answer: b };
  }
}

/** Right answers needed to reach the finish. */
export const raceLength = 15;
/** The other boat takes one stroke in this many seconds. */
export const rivalSeconds = 5;

// Word Pairs and Spell It

export const words = [
  { en: 'WATER', ml: 'വെള്ളം' },
  { en: 'TREE', ml: 'മരം' },
  { en: 'FLOWER', ml: 'പൂവ്' },
  { en: 'BOOK', ml: 'പുസ്തകം' },
  { en: 'HOUSE', ml: 'വീട്' },
  { en: 'RIVER', ml: 'പുഴ' },
  { en: 'RAIN', ml: 'മഴ' },
  { en: 'SUN', ml: 'സൂര്യൻ' },
  { en: 'MOON', ml: 'ചന്ദ്രൻ' },
  { en: 'STAR', ml: 'നക്ഷത്രം' },
  { en: 'BIRD', ml: 'പക്ഷി' },
  { en: 'FISH', ml: 'മീൻ' },
  { en: 'ELEPHANT', ml: 'ആന' },
  { en: 'SCHOOL', ml: 'വിദ്യാലയം' },
  { en: 'FRIEND', ml: 'സുഹൃത്ത്' },
  { en: 'MOTHER', ml: 'അമ്മ' },
  { en: 'FATHER', ml: 'അച്ഛൻ' },
  { en: 'MILK', ml: 'പാൽ' },
  { en: 'FIRE', ml: 'തീ' },
  { en: 'MOUNTAIN', ml: 'മല' },
  { en: 'SEA', ml: 'കടൽ' },
  { en: 'SKY', ml: 'ആകാശം' },
  { en: 'ROAD', ml: 'വഴി' },
  { en: 'BOAT', ml: 'വള്ളം' },
];

export function pairDeck(dice: Dice) {
  return shuffled(shuffled(words, dice).slice(0, 6).flatMap(({ en, ml }) => [{ pair: en, text: en, lang: 'en' }, { pair: en, text: ml, lang: 'ml' }]), dice);
}

export function spellRound(dice: Dice) {
  return shuffled(words, dice).slice(0, 8);
}

export function scramble(word: string, dice: Dice) {
  let letters: string[];
  do letters = shuffled([...word], dice); while (letters.join('') === word);
  return letters;
}

// Balloon Pop

export const balloonRounds = 6;

/** Four to six balloons, with sums instead of plain numbers from the fourth round. No two share a value. */
export function balloonRound(round: number, dice: Dice) {
  const balloons = new Map<number, { text: string; value: number }>();
  while (balloons.size < 4 + Math.floor(round / 2)) {
    if (round < 3) {
      const value = dice(99) + 1;
      balloons.set(value, { text: String(value), value });
    } else {
      const a = dice(20) + 1;
      const b = dice(20) + 1;
      balloons.set(a + b, { text: `${a} + ${b}`, value: a + b });
    }
  }
  return [...balloons.values()];
}
