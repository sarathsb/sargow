import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { allowsInstantFeedback, mergeLocked } from './answer-check';
import { QuizzesService } from './quizzes.service';

type Row = {
  questionId: string;
  selectedKeys: string[];
  markedForReview: boolean;
  isCorrect: boolean | null;
};

const question = {
  explanation: { en: 'Because B.' },
  options: [
    { key: 'A', isCorrect: false },
    { key: 'B', isCorrect: true },
  ],
};

function setup(
  over: {
    attempt?: Record<string, unknown> | null;
    rows?: Row[];
  } = {},
) {
  const rows: Row[] = over.rows ?? [];
  const attempt =
    over.attempt === undefined
      ? {
          id: 'a1',
          startedAt: new Date(),
          durationSec: null,
          scheduledAssessmentId: null,
          quiz: { organizationId: null },
        }
      : over.attempt;
  const find = (questionId: string) =>
    rows.find((r) => r.questionId === questionId);
  const attemptAnswer = {
    createMany: jest.fn(({ data }: { data: Row[] }) => {
      for (const d of data) {
        if (!find(d.questionId)) {
          rows.push({
            ...d,
            markedForReview: false,
            isCorrect: null,
          });
        }
      }
      return Promise.resolve();
    }),
    updateMany: jest.fn(({ where, data }) => {
      const row = find(where.questionId);
      if (!row || row.isCorrect !== null) {
        return Promise.resolve({ count: 0 });
      }
      Object.assign(row, data);
      return Promise.resolve({ count: 1 });
    }),
    findUnique: jest.fn(({ where }) =>
      Promise.resolve(find(where.attemptId_questionId.questionId) ?? null),
    ),
  };
  const attemptModel = { findFirst: jest.fn().mockResolvedValue(attempt) };
  const quizQuestion = {
    findFirst: jest.fn(({ where }) =>
      Promise.resolve(where.questionId === 'q1' ? { question } : null),
    ),
  };
  const prisma = { attempt: attemptModel, quizQuestion, attemptAnswer };
  const service = new QuizzesService(prisma as never, {} as never, {} as never);
  const check = (keys: string[], questionId = 'q1') =>
    service.checkAnswer('me', 'quiz1', 'a1', questionId, keys);
  return { check, rows, attemptModel };
}

describe('checking an answer', () => {
  it('locks the first answer; a second call returns the same verdict', async () => {
    const { check, rows } = setup();

    const first = await check(['A']);
    const second = await check(['B']);

    expect(first).toEqual({
      questionId: 'q1',
      correct: false,
      selectedKeys: ['A'],
      correctKeys: ['B'],
      explanation: { en: 'Because B.' },
    });
    expect(second).toEqual(first);
    expect(rows[0].selectedKeys).toEqual(['A']);
  });

  it('gives no key for a question left out of the attempt', async () => {
    const { check, rows } = setup({
      attempt: {
        id: 'a1',
        startedAt: new Date(),
        durationSec: null,
        scheduledAssessmentId: null,
        metadata: { questionIds: ['other'] },
        quiz: { organizationId: null },
      },
    });
    await expect(check(['A'])).rejects.toThrow('Question not in this quiz');
    expect(rows).toHaveLength(0);
  });

  it('only looks at the caller’s own running attempt', async () => {
    const { check, attemptModel } = setup({ attempt: null });

    await expect(check(['B'])).rejects.toBeInstanceOf(NotFoundException);
    expect(attemptModel.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'a1',
      userId: 'me',
      quizId: 'quiz1',
      status: 'IN_PROGRESS',
    });
  });

  it.each([
    [
      'scheduled',
      { scheduledAssessmentId: 's1', quiz: { organizationId: null } },
    ],
    [
      'institute',
      { scheduledAssessmentId: null, quiz: { organizationId: 'o1' } },
    ],
  ])('refuses a %s paper', async (_name, extra) => {
    const { check, rows } = setup({
      attempt: { id: 'a1', startedAt: new Date(), durationSec: null, ...extra },
    });

    await expect(check(['B'])).rejects.toBeInstanceOf(ForbiddenException);
    expect(rows).toHaveLength(0);
  });

  it('refuses once time is up', async () => {
    const { check } = setup({
      attempt: {
        id: 'a1',
        startedAt: new Date(Date.now() - 120_000),
        durationSec: 60,
        scheduledAssessmentId: null,
        quiz: { organizationId: null },
      },
    });

    await expect(check(['B'])).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses keys that are not options, and unknown questions', async () => {
    const { check, rows } = setup();

    await expect(check(['Z'])).rejects.toBeInstanceOf(BadRequestException);
    await expect(check(['B'], 'other')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(rows).toHaveLength(0);
  });
});

