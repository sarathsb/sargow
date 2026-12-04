import { QuizzesService } from './quizzes.service';

/** A repeated submit (double tap, retry after a lost response) must not score or reward twice. */
describe('QuizzesService repeated submit', () => {
  const done = {
    id: 'att',
    userId: 'u',
    quizId: 'q',
    status: 'SUBMITTED',
    answers: [],
    metadata: {},
    quiz: { id: 'q' },
  };

  it('returns the stored result and writes nothing', async () => {
    const prisma = {
      attempt: {
        findFirst: jest.fn().mockResolvedValue(done),
        findUniqueOrThrow: jest.fn().mockResolvedValue(done),
      },
      quizQuestion: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(),
    };
    const recomputeForUser = jest.fn();
    const service = new QuizzesService(
      prisma as never,
      {} as never,
      { recomputeForUser } as never,
    );

    const result = await service.submit('u', 'q', [], { attemptId: 'att' });

    expect(result.attempt.id).toBe('att');
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(recomputeForUser).not.toHaveBeenCalled();
  });

  it('gives no XP when another request claimed the attempt first', async () => {
    const tx = {
      attempt: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      userXp: { upsert: jest.fn() },
    };
    const open = { ...done, status: 'IN_PROGRESS', startedAt: new Date() };
    const recomputeForUser = jest.fn();
    const prisma = {
      attempt: {
        findFirst: jest.fn().mockResolvedValue(open),
        findUniqueOrThrow: jest.fn().mockResolvedValue(done),
      },
      attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
      quiz: { findUnique: jest.fn().mockResolvedValue(null) },
      quizQuestion: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((run: (t: unknown) => unknown) => run(tx)),
    };
    const service = new QuizzesService(
      prisma as never,
      {} as never,
      { recomputeForUser } as never,
    );

    await service.submit('u', 'q', [], { attemptId: 'att' });

    expect(tx.userXp.upsert).not.toHaveBeenCalled();
    expect(recomputeForUser).not.toHaveBeenCalled();
  });
});
