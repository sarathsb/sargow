import { LeaderboardsService } from './leaderboards.service';

describe('LeaderboardsService.periodKey', () => {
  const service = new LeaderboardsService({} as never);

  it('formats daily/monthly/all_time keys', () => {
    const at = new Date('2026-10-04T12:00:00.000Z');
    expect(service.periodKey('daily', at)).toBe('2026-10-04');
    expect(service.periodKey('monthly', at)).toBe('2026-10');
    expect(service.periodKey('all_time', at)).toBe('all');
  });
});

describe('LeaderboardsService.listWithUsers', () => {
  it('only shows users who are not in limited mode, filtered in the query', async () => {
    const prisma: any = {
      leaderboardEntry: {
        findMany: jest.fn().mockResolvedValue([
          { userId: 'adult', rank: 1 },
          { userId: 'kid', rank: 2 },
        ]),
      },
      user: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'adult', displayName: 'A' }]),
      },
    };
    const service = new LeaderboardsService(prisma);
    const out = await service.listWithUsers({ period: 'all_time' });
    expect(out.map((r) => r.userId)).toEqual(['adult']);
    const where = prisma.user.findMany.mock.calls[0][0].where;
    const year = new Date().getFullYear();
    expect(where.AND ?? where).toBeDefined();
    expect(JSON.stringify(where)).toContain('parentalConsentAt');
    expect(JSON.stringify(where)).toContain(String(year - 18));
  });
});
