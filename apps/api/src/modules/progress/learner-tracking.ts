import { Prisma } from '@prisma/client';
import { upsertDailyLog } from '../daily-loop/study-log';

/** Study days roll over at midnight IST: every launch market is in India. */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Questions needed before a topic's accuracy counts in full towards mastery. */
const MASTERY_FULL_CONFIDENCE_QUESTIONS = 20;

type StreakState = {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: Date | null;
  /** Missing means none (rows written before shields existed). */
  shields?: number;
};

/** A shield is earned every this many days of a streak. */
export const SHIELD_EVERY_DAYS = 7;
/** Most shields a learner can hold. */
export const MAX_STREAK_SHIELDS = 3;

export type TrackedAnswer = {
  topicId: string | null;
  /** null means the question was skipped. */
  isCorrect: boolean | null;
};

/** The IST calendar day of an instant, as midnight UTC (how `@db.Date` stores it). */
export function studyDay(at: Date): Date {
  const shifted = new Date(at.getTime() + IST_OFFSET_MS);
  return new Date(shifted.toISOString().slice(0, 10) + 'T00:00:00.000Z');
}

/** UTC instants of the IST day containing `at`: its midnight start and the next midnight. */
export function studyDayBounds(at: Date): { start: Date; end: Date } {
  const start = new Date(studyDay(at).getTime() - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** The last `n` study days ending with the day of `at`, oldest first. */
export function lastStudyDays(n: number, at: Date): Date[] {
  const today = studyDay(at).getTime();
  return Array.from(
    { length: n },
    (_, i) => new Date(today - (n - 1 - i) * DAY_MS),
  );
}

/**
 * The streak after studying on `day`, with shields: a missed day is covered
 * by a shield when the learner has enough (one per missed day); otherwise the
 * streak restarts at 1 and the shields are kept. A shield is earned each time
 * the streak reaches a multiple of 7. Shields are earned by studying, never
 * bought.
 */
export function nextStreakWithShields(
  previous: StreakState | null,
  day: Date,
): {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: Date;
  shields: number;
} {
  const shields = previous?.shields ?? 0;
  const last = previous?.lastActivityDate ?? null;
  const current = previous?.currentStreak ?? 0;
  const longest = previous?.longestStreak ?? 0;
  if (last && last.getTime() >= day.getTime()) {
    return {
      currentStreak: current,
      longestStreak: longest,
      lastActivityDate: last,
      shields,
    };
  }
  const missed = last
    ? Math.round((day.getTime() - last.getTime()) / DAY_MS) - 1
    : 0;
  const continues = last !== null && missed <= shields;
  const currentStreak = continues ? current + 1 : 1;
  let remaining = continues ? shields - missed : shields;
  if (continues && currentStreak % SHIELD_EVERY_DAYS === 0) {
    remaining = Math.min(MAX_STREAK_SHIELDS, remaining + 1);
  }
  return {
    currentStreak,
    longestStreak: Math.max(longest, currentStreak),
    lastActivityDate: day,
    shields: remaining,
  };
}

export function nextStreak(
  previous: StreakState | null,
  day: Date,
): { currentStreak: number; longestStreak: number; lastActivityDate: Date } {
  const current = previous?.currentStreak ?? 0;
  const longest = previous?.longestStreak ?? 0;
  const last = previous?.lastActivityDate ?? null;
  if (last && last.getTime() >= day.getTime()) {
    return {
      currentStreak: current,
      longestStreak: longest,
      lastActivityDate: last,
    };
  }
  const continues = last !== null && day.getTime() - last.getTime() === DAY_MS;
  const currentStreak = continues ? current + 1 : 1;
  return {
    currentStreak,
    longestStreak: Math.max(longest, currentStreak),
    lastActivityDate: day,
  };
}

/** The streak to show: a stored streak is broken once a full day has been missed. */
export function displayStreak(
  streak:
    | Pick<StreakState, 'currentStreak' | 'lastActivityDate' | 'shields'>
    | null
    | undefined,
  now: Date = new Date(),
): number {
  if (!streak?.lastActivityDate) return 0;
  const gap = Math.round(
    (studyDay(now).getTime() - streak.lastActivityDate.getTime()) / DAY_MS,
  );
  // One day behind is fine; further back only if shields cover the missed days.
  const missedDays = gap - 1;
  return missedDays > (streak.shields ?? 0) ? 0 : streak.currentStreak;
}

export function topicScores(correctCount: number, questionsAttempted: number) {
  if (questionsAttempted <= 0) return { accuracy: 0, masteryScore: 0 };
  const accuracy = (correctCount / questionsAttempted) * 100;
  const confidence = Math.min(
    1,
    questionsAttempted / MASTERY_FULL_CONFIDENCE_QUESTIONS,
  );
  return {
    accuracy: Math.round(accuracy * 100) / 100,
    masteryScore: Math.round(accuracy * confidence * 100) / 100,
  };
}

/** Time spent on an attempt, capped so a late auto-submit can't inflate it. */
export function attemptSeconds(attempt: {
  startedAt: Date;
  submittedAt: Date | null;
  durationSec: number | null;
}): number {
  if (!attempt.submittedAt) return 0;
  const elapsed = Math.max(
    0,
    Math.floor(
      (attempt.submittedAt.getTime() - attempt.startedAt.getTime()) / 1000,
    ),
  );
  return attempt.durationSec === null
    ? elapsed
    : Math.min(elapsed, attempt.durationSec);
}

/** The single streak writer: locks the row, then moves the streak for the IST day of `at`. */
async function advanceStreak(
  tx: Prisma.TransactionClient,
  userId: string,
  at: Date,
) {
  await tx.$queryRaw`SELECT user_id FROM user_streaks WHERE user_id = ${userId}::uuid FOR UPDATE`;
  const streak = await tx.userStreak.findUnique({ where: { userId } });
  const next = nextStreakWithShields(streak, studyDay(at));
  await tx.userStreak.upsert({
    where: { userId },
    create: { userId, ...next },
    update: next,
  });
}

/**
 * Records a non-quiz study event (a submitted homework): advances the streak
 * and adds a done task to the day's log. Call it inside the transaction that
 * writes the event, and only on the first transition to submitted.
 */
export async function recordStudyEvent(
  tx: Prisma.TransactionClient,
  input: { userId: string; submittedAt: Date; kind: 'HOMEWORK' },
) {
  await advanceStreak(tx, input.userId, input.submittedAt);
  await upsertDailyLog(tx, {
    userId: input.userId,
    at: input.submittedAt,
    tasksDone: 1,
  });
}

/**
 * Updates streak and per-topic progress for a just-submitted attempt. Call it
 * inside the transaction that claims the attempt, so a retried submit can't
 * count twice.
 */
export async function recordAttemptTracking(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    submittedAt: Date;
    timeTakenSec: number;
    answers: TrackedAnswer[];
    /** Set for a centre test: finishing it also completes that task for the day. */
    scheduledAssessmentId?: string;
  },
) {
  const answered = input.answers.filter((a) => a.isCorrect !== null);
  // An attempt that timed out untouched is not study activity.
  if (answered.length === 0) return;

  const { userId } = input;
  await advanceStreak(tx, userId, input.submittedAt);

  const byTopic = new Map<string, { correct: number; wrong: number }>();
  for (const answer of answered) {
    if (!answer.topicId) continue;
    const entry = byTopic.get(answer.topicId) ?? { correct: 0, wrong: 0 };
    if (answer.isCorrect) entry.correct += 1;
    else entry.wrong += 1;
    byTopic.set(answer.topicId, entry);
  }

  const weakTopicIds = [...byTopic.entries()]
    .filter(([, { correct, wrong }]) => correct / (correct + wrong) < 0.5)
    .map(([topicId]) => topicId);
  await upsertDailyLog(tx, {
    userId,
    at: input.submittedAt,
    activeSeconds: input.timeTakenSec,
    quizzesDone: 1,
    questionsAnswered: answered.length,
    correctCount: answered.filter((a) => a.isCorrect).length,
    tasksDone: input.scheduledAssessmentId ? 1 : 0,
    topicIds: [...byTopic.keys()].sort(),
    weakTopicIds: weakTopicIds.sort(),
  });

  // Sorted so two concurrent submits lock rows in the same order.
  for (const topicId of [...byTopic.keys()].sort()) {
    const { correct, wrong } = byTopic.get(topicId)!;
    const attempted = correct + wrong;
    const timeSpentSec = Math.round(
      (input.timeTakenSec * attempted) / answered.length,
    );
    const row = await tx.userTopicProgress.upsert({
      where: { userId_topicId: { userId, topicId } },
      create: {
        userId,
        topicId,
        questionsAttempted: attempted,
        correctCount: correct,
        wrongCount: wrong,
        timeSpentSec,
        lastPracticedAt: input.submittedAt,
      },
      update: {
        questionsAttempted: { increment: attempted },
        correctCount: { increment: correct },
        wrongCount: { increment: wrong },
        timeSpentSec: { increment: timeSpentSec },
        lastPracticedAt: input.submittedAt,
      },
    });
    await tx.userTopicProgress.update({
      where: { id: row.id },
      data: topicScores(row.correctCount, row.questionsAttempted),
    });
  }
}
