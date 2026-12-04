import { describe, expect, it } from 'vitest';
import { attendanceRows } from './roster';

const student = (id: string, batchId: string) => ({
  id,
  status: 'ACTIVE',
  user: { id, displayName: id },
  enrollments: [{ batch: { id: batchId, name: batchId, code: batchId } }],
});
const session = {
  batch: { id: 'b1', name: 'B1', code: 'B1' },
  records: [{ id: 'r', studentProfileId: 'a', mark: 'LATE', studentProfile: { user: {} } }],
};

describe('attendanceRows', () => {
  const students = [student('a', 'b1'), student('b', 'b1'), student('other', 'b2')];

  it('lists only students of the session batch', () => {
    expect(attendanceRows(students, session, {}).map((r) => r.studentProfileId)).toEqual(['a', 'b']);
  });

  it('keeps saved marks, defaults new ones to present, and lets edits win', () => {
    expect(attendanceRows(students, session, {}).map((r) => r.mark)).toEqual(['LATE', 'PRESENT']);
    expect(attendanceRows(students, session, { a: 'ABSENT' })[0].mark).toBe('ABSENT');
  });
});
