import { istDay } from './today-tasks';

export type TeacherTaskKind = 'TEST' | 'HOMEWORK';

export type StudentTaskStatus =
  | 'DONE'
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'STUCK'
  | 'OVERDUE';

/** A submitted test attempt scoring below this share of the maximum is "stuck". */
export const STUCK_BELOW_PCT = 40;

const TASK_ID = /^(TEST|HOMEWORK):([0-9a-fA-F-]{36})$/;

/** `TEST:<scheduledAssessmentId>` or `HOMEWORK:<assignmentId>`; null for anything else. */
export function parseTaskId(
  taskId: string,
): { kind: TeacherTaskKind; id: string } | null {
  const m = TASK_ID.exec(taskId);
  return m ? { kind: m[1] as TeacherTaskKind, id: m[2] } : null;
}

/** Durable per-student, per-task, per-IST-day nudge key. */
export function nudgeKey(
  taskId: string,
  studentProfileId: string,
  now: Date,
): string {
  return `nudge:${taskId}:${studentProfileId}:${istDay(now).date}`;
}

/** score / maxScore as a percentage, 1 decimal; null when there is no usable score. */
export function scorePct(
  score: unknown,
  maxScore: unknown,
): number | null {
  if (score === null || score === undefined) return null;
  if (maxScore === null || maxScore === undefined) return null;
  const s = Number(score);
  const m = Number(maxScore);
  if (!Number.isFinite(s) || !Number.isFinite(m) || m <= 0) return null;
  return Math.round((s / m) * 1000) / 10;
}

/** Maps the learner Today status (TODO/...) to the teacher vocabulary. */
export function teacherStatus(
  base: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE',
  latestSubmittedPct: number | null,
  kind: TeacherTaskKind,
): StudentTaskStatus {
  if (base === 'TODO') return 'NOT_STARTED';
  if (
    kind === 'TEST' &&
    base === 'DONE' &&
    latestSubmittedPct !== null &&
    latestSubmittedPct < STUCK_BELOW_PCT
  ) {
    return 'STUCK';
  }
  return base;
}

/** Finished = submitted (a stuck student has still submitted). */
export const isFinished = (s: StudentTaskStatus) =>
  s === 'DONE' || s === 'STUCK';
