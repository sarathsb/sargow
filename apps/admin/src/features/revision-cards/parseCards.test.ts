import { describe, expect, it } from 'vitest';
import { parseCards } from './parseCards';

describe('pasted revision cards', () => {
  it('reads question and answer, with optional Malayalam', () => {
    expect(parseCards('Capital of Kerala? | Thiruvananthapuram\n\nQ | A | ചോദ്യം | ഉത്തരം', false)).toEqual({
      cards: [
        { front: { en: 'Capital of Kerala?' }, back: { en: 'Thiruvananthapuram' } },
        { front: { en: 'Q', ml: 'ചോദ്യം' }, back: { en: 'A', ml: 'ഉത്തരം' } },
      ],
      badLines: [],
    });
  });

  it('takes leading marks and reports lines it cannot read', () => {
    expect(parseCards('3\tDefine work\tForce times distance\nno answer here\n99 | q | a', true)).toEqual({
      cards: [{ front: { en: 'Define work' }, back: { en: 'Force times distance' }, marks: 3 }],
      badLines: [2, 3],
    });
  });
});