describe('locked answers', () => {
  const locked: Row = {
    questionId: 'q',
    selectedKeys: ['A'],
    markedForReview: false,
    isCorrect: false,
  };

  it('submit scores the locked keys, not the ones sent', () => {
    const merged = mergeLocked(
      [{ questionId: 'q', selectedKeys: ['B'], markedForReview: true }],
      [locked],
    );

    expect(merged).toEqual([
      { questionId: 'q', selectedKeys: ['A'], markedForReview: true },
    ]);
  });

  it('keeps a locked answer the phone did not send, and leaves others alone', () => {
    const merged = mergeLocked(
      [{ questionId: 'open', selectedKeys: ['B'] }],
      [locked, { ...locked, questionId: 'open', isCorrect: null }],
    );

    expect(merged).toEqual([
      { questionId: 'open', selectedKeys: ['B'] },
      { questionId: 'q', selectedKeys: ['A'], markedForReview: false },
    ]);
  });

  it('allows feedback only on ordinary platform quizzes', () => {
    const open = { scheduledAssessmentId: null };
    expect(allowsInstantFeedback({ organizationId: null }, open)).toBe(true);
    expect(allowsInstantFeedback({ organizationId: 'o' }, open)).toBe(false);
    expect(
      allowsInstantFeedback(
        { organizationId: null },
        { scheduledAssessmentId: 's' },
      ),
    ).toBe(false);
  });
});

describe('locked answers in the service', () => {
  it('saveProgress keeps a locked answer’s keys but updates the flag', async () => {
    const tx = {
      attemptAnswer: {
        findMany: jest.fn().mockResolvedValue([{ questionId: 'q1' }]),
        updateMany: jest.fn(),
        upsert: jest.fn(),
      },
    };
    const prisma = {
      attempt: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          startedAt: new Date(),
          durationSec: null,
          scheduledAssessment: null,
        }),
      },
      quizQuestion: {
        findMany: jest.fn().mockResolvedValue([{ questionId: 'q1' }]),
      },
      $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    };
    const service = new QuizzesService(
      prisma as never,
      {} as never,
      {} as never,
    );

    await service.saveProgress('me', 'quiz1', 'a1', [
      { questionId: 'q1', selectedKeys: ['B'], markedForReview: true },
    ]);

    expect(tx.attemptAnswer.upsert).not.toHaveBeenCalled();
    expect(tx.attemptAnswer.updateMany).toHaveBeenCalledWith({
      where: { attemptId: 'a1', questionId: 'q1' },
      data: { markedForReview: true },
    });
  });

  it('resume sends no answer key for an unchecked answer', async () => {
    const prisma = {
      quizQuestion: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ questionId: 'done', question }]),
      },
    };
    const service = new QuizzesService(
      prisma as never,
      {} as never,
      {} as never,
    );

    const saved = await (
      service as unknown as {
        withVerdicts: (q: string, s: unknown[]) => Promise<object[]>;
      }
    ).withVerdicts('quiz1', [
      {
        questionId: 'done',
        selectedKeys: ['A'],
        markedForReview: false,
        isCorrect: false,
      },
      {
        questionId: 'open',
        selectedKeys: ['A'],
        markedForReview: false,
        isCorrect: null,
      },
    ]);

    expect(saved[0]).toMatchObject({ correct: false, correctKeys: ['B'] });
    expect(saved[1]).toEqual({
      questionId: 'open',
      selectedKeys: ['A'],
      markedForReview: false,
    });
  });
});
