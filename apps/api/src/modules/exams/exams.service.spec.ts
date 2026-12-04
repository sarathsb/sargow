import { ExamsService } from './exams.service';

describe('ExamsService.levels', () => {
  it('lists only levels that have published, not-deleted exams, with counts', async () => {
    const groupBy = jest.fn().mockResolvedValue([
      { level: 'HS', _count: { _all: 3 } },
      { level: 'COMPETITIVE', _count: { _all: 6 } },
    ]);
    const service = new ExamsService({ exam: { groupBy } } as never);
    const res = await service.levels();
    expect(res).toEqual({
      items: [
        { level: 'HS', count: 3 },
        { level: 'COMPETITIVE', count: 6 },
      ],
    });
    expect(groupBy).toHaveBeenCalledWith({
      by: ['level'],
      where: { deletedAt: null, status: 'PUBLISHED', level: { not: null } },
      _count: { _all: true },
    });
  });

  it('is empty when nothing is published, so the app shows no levels', async () => {
    const service = new ExamsService({
      exam: { groupBy: jest.fn().mockResolvedValue([]) },
    } as never);
    expect(await service.levels()).toEqual({ items: [] });
  });
});
