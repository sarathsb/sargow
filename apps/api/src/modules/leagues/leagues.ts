import { LeagueOutcome, LeagueTier } from '@prisma/client';

/** Lowest to highest. A learner moves one step a week at most. */
export const TIERS: LeagueTier[] = [
  LeagueTier.BRONZE,
  LeagueTier.SILVER,
  LeagueTier.GOLD,
  LeagueTier.PLATINUM,
  LeagueTier.DIAMOND,
];

export const GROUP_SIZE = 30;
/** Fewer XP than this in a week never earns a promotion. */
export const MIN_XP_TO_PROMOTE = 30;
/** A group needs this many learners before anybody can be demoted. */
export const DEMOTION_MIN_GROUP = 15;
/** A group needs this many learners for the full 5 promotions. */
export const FULL_PROMOTION_MIN_GROUP = 10;
export const PROMOTE_COUNT = 5;
export const DEMOTE_COUNT = 5;
const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;

/** Monday (IST) of the week that holds `now`, as a UTC-midnight date. */
export function weekStartOf(now = new Date()): Date {
  const ist = new Date(now.getTime() + IST_MS);
  const day = new Date(ist.toISOString().slice(0, 10) + 'T00:00:00.000Z');
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY_MS);
}

/** The instant the week ends: next Monday 00:00 IST. */
export function weekEndsAt(weekStart: Date): Date {
  return new Date(weekStart.getTime() + 7 * DAY_MS - IST_MS);
}

export function tierUp(tier: LeagueTier): LeagueTier {
  return TIERS[Math.min(TIERS.indexOf(tier) + 1, TIERS.length - 1)];
}

export function tierDown(tier: LeagueTier): LeagueTier {
  return TIERS[Math.max(TIERS.indexOf(tier) - 1, 0)];
}

/** Highest XP first; equal XP is settled by user id, so a rerun gives the same result. */
export function rankEntries<T extends { userId: string; xp: number }>(
  entries: T[],
): T[] {
  return [...entries].sort(
    (a, b) => b.xp - a.xp || a.userId.localeCompare(b.userId),
  );
}

/** How many of a group's learners move up and down. */
export function zoneSizes(groupSize: number, tier: LeagueTier) {
  const up =
    tier === LeagueTier.DIAMOND
      ? 0
      : groupSize >= FULL_PROMOTION_MIN_GROUP
        ? PROMOTE_COUNT
        : groupSize >= 3
          ? 1
          : 0;
  const down =
    tier === LeagueTier.BRONZE || groupSize < DEMOTION_MIN_GROUP
      ? 0
      : DEMOTE_COUNT;
  return { up, down };
}

/** Who moves where when a group's week ends. */
export function settleGroup(
  entries: { userId: string; xp: number }[],
  tier: LeagueTier,
): Map<string, LeagueOutcome> {
  const ranked = rankEntries(entries);
  const { up, down } = zoneSizes(ranked.length, tier);
  const out = new Map<string, LeagueOutcome>();
  ranked.forEach((e, i) => {
    let outcome: LeagueOutcome = LeagueOutcome.STAYED;
    if (i < up && e.xp >= MIN_XP_TO_PROMOTE) outcome = LeagueOutcome.PROMOTED;
    else if (i >= ranked.length - down && i >= up) {
      outcome = LeagueOutcome.DEMOTED;
    }
    out.set(e.userId, outcome);
  });
  return out;
}

export function nextTier(tier: LeagueTier, outcome: LeagueOutcome) {
  if (outcome === LeagueOutcome.PROMOTED) return tierUp(tier);
  if (outcome === LeagueOutcome.DEMOTED) return tierDown(tier);
  return tier;
}
