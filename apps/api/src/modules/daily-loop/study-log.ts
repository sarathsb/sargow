import { Prisma } from '@prisma/client';
import { studyDay } from '../progress/learner-tracking';

/** A day's active reading/practice time can't exceed 6 hours. Mirrored in the SQL below. */
export const DAILY_ACTIVE_SECONDS_CAP = 21600;

export type DailyLogInput = {
  userId: string;
  /** The instant of the activity; the IST day is derived with `studyDay`. */
  at: Date;
  activeSeconds?: number;
  quizzesDone?: number;
  questionsAnswered?: number;
  correctCount?: number;
  tasksDone?: number;
  topicIds?: string[];
  weakTopicIds?: string[];
};

/**
 * Adds to the student's DailyStudyLog for the IST day of `at`, creating the row
 * on first use. One atomic INSERT .. ON CONFLICT so concurrent submits and
 * heartbeats never race; counters add, arrays union, activeSeconds is capped
 * inside the statement. `tasksDue` is not written here: Today sets it via `setTasksDue` and the nightly close job recomputes it with the same function.
 */
export async function upsertDailyLog(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>,
  input: DailyLogInput,
): Promise<void> {
  const day = studyDay(input.at).toISOString().slice(0, 10);
  const topicIds = input.topicIds ?? [];
  const weakTopicIds = input.weakTopicIds ?? [];
  await tx.$executeRaw`
    INSERT INTO daily_study_logs (
      id, user_id, date, active_seconds, quizzes_done, questions_answered,
      correct_count, tasks_done, topic_ids, weak_topic_ids, last_activity_at
    ) VALUES (
      gen_random_uuid(), ${input.userId}::uuid, ${day}::date,
      LEAST(${input.activeSeconds ?? 0}::int, 21600),
      ${input.quizzesDone ?? 0}::int, ${input.questionsAnswered ?? 0}::int,
      ${input.correctCount ?? 0}::int, ${input.tasksDone ?? 0}::int,
      ${topicIds}::text[], ${weakTopicIds}::text[],
      (${input.at}::timestamptz AT TIME ZONE 'UTC')
    )
    ON CONFLICT (user_id, date) DO UPDATE SET
      active_seconds = LEAST(daily_study_logs.active_seconds + EXCLUDED.active_seconds, 21600),
      quizzes_done = daily_study_logs.quizzes_done + EXCLUDED.quizzes_done,
      questions_answered = daily_study_logs.questions_answered + EXCLUDED.questions_answered,
      correct_count = daily_study_logs.correct_count + EXCLUDED.correct_count,
      tasks_done = daily_study_logs.tasks_done + EXCLUDED.tasks_done,
      topic_ids = ARRAY(SELECT DISTINCT unnest(
        COALESCE(daily_study_logs.topic_ids, '{}') || EXCLUDED.topic_ids)),
      weak_topic_ids = ARRAY(SELECT DISTINCT unnest(
        COALESCE(daily_study_logs.weak_topic_ids, '{}') || EXCLUDED.weak_topic_ids)),
      last_activity_at = GREATEST(
        COALESCE(daily_study_logs.last_activity_at, EXCLUDED.last_activity_at),
        EXCLUDED.last_activity_at)
  `;
}

/**
 * Sets (not adds) the day's `tasksDue`, creating the row if needed. Idempotent,
 * so every Today load can call it with the freshly computed count.
 */
export async function setTasksDue(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>,
  userId: string,
  at: Date,
  tasksDue: number,
): Promise<void> {
  const day = studyDay(at).toISOString().slice(0, 10);
  await tx.$executeRaw`
    INSERT INTO daily_study_logs (id, user_id, date, tasks_due)
    VALUES (gen_random_uuid(), ${userId}::uuid, ${day}::date, ${tasksDue}::int)
    ON CONFLICT (user_id, date) DO UPDATE SET tasks_due = EXCLUDED.tasks_due
  `;
}
