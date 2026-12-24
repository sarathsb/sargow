import { describe, expect, it } from 'vitest';
import { balloonRound, dayNumber, findMark, knotFor, levels, makeSum, pairDeck, randomDice, scramble, walk, type Block } from './arcade-logic';

const go = (...moves: Block['moves']): Block => ({ times: 1, moves, repeat: false });

describe('daily brain knot', () => {
  // Printed by the app's own knotFor for 1 to 4 January 2026, one of each kind of puzzle.
  it.each([
    ['2026-01-01', 'What comes next? 9, 16, 23, 30, ?', ['36', '38', '44', '37'], 3],
    ['2026-01-02', 'What comes next? 6, 11, 17, 24, ?', ['31', '37', '32', '33'], 2],
    ['2026-01-03', 'What comes next? 3, 6, 12, 24, ?', ['53', '49', '47', '48'], 3],
    ['2026-01-04', 'If BOAT is written DQCV, how is LAMP written?', ['NCOR', 'JYKN', 'ODPS', 'ROCN'], 0],
  ])('matches the app on %s', (day, question, options, answer) => {
    expect(knotFor(day)).toEqual({ question, options, answer });
  });
});

describe('partner’s path', () => {
  it('stops at water and the edge, and ends on the nest', () => {
    const reach = (level: typeof levels[number], program: Block[]) => walk(level, program).at(-1);
    expect(reach(levels[0], [{ times: 4, moves: ['forward'], repeat: true }])).toEqual({ ...findMark(levels[0], 'N'), heading: 0 });
    expect(reach(levels[1], [go('right', 'forward')])).toMatchObject({ x: 0, y: 0 });
    expect(reach(levels[0], [go('left', 'forward')])).toMatchObject({ x: 0, y: 0, heading: 3 });
  });
});

describe('random games', () => {
  it('deals playable rounds', () => {
    for (let turn = 0; turn < 200; turn++) {
      const deck = pairDeck(randomDice);
      expect(deck).toHaveLength(12);
      expect(new Set(deck.map((card) => card.pair)).size).toBe(6);
      const balloons = balloonRound(5, randomDice);
      expect(new Set(balloons.map((item) => item.value)).size).toBe(6);
      expect(scramble('SUN', randomDice).join('')).not.toBe('SUN');
      expect(Number.isInteger(makeSum(randomDice).answer)).toBe(true);
    }
  });
});

it('counts days across a year end', () => {
  expect(dayNumber('2027-01-01')).toBe(365);
});
