/**
 * Pure rules for online classes: slot generation, cancellation refunds and the
 * join window. Teachers' hours are in India Standard Time (UTC+5:30, no DST).
 */

const IST_OFFSET_MINUTES = 330;
const MINUTE = 60_000;

export const HOLD_MINUTES = 10;
export const BOOKING_LEAD_MINUTES = 120;
export const BOOKING_WINDOW_DAYS = 14;
export const JOIN_EARLY_MINUTES = 10;
export const FREE_CANCEL_HOURS = 24;
export const LAST_CANCEL_HOURS = 2;
export const PLATFORM_COMMISSION_PERCENT = 20;

/** `YYYY-MM-DD` of the instant in IST. */
export function istDateKey(at: Date): string {
  return new Date(at.getTime() + IST_OFFSET_MINUTES * MINUTE)
    .toISOString()
    .slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for an IST date key. */
export function istWeekday(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

/** The UTC instant of `minute` minutes after midnight IST on `dateKey`. */
export function istToUtc(dateKey: string, minute: number): Date {
  return new Date(
    Date.parse(`${dateKey}T00:00:00Z`) + (minute - IST_OFFSET_MINUTES) * MINUTE,
  );
}

export function addDays(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** "16:30" → 990. Returns null for anything that isn't HH:MM within a day. */
export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-4]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes <= 1440 ? minutes : null;
}

export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type AvailabilityRule = {
  weekday: number;
  startMinute: number;
  endMinute: number;
};

export type Interval = { startsAt: Date; endsAt: Date };

/** Rejects overlapping ranges on the same weekday. */
export function findRuleOverlap(
  rules: AvailabilityRule[],
): AvailabilityRule | null {
  const sorted = [...rules].sort(
    (a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute,
  );
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (prev.weekday === cur.weekday && cur.startMinute < prev.endMinute) {
      return cur;
    }
  }
  return null;
}

/**
 * Bookable start times for one offering. A slot is free when it sits inside a
 * weekly availability range, isn't on a day off, keeps `bufferMinutes` clear of
 * every busy interval, starts at least `leadMinutes` from now, and the day
 * hasn't reached `maxPerDay` sessions.
 */
export function generateSlots(params: {
  rules: AvailabilityRule[];
  timeOff: Set<string>;
  busy: Interval[];
  durationMinutes: number;
  bufferMinutes: number;
  maxPerDay: number;
  now: Date;
  days?: number;
  leadMinutes?: number;
}): Date[] {
  const days = params.days ?? BOOKING_WINDOW_DAYS;
  const earliest =
    params.now.getTime() +
    (params.leadMinutes ?? BOOKING_LEAD_MINUTES) * MINUTE;
  const buffer = params.bufferMinutes * MINUTE;
  const step = params.durationMinutes + params.bufferMinutes;
  const busyPerDay = new Map<string, number>();
  for (const b of params.busy) {
    const key = istDateKey(b.startsAt);
    busyPerDay.set(key, (busyPerDay.get(key) ?? 0) + 1);
  }

  const slots: Date[] = [];
  const today = istDateKey(params.now);
  for (let d = 0; d <= days; d++) {
    const dateKey = addDays(today, d);
    if (params.timeOff.has(dateKey)) continue;
    let room = params.maxPerDay - (busyPerDay.get(dateKey) ?? 0);
    if (room <= 0) continue;
    const weekday = istWeekday(dateKey);
    const ranges = params.rules
      .filter((r) => r.weekday === weekday)
      .sort((a, b) => a.startMinute - b.startMinute);
    for (const range of ranges) {
      for (
        let minute = range.startMinute;
        minute + params.durationMinutes <= range.endMinute && room > 0;
        minute += step
      ) {
        const start = istToUtc(dateKey, minute);
        const end = start.getTime() + params.durationMinutes * MINUTE;
        if (start.getTime() < earliest) continue;
        const clash = params.busy.some(
          (b) =>
            start.getTime() < b.endsAt.getTime() + buffer &&
            end > b.startsAt.getTime() - buffer,
        );
        if (clash) continue;
        slots.push(start);
        room--;
      }
    }
  }
  return slots;
}

export type CancelActor = 'STUDENT' | 'TEACHER' | 'ADMIN';

/**
 * Cancellation policy (FR-TCH-08): students may cancel until 2 hours before the
 * start, with a full refund 24 hours or more ahead and half after that. When
 * the teacher or an admin cancels, the student always gets everything back.
 */
export function cancellationTerms(params: {
  actor: CancelActor;
  paidInPaise: number;
  startsAt: Date;
  now: Date;
}): { allowed: boolean; refundInPaise: number; reason?: string } {
  const hoursLeft =
    (params.startsAt.getTime() - params.now.getTime()) / 3_600_000;
  if (params.actor !== 'STUDENT') {
    return { allowed: true, refundInPaise: params.paidInPaise };
  }
  if (hoursLeft < LAST_CANCEL_HOURS) {
    return {
      allowed: false,
      refundInPaise: 0,
      reason: `Classes can be cancelled up to ${LAST_CANCEL_HOURS} hours before they start.`,
    };
  }
  const refund =
    hoursLeft >= FREE_CANCEL_HOURS
      ? params.paidInPaise
      : Math.floor(params.paidInPaise / 2);
  return { allowed: true, refundInPaise: refund };
}

/** Students and hosts can join from 10 minutes before the start until the end. */
export function joinWindow(session: Interval, now: Date) {
  const opensAt = new Date(
    session.startsAt.getTime() - JOIN_EARLY_MINUTES * MINUTE,
  );
  return {
    opensAt,
    open: now >= opensAt && now < session.endsAt,
    ended: now >= session.endsAt,
  };
}

/** What the teacher earns from a paid session after the platform's share. */
export function teacherShare(priceInPaise: number) {
  return Math.round((priceInPaise * (100 - PLATFORM_COMMISSION_PERCENT)) / 100);
}
