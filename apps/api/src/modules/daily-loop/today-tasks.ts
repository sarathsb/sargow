import {
  lastStudyDays,
  studyDay,
  studyDayBounds,
} from '../progress/learner-tracking';

/** Homework due this many IST days back still shows up as overdue. */
export const OVERDUE_WINDOW_DAYS = 7;

/** UTC start of the oldest IST day whose overdue homework still shows. */
export function overdueWindowStart(now: Date): Date {
  return studyDayBounds(lastStudyDays(OVERDUE_WINDOW_DAYS + 1, now)[0]).start;
}

export type TodayTask = {
  id: string;
  kind: 'TEST' | 'HOMEWORK' | 'PLANNER' | 'SUGGESTED';
  title: string;
  /** Malayalam title when the server has one. */
  titleMl?: string;
  dueAt: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
  route: string;
  orgId?: string;
};

export type DailyLogView = {
  date: string;
  activeMinutes: number;
  quizzesDone: number;
  questionsAnswered: number;
  correctCount: number;
  tasksDue: number;
  tasksDone: number;
  topicIds: string[];
  weakTopicIds: string[];
};

export type DailyLogRow = {
  activeSeconds: number;
  quizzesDone: number;
  questionsAnswered: number;
  correctCount: number;
  tasksDue: number;
  tasksDone: number;
  topicIds: string[] | null;
  weakTopicIds: string[] | null;
};

/** The IST day of `now`: its date string and the UTC instants it spans. */
export function istDay(now: Date) {
  const day = studyDay(now);
  return { date: day.toISOString().slice(0, 10), day, ...studyDayBounds(now) };
}

/** The 7 IST day keys (YYYY-MM-DD) ending today, oldest first. */
export function lastSevenDays(now: Date): string[] {
  return lastStudyDays(7, now).map((d) => d.toISOString().slice(0, 10));
}

export function toLogView(
  date: string,
  row: DailyLogRow | null | undefined,
): DailyLogView {
  return {
    date,
    activeMinutes: Math.floor((row?.activeSeconds ?? 0) / 60),
    quizzesDone: row?.quizzesDone ?? 0,
    questionsAnswered: row?.questionsAnswered ?? 0,
    correctCount: row?.correctCount ?? 0,
    tasksDue: row?.tasksDue ?? 0,
    tasksDone: row?.tasksDone ?? 0,
    topicIds: row?.topicIds ?? [],
    weakTopicIds: row?.weakTopicIds ?? [],
  };
}

const SUBMITTED_ATTEMPT = ['SUBMITTED', 'AUTO_SUBMITTED'];

export function testStatus(
  attemptStatuses: string[],
  endsAt: Date,
  now: Date,
): TodayTask['status'] {
  if (attemptStatuses.some((s) => SUBMITTED_ATTEMPT.includes(s))) return 'DONE';
  if (attemptStatuses.includes('IN_PROGRESS')) return 'IN_PROGRESS';
  return endsAt.getTime() < now.getTime() ? 'OVERDUE' : 'TODO';
}

export function homeworkStatus(
  submissionStatuses: string[],
  dueAt: Date,
  now: Date,
): TodayTask['status'] {
  if (submissionStatuses.some((s) => s !== 'NOT_STARTED')) return 'DONE';
  return dueAt.getTime() < now.getTime() ? 'OVERDUE' : 'TODO';
}
