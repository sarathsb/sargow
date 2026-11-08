import {
  cancellationTerms,
  findRuleOverlap,
  generateSlots,
  istDateKey,
  istToUtc,
  joinWindow,
  parseClock,
  teacherShare,
} from './live-rules';

// Monday 2026-11-09, 09:00 IST
const NOW = new Date('2026-11-09T03:30:00Z');

describe('IST helpers', () => {
  it('converts between IST clock times and UTC', () => {
    expect(istToUtc('2026-11-09', 16 * 60).toISOString()).toBe(
      '2026-11-09T10:30:00.000Z',
    );
    expect(istDateKey(new Date('2026-11-09T19:00:00Z'))).toBe('2026-11-10');
    expect(parseClock('16:30')).toBe(990);
    expect(parseClock('24:00')).toBe(1440);
    expect(parseClock('7:00')).toBeNull();
    expect(parseClock('25:00')).toBeNull();
  });

  it('finds overlapping ranges on the same weekday only', () => {
    expect(
      findRuleOverlap([
        { weekday: 1, startMinute: 960, endMinute: 1080 },
        { weekday: 2, startMinute: 960, endMinute: 1080 },
      ]),
    ).toBeNull();
    expect(
      findRuleOverlap([
        { weekday: 1, startMinute: 960, endMinute: 1080 },
        { weekday: 1, startMinute: 1020, endMinute: 1140 },
      ]),
    ).not.toBeNull();
  });
});

describe('generateSlots', () => {
  const monday = { weekday: 1, startMinute: 16 * 60, endMinute: 19 * 60 };
  const base = {
    rules: [monday],
    timeOff: new Set<string>(),
    busy: [],
    durationMinutes: 45,
    bufferMinutes: 15,
    maxPerDay: 6,
    now: NOW,
    days: 0,
  };
  const ist = (d: Date) =>
    new Date(d.getTime() + 330 * 60_000).toISOString().slice(11, 16);

  it('steps through the range by duration plus buffer', () => {
    expect(generateSlots(base).map(ist)).toEqual(['16:00', '17:00', '18:00']);
  });

  it('keeps the buffer around busy sessions', () => {
    const busy = [
      {
        startsAt: istToUtc('2026-11-09', 17 * 60 + 10),
        endsAt: istToUtc('2026-11-09', 17 * 60 + 40),
      },
    ];
    expect(generateSlots({ ...base, busy }).map(ist)).toEqual([
      '16:00',
      '18:00',
    ]);
  });

  it('skips days off, the lead time and full days', () => {
    expect(
      generateSlots({ ...base, timeOff: new Set(['2026-11-09']) }),
    ).toEqual([]);
    const late = new Date('2026-11-09T11:00:00Z'); // 16:30 IST
    expect(generateSlots({ ...base, now: late }).map(ist)).toEqual([]);
    expect(generateSlots({ ...base, maxPerDay: 2 }).map(ist)).toEqual([
      '16:00',
      '17:00',
    ]);
  });

  it('covers the following weeks', () => {
    expect(generateSlots({ ...base, days: 14 })).toHaveLength(9);
  });
});

describe('cancellationTerms', () => {
  const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

  it('refunds students fully a day ahead, half after that, and not inside 2 hours', () => {
    expect(
      cancellationTerms({
        actor: 'STUDENT',
        paidInPaise: 50000,
        startsAt: at(30),
        now: NOW,
      }),
    ).toEqual({ allowed: true, refundInPaise: 50000 });
    expect(
      cancellationTerms({
        actor: 'STUDENT',
        paidInPaise: 50001,
        startsAt: at(5),
        now: NOW,
      }),
    ).toEqual({ allowed: true, refundInPaise: 25000 });
    expect(
      cancellationTerms({
        actor: 'STUDENT',
        paidInPaise: 50000,
        startsAt: at(1),
        now: NOW,
      }).allowed,
    ).toBe(false);
  });

  it('always refunds in full when the teacher cancels', () => {
    expect(
      cancellationTerms({
        actor: 'TEACHER',
        paidInPaise: 50000,
        startsAt: at(1),
        now: NOW,
      }),
    ).toEqual({ allowed: true, refundInPaise: 50000 });
  });
});

describe('joinWindow and teacherShare', () => {
  it('opens 10 minutes early and closes at the end', () => {
    const session = { startsAt: at(0.5), endsAt: at(1.25) };
    function at(h: number) {
      return new Date(NOW.getTime() + h * 3_600_000);
    }
    expect(joinWindow(session, NOW).open).toBe(false);
    expect(joinWindow(session, at(0.4)).open).toBe(true);
    expect(joinWindow(session, at(1.25)).ended).toBe(true);
  });

  it('keeps 80% for the teacher', () => {
    expect(teacherShare(50000)).toBe(40000);
  });
});
