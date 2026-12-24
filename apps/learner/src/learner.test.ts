import { describe, expect, it } from 'vitest';
import { battleStatus, timeRemaining, type Battle } from './contests';
import { mergeGroups } from './groups';
import { countdownText } from './home-cards';
import { speechChunks } from './read-aloud';
import { ageOn, convert, elements, findElements, gradeFor } from './tool-data';

describe('education groups', () => {
  const all = [{ code: 'HS', name: { en: 'High School' } }, { code: 'SAINIK_SCHOOL', name: { en: 'Sainik School' }, caption: 'Entrance' }];
  it('keeps every group in panel order and marks the ones with nothing published', () => {
    expect(mergeGroups(all, [{ level: 'SAINIK_SCHOOL' }]).map((row) => [row.code, row.hasContent])).toEqual([['HS', false], ['SAINIK_SCHOOL', true]]);
  });
  it('falls back to the published groups', () => {
    expect(mergeGroups(undefined, [{ level: 'HS', name: { en: 'High School' } }])).toEqual([{ code: 'HS', name: { en: 'High School' }, caption: '', hasContent: true }]);
  });
  it('does not call a group empty when the published list is unknown', () => {
    expect(mergeGroups(all, undefined).every((row) => row.hasContent)).toBe(true);
  });
});

describe('contests', () => {
  const battle: Battle = {
    id: 'b', quizId: 'q', code: null, state: 'ACTIVE', expiresAt: '', opponent: null, myDone: false, theirDone: true,
    myScore: null, theirScore: null, result: null, xpEarned: 0,
  };
  it('says whose turn it is and the result', () => {
    expect(battleStatus(battle)).toContain('Your turn');
    expect(battleStatus({ ...battle, state: 'DONE', result: 'WIN', myScore: 8, theirScore: 0, xpEarned: 20 })).toBe('You won · 8 to 0 · +20 XP');
  });
  it('shows the time left in the week', () => {
    const now = Date.parse('2026-12-24T00:00:00Z');
    expect(timeRemaining('2026-12-26T03:30:00Z', now)).toBe('2d 3h left');
    expect(timeRemaining('2026-12-23T00:00:00Z', now)).toBe('Ending now');
  });
});

describe('study tools', () => {
  it('has the full periodic table', () => {
    expect(elements).toHaveLength(118);
    expect(findElements('fe').map((item) => item.name)).toContain('Iron');
    expect(findElements('118')[0]).toMatchObject({ symbol: 'Og', valency: undefined });
  });
  it('converts units', () => {
    expect(convert(100, 'Temperature', '°C', '°F')).toBe(212);
    expect(convert(1, 'Length', 'kilometre', 'metre')).toBe(1000);
  });
  it('grades and ages like the app', () => {
    expect([90, 89.9, 30, 29].map(gradeFor)).toEqual(['A+', 'A', 'D+', 'D']);
    expect(ageOn('2000-01-31', '2026-03-01')).toEqual({ years: 26, months: 1, days: 0 });
    expect(ageOn('2005-06-15', '2026-01-01')).toEqual({ years: 20, months: 6, days: 17 });
  });
  it('counts down to an exam', () => {
    expect(countdownText({ name: 'SSLC', date: '2027-01-02' }, '2026-12-24')).toBe('9 days to SSLC');
    expect(countdownText({ name: '', date: '2026-12-24' }, '2026-12-24')).toBe('Your exam is today. All the best!');
  });
  it('splits speech without losing words', () => {
    const text = 'One short sentence. '.repeat(40).trim();
    const chunks = speechChunks(text);
    expect(chunks.every((chunk) => chunk.length <= 200)).toBe(true);
    expect(chunks.join(' ')).toBe(text);
  });
});
