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

describe('leaderboard names (FR-LDR-03)', () => {
  const year = new Date().getFullYear();
  const people = [
    {
      id: 'adult',
      displayName: 'Anu Adult',
      preference: { birthYear: year - 30, leaderboardNickname: 'Star' },
    },
    {
      id: 'kid',
      displayName: 'Kiran Real',
      preference: { birthYear: year - 12, leaderboardNickname: 'Comet' },
    },
    {
      id: 'quiet',
      displayName: 'Meera Real',
      preference: { birthYear: year - 12, leaderboardNickname: null },
    },
    { id: 'unknown', displayName: 'No Year', preference: null },
  ];
  const service = () =>
    new LeaderboardsService({
      leaderboardEntry: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            people.map((p, i) => ({ userId: p.id, rank: i + 1 })),
          ),
      },
      user: { findMany: jest.fn().mockResolvedValue(people) },
    } as never);
  const expected = ['Anu Adult', 'Comet', 'Learner', 'Learner'];

  it('names adults, and children only by nickname, on the main list', async () => {
    const rows = await service().listWithUsers({ period: 'all_time' });
    expect(rows.map((r) => r.user?.displayName)).toEqual(expected);
    expect(JSON.stringify(rows)).not.toMatch(/Kiran|Meera|birthYear/);
  });

  it('does the same on the district list', async () => {
    const rows = await service().listDistrict({
      period: 'all_time',
      district: 'Kollam',
    });
    expect(rows.map((r) => r.user.displayName)).toEqual(expected);
  });

  it('marks only the viewer row, on both lists', async () => {
    const viewerId = people[1].id;
    const main = await service().listWithUsers({
      period: 'all_time',
      viewerId,
    });
    expect(main.filter((r) => r.me).map((r) => r.userId)).toEqual([viewerId]);
    const district = await service().listDistrict({
      period: 'all_time',
      district: 'Kollam',
      viewerId,
    });
    expect(district.filter((r) => r.me).map((r) => r.userId)).toEqual([
      viewerId,
    ]);
  });
});
