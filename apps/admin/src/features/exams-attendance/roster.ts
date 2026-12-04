import type { Student } from '../organizations/people-academic-api';
import type { AttendanceSession } from './api';

export const MARKS = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;

/**
 * Who to mark for a session and with what: only its batch's students (the API
 * refuses others), showing the saved mark unless the user has changed it. The
 * same rows are shown and saved, so the screen can't disagree with the request.
 */
export function attendanceRows(
  students: Student[],
  session: Pick<AttendanceSession, 'batch' | 'records'>,
  edits: Record<string, string>,
) {
  const saved = new Map(session.records?.map((r) => [r.studentProfileId, r.mark]));
  return students
    .filter((s) => s.enrollments?.some((e) => e.batch.id === session.batch?.id))
    .map((s) => ({
      studentProfileId: s.id,
      name: s.user.displayName ?? s.user.email ?? s.id,
      mark: edits[s.id] ?? saved.get(s.id) ?? 'PRESENT',
    }));
}
