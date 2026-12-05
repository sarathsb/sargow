import { ConflictException } from '@nestjs/common';
import { MockTestsService } from '../mock-tests/mock-tests.service';
import { ScheduledAssessmentsService } from '../institute-exams/scheduled-assessments.service';
import { QuizzesService } from './quizzes.service';
import { isServable, servedSet } from './served-questions';

const row = (id: string, status = 'PUBLISHED') => ({
  questionId: id,
  marks: 2,
  sectionId: null,
  question: {
    id,
    stem: { en: id },
    type: 'MCQ',
    status,
    deletedAt: null,
    topicId: null,
    explanation: null,
    options: [
      { id: `${id}-A`, key: 'A', text: {}, sortOrder: 1, isCorrect: true },
    ],
  },
});
const ids = (list: { id?: string; questionId?: string }[]) =>
  list.map((x) => x.questionId ?? x.id);

/** A quiz or mock service over one paper, with one optional existing attempt. */
function setup(
  kind: 'quiz' | 'mock',
  rows: ReturnType<typeof row>[],
  existing: object | null = null,
) {
  const paper = {
    id: 'p',
    totalMarks: 4,
    durationSec: 600,
    isPremium: false,
    maxAttempts: null,
    isDaily: false,
    negativeMark: null,
    examId: null,
  };
  const tx = {
    // The advisory lock taken when an attempt is created.
    $executeRaw: jest.fn(),
    attempt: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
    attemptAnswer: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
      upsert: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  let claimed = false;
  const prisma = {
    attempt: {
      findFirst: jest.fn().mockResolvedValue(existing),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((a: { data: object }) => ({
        id: 'new',
        startedAt: new Date(),
        ...a.data,
      })),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ ...(existing ?? {}), id: 'att', answers: [] }),
    },
    attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
    quiz: {
      findFirst: jest.fn().mockResolvedValue(paper),
      findUnique: jest.fn().mockResolvedValue(paper),
    },
    mockTest: {
      findFirst: jest.fn().mockResolvedValue(paper),
      findUnique: jest.fn().mockResolvedValue(paper),
    },
    quizQuestion: { findMany: jest.fn().mockResolvedValue(rows) },
    mockTestQuestion: { findMany: jest.fn().mockResolvedValue(rows) },
    $transaction: jest.fn(async (run: (t: unknown) => unknown) => {
      claimed = true;
      // Only the claim and the answers matter here; skip XP and tracking.
      tx.attempt.updateMany.mockResolvedValueOnce({ count: 1 });
      try {
        return await run(tx);
      } catch {
        return false;
      }
    }),
  };
  tx.attempt.create = prisma.attempt.create;
  const boards = { recomputeForUser: jest.fn().mockResolvedValue(undefined) };
  const service =
    kind === 'quiz'
      ? new QuizzesService(prisma as never, {} as never, boards as never)
      : new MockTestsService(prisma as never, {} as never, boards as never);
  return { service, prisma, tx, claimed: () => claimed };
}

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {},
}));

describe('servedSet and isServable', () => {
  it('keeps listed rows, or all rows when nothing was recorded', () => {
    expect(
      servedSet([{ questionId: 'a' }, { questionId: 'b' }], {
        questionIds: ['b'],
      }),
    ).toEqual([{ questionId: 'b' }]);
    expect(servedSet([{ questionId: 'a' }], null)).toEqual([
      { questionId: 'a' },
    ]);
  });
  it('serves published, undeleted questions only', () => {
    expect(isServable({ status: 'PUBLISHED', deletedAt: null })).toBe(true);
    expect(isServable({ status: 'APPROVED', deletedAt: null })).toBe(false);
    expect(isServable({ status: 'PUBLISHED', deletedAt: new Date() })).toBe(
      false,
    );
  });
});

