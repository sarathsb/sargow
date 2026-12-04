import { MockTestsService } from './mock-tests.service';

/** A repeated submit (double tap, retry after a lost response) must not score or reward twice. */
describe('MockTestsService repeated submit', () => {
  const done = {
    id: 'att',
    userId: 'u',
    mockTestId: 'm',
    status: 'SUBMITTED',
    answers: [],
    metadata: {},
    mockTest: { id: 'm' },
  };

  it('gives no XP when another request claimed the attempt first', async () => {
    const tx = {
      attempt: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      userXp: { upsert: jest.fn() },
    };
    const recomputeForUser = jest.fn();
    const prisma = {
      attempt: {
        findFirst: jest.fn().mockResolvedValue({
          ...done,
          status: 'IN_PROGRESS',
          startedAt: new Date(),
        }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(done),
      },
      attemptAnswer: { findMany: jest.fn().mockResolvedValue([]) },
      mockTest: { findUnique: jest.fn().mockResolvedValue(null) },
      mockTestQuestion: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((run: (t: unknown) => unknown) => run(tx)),
    };
    const service = new MockTestsService(
      prisma as never,
      {} as never,
      { recomputeForUser } as never,
    );

    await service.submitAttempt('u', 'att', []);

    expect(tx.userXp.upsert).not.toHaveBeenCalled();
    expect(recomputeForUser).not.toHaveBeenCalled();
  });
});
