import { describe, expect, it } from 'vitest';
import { courseCreatePayload, syllabusPatch } from './courseSyllabus';

describe('courseSyllabus payloads', () => {
  it('create omits examId when no syllabus is chosen', () => {
    expect(courseCreatePayload({ name: 'Class 10', code: 'C10', examId: '' })).toEqual({
      name: 'Class 10',
      code: 'C10',
    });
  });

  it('create sends examId when a syllabus is chosen', () => {
    expect(courseCreatePayload({ name: 'Class 10', code: 'C10', examId: 'e1' })).toEqual({
      name: 'Class 10',
      code: 'C10',
      examId: 'e1',
    });
  });

  it('edit sends null to clear the syllabus and the id to set it', () => {
    expect(syllabusPatch('')).toEqual({ examId: null });
    expect(syllabusPatch('e1')).toEqual({ examId: 'e1' });
  });
});
