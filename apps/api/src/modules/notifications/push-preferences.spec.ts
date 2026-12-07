import { NotificationKind } from '@prisma/client';
import { inPersonalQuietHours, pushAllowed } from './push-preferences';

// 00:00 IST is 18:30 UTC the day before.
const ist = (hour: number) =>
  new Date(Date.UTC(2026, 11, 7, hour, 0) - 5.5 * 3_600_000);

describe('personal quiet hours', () => {
  it('is off unless both ends are set and differ', () => {
    expect(
      inPersonalQuietHours({ quietFromHour: null, quietUntilHour: 7 }, ist(3)),
    ).toBe(false);
    expect(
      inPersonalQuietHours({ quietFromHour: 9, quietUntilHour: 9 }, ist(9)),
    ).toBe(false);
  });

  it('handles a same-day window', () => {
    const p = { quietFromHour: 9, quietUntilHour: 16 };
    expect(inPersonalQuietHours(p, ist(9))).toBe(true);
    expect(inPersonalQuietHours(p, ist(15))).toBe(true);
    expect(inPersonalQuietHours(p, ist(16))).toBe(false);
    expect(inPersonalQuietHours(p, ist(8))).toBe(false);
  });

  it('handles a window past midnight', () => {
    const p = { quietFromHour: 21, quietUntilHour: 6 };
    expect(inPersonalQuietHours(p, ist(23))).toBe(true);
    expect(inPersonalQuietHours(p, ist(2))).toBe(true);
    expect(inPersonalQuietHours(p, ist(6))).toBe(false);
    expect(inPersonalQuietHours(p, ist(12))).toBe(false);
  });
});

describe('pushAllowed', () => {
  const base = {
    mutedPushKinds: [],
    quietFromHour: null,
    quietUntilHour: null,
  };

  it('allows when the learner has no preference row', () => {
    expect(pushAllowed(undefined, NotificationKind.RESULT, ist(12))).toBe(true);
  });

  it('blocks a muted kind but not SYSTEM', () => {
    const p = {
      ...base,
      mutedPushKinds: [NotificationKind.RESULT, NotificationKind.SYSTEM],
    };
    expect(pushAllowed(p, NotificationKind.RESULT, ist(12))).toBe(false);
    expect(pushAllowed(p, NotificationKind.SYSTEM, ist(12))).toBe(true);
    expect(pushAllowed(p, NotificationKind.GENERAL, ist(12))).toBe(true);
  });

  it('blocks everything in quiet hours', () => {
    const p = { ...base, quietFromHour: 13, quietUntilHour: 15 };
    expect(pushAllowed(p, NotificationKind.GENERAL, ist(14))).toBe(false);
  });
});
