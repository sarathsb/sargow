import { AttemptStatus } from '@prisma/client';
import { QuizzesService } from './quizzes.service';

describe('QuizzesService helpers via behavior contracts', () => {
  it('exposes expected attempt terminal statuses for player UX', () => {
    expect(AttemptStatus.SUBMITTED).toBe('SUBMITTED');
    expect(AttemptStatus.AUTO_SUBMITTED).toBe('AUTO_SUBMITTED');
    expect(AttemptStatus.IN_PROGRESS).toBe('IN_PROGRESS');
  });

  it('service class is defined', () => {
    expect(QuizzesService).toBeDefined();
  });
});
