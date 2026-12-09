const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;

/** Whole days since 1970 on the IST calendar. */
export function istDayNumber(now = new Date()): number {
  return Math.floor((now.getTime() + IST_MS) / DAY_MS);
}

/**
 * The fact for a day: facts sorted by id, picked by day number. Everyone sees the
 * same one all day, and it moves on at IST midnight.
 */
export function pickFactIndex(count: number, now = new Date()): number {
  return count <= 0 ? -1 : istDayNumber(now) % count;
}

export const MAX_FACT_LENGTH = 400;
export const MAX_IMPORT = 200;
