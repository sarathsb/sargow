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
