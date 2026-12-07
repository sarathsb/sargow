import { DailyRankingService } from './daily-ranking.service';

const attempt = (userId: string, score: number, timeTakenSec: number) => ({
  userId,
  score,
  startedAt: new Date(0),
  submittedAt: new Date(timeTakenSec * 1000),
  user: { preference: { leaderboardNickname: null } },
});

function setup(quiz: unknown) {
  const prisma = {
    quiz: { findFirst: jest.fn().mockResolvedValue(quiz) },
    attempt: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          attempt('a', 5, 90),
          attempt('b', 8, 200),
          attempt('c', 8, 100),
        ]),
    },
  };
  return { prisma, service: new DailyRankingService(prisma as never) };
}

describe('daily challenge ranking', () => {
  it('ranks by score then time, without names or ids', async () => {
    const { service } = setup({ id: 'q' });
    const result = await service.ranking('q', 'a');
    expect(result.top.map((r) => [r.score, r.timeTakenSec])).toEqual([
      [8, 100],
      [8, 200],
      [5, 90],
    ]);
    expect(result.mine?.rank).toBe(3);
    expect(result.top[0]).toEqual({
      rank: 1,
      name: 'Learner',
      avatar: null,
      score: 8,
      timeTakenSec: 100,
      me: false,
    });
  });

  it('filters by district and refuses other quizzes', async () => {
    const { service, prisma } = setup({ id: 'q' });
    await service.ranking('q', 'a', 'Kollam');
    const args = prisma.attempt.findMany.mock.calls[0] as unknown as [
      { where: { user: { preference: unknown } } },
    ];
    expect(args[0].where.user.preference).toEqual({
      is: { district: 'Kollam' },
    });
    await expect(setup(null).service.ranking('q', 'a')).rejects.toThrow(
      'not found',
    );
  });
});
