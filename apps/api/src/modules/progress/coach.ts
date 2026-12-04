/** Study coach rules. Pure: no I/O. Days are IST study days. */
import { studyDay } from './learner-tracking';

const DAY_MS = 86_400_000;
export const WEAK_BELOW = 60;
export const STRONG_FROM = 75;
export const MIN_ATTEMPTS = 5;
/** Shown under the task in the planner, and how the coach finds its own. */
export const COACH_NOTE = 'Study coach';
const FORGOTTEN_DAYS = 14;
const MIN_SUBJECT_ANSWERS = 10;

export type Localized = unknown;

export type TopicStat = {
  topicId: string;
  subjectId: string;
  name: Localized;
  subjectName: Localized;
  trackSlug: string;
  attempted: number;
  correct: number;
  mistakesDue: number;
  lastPractisedAt: Date | null;
};

const percent = (correct: number, attempted: number): number | null =>
  attempted > 0 ? Math.round((correct / attempted) * 100) : null;

export const isWeak = (correct: number, attempted: number) =>
  attempted >= MIN_ATTEMPTS && (correct / attempted) * 100 < WEAK_BELOW;

const idleDays = (last: Date | null, now: Date) =>
  last
    ? Math.round((studyDay(now).getTime() - studyDay(last).getTime()) / DAY_MS)
    : 0;

const card = (s: TopicStat, now: Date) => ({
  topicId: s.topicId,
  name: s.name,
  subjectName: s.subjectName,
  trackSlug: s.trackSlug,
  accuracy: percent(s.correct, s.attempted),
  mistakesDue: s.mistakesDue,
  idleDays: idleDays(s.lastPractisedAt, now),
});

/** Weak chapters and chapters with mistakes due, most urgent first. */
export function focusTopics(stats: TopicStat[], now: Date, limit = 3) {
  return stats
    .filter((s) => isWeak(s.correct, s.attempted) || s.mistakesDue > 0)
    .map((s) => {
      const c = card(s, now);
      const gap = isWeak(s.correct, s.attempted)
        ? WEAK_BELOW - (c.accuracy ?? 0)
        : 0;
      const score =
        gap + Math.min(s.mistakesDue * 5, 50) + Math.min(c.idleDays, 30);
      return { c, score };
    })
    .sort((a, b) => b.score - a.score || a.c.topicId.localeCompare(b.c.topicId))
    .slice(0, limit)
    .map((x) => x.c);
}

/** Done well once, not practised lately. */
export function forgottenTopics(stats: TopicStat[], now: Date) {
  return stats
    .filter(
      (s) =>
        s.attempted >= MIN_ATTEMPTS &&
        (s.correct / s.attempted) * 100 >= STRONG_FROM,
    )
    .map((s) => card(s, now))
    .filter((c) => c.idleDays >= FORGOTTEN_DAYS)
    .sort((a, b) => b.idleDays - a.idleDays)
    .slice(0, 5);
}

export function subjectStrength(
  stats: TopicStat[],
  topicTotals: Map<string, number>,
) {
  const bySubject = new Map<string, TopicStat[]>();
  for (const s of stats.filter((t) => t.attempted > 0)) {
    bySubject.set(s.subjectId, [...(bySubject.get(s.subjectId) ?? []), s]);
  }
  return [...bySubject.entries()].map(([subjectId, topics]) => {
    const attempted = topics.reduce((n, t) => n + t.attempted, 0);
    const correct = topics.reduce((n, t) => n + t.correct, 0);
    const accuracy = percent(correct, attempted)!;
    const level =
      attempted < MIN_SUBJECT_ANSWERS
        ? 'UNKNOWN'
        : accuracy >= STRONG_FROM
          ? 'STRONG'
          : accuracy >= WEAK_BELOW
            ? 'AVERAGE'
            : 'WEAK';
    return {
      subjectId,
      name: topics[0].subjectName,
      accuracy,
      level,
      practised: topics.length,
      total: topicTotals.get(subjectId) ?? topics.length,
    };
  });
}

type Log = {
  date: Date;
  activeSeconds: number;
  questionsAnswered: number;
  correctCount: number;
};

/** The last 7 IST days including today, and the 7 before them. */
export function weekCompare(logs: Log[], now: Date) {
  const today = studyDay(now).getTime();
  const sum = (fromAgo: number, toAgo: number) => {
    const rows = logs.filter((l) => {
      const ago = Math.round((today - l.date.getTime()) / DAY_MS);
      return ago >= fromAgo && ago <= toAgo;
    });
    const total = (pick: (l: Log) => number) =>
      rows.reduce((n, l) => n + pick(l), 0);
    const questions = total((l) => l.questionsAnswered);
    return {
      minutes: Math.round(total((l) => l.activeSeconds) / 60),
      questions,
      accuracy: percent(
        total((l) => l.correctCount),
        questions,
      ),
    };
  };
  return { current: sum(0, 6), previous: sum(7, 13) };
}

/** Shown under the task in the planner. */
export const FINAL_NOTE = 'Last 30 days';
export const FINAL_DAYS = 30;

/**
 * 30 days: a full paper every 7th day; the other days go round the chapters,
 * weak ones first, then the most asked, then the rest as listed.
 */
export function finalPlanDays(
  topicIds: string[],
  weak: string[],
  asked: string[],
): Array<{ paper: true } | { paper: false; topicId: string }> {
  const known = new Set(topicIds);
  const order = [...new Set([...weak, ...asked, ...topicIds])].filter((t) =>
    known.has(t),
  );
  if (!order.length) return [];
  let next = 0;
  return Array.from({ length: FINAL_DAYS }, (_, i) =>
    (i + 1) % 7 === 0
      ? { paper: true as const }
      : { paper: false as const, topicId: order[next++ % order.length] },
  );
}

/** One chapter a day for a week, going round the list. */
export function weekPlanDays<T>(topics: T[]): T[] {
  if (!topics.length) return [];
  return Array.from({ length: 7 }, (_, i) => topics[i % topics.length]);
}
