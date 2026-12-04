import { studyDay } from '../progress/learner-tracking';

export type PlantState = 'HEALTHY' | 'THIRSTY' | 'WILTING';

/** Days a topic stays fresh after practice: weaker topics need watering sooner. */
export function reviewIntervalDays(mastery: number): number {
  if (mastery < 30) return 1;
  if (mastery < 50) return 3;
  if (mastery < 70) return 7;
  if (mastery < 85) return 14;
  return 30;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * dueIn: whole IST days until the plant needs water (<= 0 means due now).
 * HEALTHY: not due. THIRSTY: due, but less than one interval overdue. WILTING: a full interval or more overdue.
 */
export function plantFor(
  mastery: number,
  lastPracticedAt: Date,
  now: Date = new Date(),
) {
  const interval = reviewIntervalDays(mastery);
  const sinceDays = Math.round(
    (studyDay(now).getTime() - studyDay(lastPracticedAt).getTime()) / DAY_MS,
  );
  const dueIn = interval - sinceDays;
  const state: PlantState =
    dueIn > 0 ? 'HEALTHY' : dueIn > -interval ? 'THIRSTY' : 'WILTING';
  return { interval, dueIn, state };
}

const ORDER: Record<PlantState, number> = {
  WILTING: 0,
  THIRSTY: 1,
  HEALTHY: 2,
};

export function sortPlants<T extends { state: PlantState; dueIn: number }>(
  plants: T[],
): T[] {
  return [...plants].sort(
    (a, b) => ORDER[a.state] - ORDER[b.state] || a.dueIn - b.dueIn,
  );
}
