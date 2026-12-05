import {
  roundTrip,
  transactionWithLocks,
} from '../../common/testing/advisory-lock.fake';
import { createAttemptOnce } from './create-attempt-once';

function fakePrisma() {
  const rows: Array<Record<string, unknown>> = [];
  const attempt = {
    findFirst: async ({ where }: { where: Record<string, unknown> }) => {
      await roundTrip();
      return (
        rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ??
        null
      );
    },
    create: async ({ data }: { data: Record<string, unknown> }) => {
      await roundTrip();
      const row = { id: `a${rows.length + 1}`, ...data };
      rows.push(row);
      return row;
    },
  };
  const client = { attempt };
  return {
    rows,
    prisma: { ...client, $transaction: transactionWithLocks(client) } as never,
  };
}

const start = (prisma: never, userId: string) =>
  createAttemptOnce(
    prisma,
    `attempt:${userId}:q1`,
    { userId, quizId: 'q1', status: 'IN_PROGRESS' },
    { userId, quizId: 'q1', status: 'IN_PROGRESS' } as never,
  );

describe('createAttemptOnce', () => {
  it('creates one attempt when the same learner starts ten times at once', async () => {
    const { prisma, rows } = fakePrisma();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => start(prisma, 'u1')),
    );
    expect(rows).toHaveLength(1);
    // Everyone else is handed the same attempt, to resume.
    expect(new Set(results.map((r) => r.attempt.id))).toEqual(new Set(['a1']));
    expect(results.filter((r) => r.created)).toHaveLength(1);
  });

  it('does not make different learners share an attempt', async () => {
    const { prisma, rows } = fakePrisma();
    await Promise.all([start(prisma, 'u1'), start(prisma, 'u2')]);
    expect(rows).toHaveLength(2);
  });
});
