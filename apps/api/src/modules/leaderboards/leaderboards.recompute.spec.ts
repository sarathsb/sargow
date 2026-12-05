import { Logger } from '@nestjs/common';
import {
  roundTrip,
  transactionWithLocks,
} from '../../common/testing/advisory-lock.fake';
import { LeaderboardsService } from './leaderboards.service';

type Entry = {
  period: string;
  periodKey: string;
  examId: string | null;
  userId: string;
  score: unknown;
};

/** `scores` holds each learner's submitted attempts. */
function fakePrisma(scores: Record<string, number[]> = { u1: [5] }) {
  const entries: Entry[] = [];
  const log: string[] = [];
  const matches = (row: Entry, where: Partial<Entry>) =>
    Object.entries(where).every(([k, v]) => row[k as keyof Entry] === v);
  const client = {
    attempt: {
      aggregate: async ({ where }: { where: { userId: string } }) => {
        await roundTrip();
        const own = scores[where.userId] ?? [];
        return {
          _sum: { score: own.reduce((a, b) => a + b, 0) },
          _count: { _all: own.length },
        };
      },
      groupBy: async () => {
        log.push('rebuild read');
        await roundTrip();
        return Object.entries(scores).map(([userId, own]) => ({
          userId,
          _sum: { score: own.reduce((a, b) => a + b, 0) },
          _count: { _all: own.length },
        }));
      },
    },
    leaderboardEntry: {
      deleteMany: async ({ where }: { where: Partial<Entry> }) => {
        await roundTrip();
        for (let i = entries.length - 1; i >= 0; i -= 1) {
          if (matches(entries[i], where)) entries.splice(i, 1);
        }
        if (!where.userId) log.push('rebuild delete');
      },
      create: async ({ data }: { data: Entry }) => {
        await roundTrip();
        entries.push(data);
        log.push(`row ${data.userId}`);
      },
      createMany: async ({ data }: { data: Entry[] }) => {
        await roundTrip();
        entries.push(...data);
        log.push('rebuild write');
      },
    },
  };
  return {
    entries,
    log,
    client,
    prisma: { ...client, $transaction: transactionWithLocks(client) },
  };
}

const service = (prisma: unknown) => new LeaderboardsService(prisma as never);
const scoresOf = (entries: Entry[], period: string) =>
  entries
    .filter((e) => e.period === period)
    .map((e) => `${e.userId}:${Number(e.score)}`)
    .sort();

describe('leaderboard update after a submit', () => {
  afterEach(() => jest.restoreAllMocks());

  it('writes only the submitter, without reading everyone', async () => {
    const { prisma, entries, log } = fakePrisma({ u1: [5, 2], u2: [9] });
    await service(prisma).recomputeForUser('u1', 'e1');
    expect(log).not.toContain('rebuild read');
    // Four periods, each for the exam and overall.
    expect(entries).toHaveLength(8);
    expect(scoresOf(entries, 'all_time')).toEqual(['u1:7', 'u1:7']);
  });

  it('keeps one row per board when the same learner submits twice at once', async () => {
    const { prisma, entries } = fakePrisma();
    const boards = service(prisma);
    await Promise.all([
      boards.recomputeForUser('u1', null),
      boards.recomputeForUser('u1', null),
    ]);
    expect(entries).toHaveLength(4);
  });

  it('removes the row of a learner who no longer qualifies', async () => {
    const scores: Record<string, number[]> = { u1: [5] };
    const { prisma, entries } = fakePrisma(scores);
    await service(prisma).recomputeForUser('u1', null);
    scores.u1 = [];
    await service(prisma).recomputeForUser('u1', null);
    expect(entries).toHaveLength(0);
  });

  it('waits for a running rebuild of the same board', async () => {
    const { prisma, log } = fakePrisma();
    const boards = service(prisma);
    await Promise.all([
      boards.recomputePeriod('all_time', 'all', null),
      boards.recomputeForUser('u1', null),
    ]);
    const start = log.indexOf('rebuild delete');
    expect(log[start + 1]).toBe('rebuild write');
  });

  it('logs a failed board and still updates the others', async () => {
    const { prisma, client, entries } = fakePrisma();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest
      .spyOn(client.attempt, 'aggregate')
      .mockRejectedValueOnce(new Error('deadlock detected'));
    await service(prisma).recomputeForUser('u1', null);
    expect(entries).toHaveLength(3);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('deadlock detected'),
    );
  });

  it('finishes pending updates before the process shuts down', async () => {
    const { prisma, entries } = fakePrisma();
    const boards = service(prisma);
    void boards.recomputeForUser('u1', null);
    await boards.onModuleDestroy();
    expect(entries).toHaveLength(4);
  });
});

describe('leaderboard rebuild', () => {
  it('never rewrites one board twice at the same time', async () => {
    const { prisma, entries } = fakePrisma();
    // Two instances of the service stand for two API processes.
    await Promise.all([
      service(prisma).recomputePeriod('all_time', 'all', null),
      service(prisma).recomputePeriod('all_time', 'all', null),
    ]);
    expect(entries).toHaveLength(1);
  });

  it('repairs exam boards as well as the overall ones', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ examId: 'e1' }]),
    };
    const boards = service(prisma);
    const rebuild = jest
      .spyOn(boards, 'recomputePeriod')
      .mockResolvedValue({} as never);
    await boards.scheduledRecompute();
    expect(rebuild.mock.calls.map((c) => `${c[0]}/${c[2]}`).sort()).toEqual(
      ['all_time', 'daily', 'monthly', 'weekly'].flatMap((p) => [
        `${p}/e1`,
        `${p}/null`,
      ]),
    );
  });

  it('ranks by score when read, whatever rank was stored', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { userId: 'b', rank: 0 },
      { userId: 'a', rank: 7 },
    ]);
    const rows = await service({ leaderboardEntry: { findMany } }).list({
      period: 'all_time',
    });
    expect(rows.map((r) => r.rank)).toEqual([1, 2]);
    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { score: 'desc' },
      { userId: 'asc' },
    ]);
  });
});
