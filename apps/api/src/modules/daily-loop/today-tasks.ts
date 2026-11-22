import { studyDay } from '../progress/learner-tracking';

export type TodayTask = {
  id: string;
  kind: 'TEST' | 'HOMEWORK' | 'PLANNER' | 'SUGGESTED';
  title: string;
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

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The IST day of `now`: its date string and the UTC instants it spans. */
export function istDay(now: Date) {
  const day = studyDay(now);
  const start = new Date(day.getTime() - IST_OFFSET_MS);
  return {
    date: day.toISOString().slice(0, 10),
    day,
    start,
    end: new Date(start.getTime() + DAY_MS),
  };
}

/** The 7 IST day keys (YYYY-MM-DD) ending today, oldest first. */
export function lastSevenDays(now: Date): string[] {
  const today = studyDay(now).getTime();
  return Array.from({ length: 7 }, (_, i) =>
    new Date(today - (6 - i) * DAY_MS).toISOString().slice(0, 10),
  );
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
