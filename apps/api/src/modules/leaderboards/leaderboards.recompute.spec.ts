import { Logger } from '@nestjs/common';
import {
  roundTrip,
  transactionWithLocks,
} from '../../common/testing/advisory-lock.fake';
import { LeaderboardsService } from './leaderboards.service';

function fakePrisma() {
  const state = { writing: 0, maxWriting: 0, rewrites: 0 };
  const client = {
    attempt: {
      groupBy: async () => {
        await roundTrip();
        return [{ userId: 'u1', _sum: { score: 5 }, _count: { _all: 1 } }];
      },
    },
    leaderboardEntry: {
      deleteMany: async () => {
        state.writing += 1;
        state.maxWriting = Math.max(state.maxWriting, state.writing);
        await roundTrip();
      },
      createMany: async () => {
        await roundTrip();
        state.writing -= 1;
        state.rewrites += 1;
      },
    },
  };
  return {
    state,
    client,
    prisma: { ...client, $transaction: transactionWithLocks(client) },
  };
}

describe('leaderboard recompute under load', () => {
  afterEach(() => jest.restoreAllMocks());

  it('never rewrites one board twice at the same time', async () => {
    const { prisma, state } = fakePrisma();
    // Two instances of the service stand for two API processes.
    const a = new LeaderboardsService(prisma as never);
    const b = new LeaderboardsService(prisma as never);
    await Promise.all([
      a.recomputePeriod('all_time', 'all', null),
      b.recomputePeriod('all_time', 'all', null),
    ]);
    expect(state.maxWriting).toBe(1);
  });

  it('folds a burst of submits into a few rewrites, not four per submit', async () => {
    const { prisma, state } = fakePrisma();
    const service = new LeaderboardsService(prisma as never);
    await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        service.recomputeForUser(`u${i}`, null),
      ),
    );
    // 200 without coalescing. Callers reach each period in waves.
    expect(state.rewrites).toBeLessThanOrEqual(20);
    expect(state.rewrites).toBeGreaterThanOrEqual(4);
  });

  it('logs a failed board and still rewrites the others', async () => {
    const { prisma, client, state } = fakePrisma();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest
      .spyOn(client.attempt, 'groupBy')
      .mockRejectedValueOnce(new Error('deadlock detected'));
    const service = new LeaderboardsService(prisma as never);
    await service.recomputeForUser('u1', null);
    expect(state.rewrites).toBe(3);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('deadlock detected'),
    );
  });
});
