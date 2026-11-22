import { isQuietHour } from './quiet-hours';

describe('isQuietHour (22:00-06:59 IST)', () => {
  it.each([
    ['2026-11-22T16:29:00.000Z', false], // 21:59 IST
    ['2026-11-22T16:30:00.000Z', true], // 22:00 IST
    ['2026-11-23T01:29:00.000Z', true], // 06:59 IST
    ['2026-11-23T01:30:00.000Z', false], // 07:00 IST
    ['2026-11-22T06:30:00.000Z', false], // 12:00 IST
    ['2026-11-22T18:29:00.000Z', true], // 23:59 IST
    ['2026-11-22T18:30:00.000Z', true], // 00:00 IST
  ])('%s -> %s', (iso, expected) => {
    expect(isQuietHour(new Date(iso))).toBe(expected);
  });
});
