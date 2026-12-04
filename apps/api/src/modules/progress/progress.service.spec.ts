import { ProgressService } from './progress.service';

describe('ProgressService study days', () => {
  it('returns study days as dates and asks only for days with study', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValue([
        { date: new Date('2026-11-27T00:00:00.000Z') },
        { date: new Date('2026-11-29T00:00:00.000Z') },
      ]);
    const empty = jest.fn().mockResolvedValue([]);
    const prisma = {
      userTopicProgress: {
        findMany: empty,
        aggregate: jest.fn().mockResolvedValue({ _sum: {} }),
      },
      attempt: { findMany: empty },
      userStreak: { findUnique: jest.fn().mockResolvedValue(null) },
      userXp: { findUnique: jest.fn().mockResolvedValue(null) },
      dailyStudyLog: { findMany },
    };

    const result = await new ProgressService(prisma as never).getOverview('u1');

    expect(result.studyDays).toEqual(['2026-11-27', '2026-11-29']);
    const { where } = findMany.mock.calls[0][0];
    expect(where.userId).toBe('u1');
    expect(where.OR).toHaveLength(3);
  });
});