describe.each(['quiz', 'mock'] as const)(
  '%s attempts and unpublished questions',
  (kind) => {
    const open = (metadata: object | null) => ({
      id: 'att',
      userId: 'u',
      quizId: 'p',
      mockTestId: 'p',
      status: 'IN_PROGRESS',
      startedAt: new Date(),
      durationSec: 600,
      metadata,
    });
    const mixed = () => [row('a'), row('b', 'APPROVED')];

    it('leaves an unpublished question out of a new attempt', async () => {
      const { service, prisma } = setup(kind, mixed());
      const result = (await service.start('u', 'p')) as {
        questions: { id: string }[];
      };
      expect(ids(result.questions)).toEqual(['a']);
      const data = prisma.attempt.create.mock.calls[0][0].data as Record<
        string,
        unknown
      >;
      expect(data.metadata).toEqual({ questionIds: ['a'] });
      expect(data.maxScore).toBe(2);
    });

    it('refuses to start when no question is published', async () => {
      const { service, prisma } = setup(kind, [row('b', 'APPROVED')]);
      await expect(service.start('u', 'p')).rejects.toThrow(
        new ConflictException('This test is not available right now'),
      );
      expect(prisma.attempt.create).not.toHaveBeenCalled();
    });

    it('resumes with the set the attempt started with', async () => {
      const { service } = setup(
        kind,
        mixed(),
        open({ questionIds: ['a', 'b'] }),
      );
      const result = (await service.start('u', 'p')) as {
        questions: { id: string }[];
      };
      expect(ids(result.questions)).toEqual(['a', 'b']);
    });

    it.each([
      ['only the served questions', { questionIds: ['a'] }, ['a']],
      ['all questions when none were recorded', null, ['a', 'b']],
    ])('scores and reviews %s', async (_name, metadata, expected) => {
      const { service, tx } = setup(kind, mixed(), open(metadata));
      const result = (await service.submitAttempt('u', 'att', [])) as {
        review: { questionId: string }[];
      };
      expect(ids(tx.attemptAnswer.createMany.mock.calls[0][0].data)).toEqual(
        expected,
      );
      expect(ids(result.review)).toEqual(expected);
      if (metadata) {
        expect(
          tx.attempt.updateMany.mock.calls[0][0].data.metadata.questionIds,
        ).toEqual(['a']);
      }
    });

    it('ignores a saved answer for a question outside the set', async () => {
      const { service, tx, prisma } = setup(
        kind,
        mixed(),
        open({ questionIds: ['a'] }),
      );
      prisma.$transaction.mockImplementationOnce(async (run) => run(tx));
      await service.saveProgress('u', 'p', 'att', [
        { questionId: 'a', selectedKeys: ['A'] },
        { questionId: 'b', selectedKeys: ['A'] },
      ]);
      expect(tx.attemptAnswer.upsert).toHaveBeenCalledTimes(1);
    });
  },
);

describe('scheduled assessment start', () => {
  function scheduled(rows: ReturnType<typeof row>[]) {
    const prisma = {
      attempt: {
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn((a: { data: object }) => ({
          id: 'new',
          startedAt: new Date(),
          ...a.data,
        })),
      },
      quizQuestion: { findMany: jest.fn().mockResolvedValue(rows) },
      $transaction: (run: (tx: unknown) => unknown): unknown =>
        run({ $executeRaw: jest.fn(), attempt: prisma.attempt }),
    };
    const service = Object.create(
      ScheduledAssessmentsService.prototype,
    ) as ScheduledAssessmentsService;
    Object.assign(service, {
      prisma,
      requirePlayable: jest.fn().mockResolvedValue({
        quizId: 'p',
        status: 'LIVE',
        maxAttempts: 1,
        durationSec: 600,
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 3_600_000),
        quiz: { totalMarks: 4 },
      }),
      effectiveStatus: () => 'LIVE',
    });
    return { service, prisma };
  }

  it('leaves unpublished questions out and records the set', async () => {
    const { service, prisma } = scheduled([row('a'), row('b', 'APPROVED')]);
    const result = (await service.start('org', 'sa', {
      userId: 'u',
    } as never)) as { questions: { id: string }[] };
    expect(ids(result.questions)).toEqual(['a']);
    expect(prisma.attempt.create.mock.calls[0][0].data).toMatchObject({
      maxScore: 2,
      metadata: {
        organizationId: 'org',
        scheduledAssessmentId: 'sa',
        questionIds: ['a'],
      },
    });
  });

  it('refuses to start when no question is published', async () => {
    const { service, prisma } = scheduled([row('b', 'APPROVED')]);
    await expect(
      service.start('org', 'sa', { userId: 'u' } as never),
    ).rejects.toThrow(ConflictException);
    expect(prisma.attempt.create).not.toHaveBeenCalled();
  });
});

describe('scheduled assessment start, twice at once', () => {
  it('resumes the attempt a parallel request created', async () => {
    const other = {
      id: 'first',
      startedAt: new Date(),
      durationSec: 600,
      metadata: { questionIds: ['a'] },
    };
    const create = jest.fn();
    const prisma = {
      attempt: {
        // Nothing yet when first checked; there once the lock is held.
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create,
      },
      quizQuestion: { findMany: jest.fn().mockResolvedValue([row('a')]) },
      $transaction: (run: (tx: unknown) => unknown) =>
        run({
          $executeRaw: jest.fn(),
          attempt: { findFirst: jest.fn().mockResolvedValue(other), create },
        }),
    };
    const service = Object.create(
      ScheduledAssessmentsService.prototype,
    ) as ScheduledAssessmentsService;
    Object.assign(service, {
      prisma,
      requirePlayable: jest.fn().mockResolvedValue({
        quizId: 'p',
        status: 'LIVE',
        maxAttempts: 1,
        durationSec: 600,
        startsAt: new Date(Date.now() - 1000),
        endsAt: new Date(Date.now() + 3_600_000),
        quiz: { totalMarks: 4 },
      }),
      effectiveStatus: () => 'LIVE',
    });
    const result = (await service.start('org', 'sa', {
      userId: 'u',
    } as never)) as { attempt: { id: string }; resumed: boolean };
    expect(result.attempt.id).toBe('first');
    expect(result.resumed).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });
});
