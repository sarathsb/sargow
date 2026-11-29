import { NotFoundException } from '@nestjs/common';
import { SearchService } from '../search/search.service';
import { QuizzesService } from './quizzes.service';

const MEMBER = 'member';
const OUTSIDER = 'outsider';

const institute = {
  id: 'quiz-i',
  organizationId: 'org-a',
  isPremium: false,
  isDaily: false,
  maxAttempts: null,
  totalMarks: 1,
  durationSec: 600,
};

/** MEMBER sits in the batch; `attempt` is what the exam route started for them. */
function setup(attempt: Record<string, unknown> | null = null) {
  const prisma = {
    quiz: { findFirst: jest.fn().mockResolvedValue(institute) },
    quizQuestion: { findMany: jest.fn().mockResolvedValue([]) },
    attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
    attempt: {
      findFirst: jest.fn(async ({ where }) => {
        const wantsScheduled = where.scheduledAssessmentId?.not === null;
        return where.userId === MEMBER && wantsScheduled ? attempt : null;
      }),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
    },
    scheduledAssessment: {
      findFirst: jest.fn(async ({ where }) =>
        where.batch.enrollments.some.student.userId === MEMBER
          ? { id: 'sa-1' }
          : null,
      ),
    },
  };
  const service = new QuizzesService(prisma as never, {} as never, {} as never);
  return { prisma, service };
}

const running = (endsInMs: number) => ({
  id: 'att-1',
  userId: MEMBER,
  quizId: institute.id,
  scheduledAssessmentId: 'sa-1',
  startedAt: new Date(),
  durationSec: 600,
  scheduledAssessment: { endsAt: new Date(Date.now() + endsInMs) },
});

describe('institute quizzes on the platform quiz routes', () => {
  it('an outsider cannot start one: 404, nothing created', async () => {
    const { prisma, service } = setup(running(60_000));
    await expect(service.start(OUTSIDER, institute.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.attempt.create).not.toHaveBeenCalled();
    expect(prisma.quizQuestion.findMany).not.toHaveBeenCalled();
  });

  it('a member cannot start one outside the exam route', async () => {
    const { prisma, service } = setup(null);
    await expect(service.start(MEMBER, institute.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.attempt.create).not.toHaveBeenCalled();
  });

  it('resumes the exam attempt, closing with the exam window', async () => {
    const attempt = running(60_000);
    const { service } = setup(attempt);
    const res = (await service.start(MEMBER, institute.id)) as {
      attempt: { id: string };
      endsAt: unknown;
      instantFeedback: boolean;
      resumed: boolean;
    };
    expect(res.attempt.id).toBe('att-1');
    expect(res.resumed).toBe(true);
    expect(res.instantFeedback).toBe(false);
    expect(new Date(res.endsAt as string).getTime()).toBe(
      attempt.scheduledAssessment.endsAt.getTime(),
    );
  });

  it('submits an exam attempt whose window has closed', async () => {
    const { service } = setup(running(-1000));
    const submit = jest
      .spyOn(service, 'submitAttempt')
      .mockResolvedValue({} as never);
    await service.start(MEMBER, institute.id);
    expect(submit).toHaveBeenCalledWith(MEMBER, 'att-1', [], {
      forceAuto: true,
    });
  });

  it('shows its details only to learners it was set for', async () => {
    const { service } = setup();
    await expect(service.getById(institute.id)).resolves.toBeNull();
    await expect(service.getById(institute.id, OUTSIDER)).resolves.toBeNull();
    await expect(service.getById(institute.id, MEMBER)).resolves.toMatchObject({
      id: institute.id,
    });
  });

  it('leaves platform quizzes open to everyone', async () => {
    const { prisma, service } = setup();
    prisma.quiz.findFirst.mockResolvedValue({
      ...institute,
      organizationId: null,
    });
    await expect(service.getById(institute.id)).resolves.toMatchObject({
      id: institute.id,
    });
    expect(prisma.scheduledAssessment.findFirst).not.toHaveBeenCalled();
  });
});

describe('institute quizzes in platform listings', () => {
  it('search never returns them', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const search = new SearchService({ quiz: { findMany } } as never);
    await search.search({ q: 'test', types: 'quiz' } as never);
    expect(findMany.mock.calls[0][0].where.organizationId).toBeNull();
  });
});
