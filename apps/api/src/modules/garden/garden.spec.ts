import { plantFor, reviewIntervalDays, sortPlants } from './garden';

const at = (iso: string) => new Date(iso);

describe('garden', () => {
  it('weak topics need water sooner', () => {
    expect(reviewIntervalDays(10)).toBe(1);
    expect(reviewIntervalDays(40)).toBe(3);
    expect(reviewIntervalDays(60)).toBe(7);
    expect(reviewIntervalDays(80)).toBe(14);
    expect(reviewIntervalDays(95)).toBe(30);
  });

  it('is healthy before the interval, thirsty at it, wilting a full interval later', () => {
    const practiced = at('2026-11-01T10:00:00+05:30');
    expect(plantFor(60, practiced, at('2026-11-05T10:00:00+05:30')).state).toBe(
      'HEALTHY',
    );
    expect(plantFor(60, practiced, at('2026-11-08T10:00:00+05:30')).state).toBe(
      'THIRSTY',
    );
    expect(plantFor(60, practiced, at('2026-11-14T10:00:00+05:30')).state).toBe(
      'THIRSTY',
    );
    expect(plantFor(60, practiced, at('2026-11-15T10:00:00+05:30')).state).toBe(
      'WILTING',
    );
  });

  it('counts IST days, so 11 pm and 1 am are different days', () => {
    const late = at('2026-11-01T23:30:00+05:30');
    expect(plantFor(10, late, at('2026-11-02T00:30:00+05:30')).dueIn).toBe(0);
  });

  it('lists wilting first, then thirsty, then healthy', () => {
    const sorted = sortPlants([
      { id: 'a', state: 'HEALTHY' as const, dueIn: 5 },
      { id: 'b', state: 'WILTING' as const, dueIn: -9 },
      { id: 'c', state: 'THIRSTY' as const, dueIn: 0 },
    ]);
    expect(sorted.map((p) => p.id)).toEqual(['b', 'c', 'a']);
  });
});
