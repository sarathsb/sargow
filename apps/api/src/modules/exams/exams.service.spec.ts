import { ExamsService } from './exams.service';

const group = (code: string, sortOrder: number) => ({
  code,
  name: { en: code },
  caption: '',
  color: 'blue',
  sortOrder,
});

const make = (counts: unknown[], groups: unknown[]) => {
  const groupBy = jest.fn().mockResolvedValue(counts);
  const findMany = jest.fn().mockResolvedValue(groups);
  const service = new ExamsService({
    exam: { groupBy },
    educationGroup: { findMany },
  } as never);
  return { service, groupBy, findMany };
};

describe('ExamsService.levels', () => {
  it('lists active groups with published exams, in group order', async () => {
    const { service, groupBy, findMany } = make(
      [
        { level: 'COMPETITIVE', _count: { _all: 6 } },
        { level: 'HS', _count: { _all: 3 } },
      ],
      [group('HS', 3), group('COMPETITIVE', 8)],
    );
    const res = await service.levels();
    expect(res.items.map((i) => [i.level, i.count])).toEqual([
      ['HS', 3],
      ['COMPETITIVE', 6],
    ]);
    expect(res.items[0]).toMatchObject({ name: { en: 'HS' }, color: 'blue' });
    expect(groupBy).toHaveBeenCalledWith({
      by: ['level'],
      where: { deletedAt: null, status: 'PUBLISHED', level: { not: null } },
      _count: { _all: true },
    });
    expect(findMany.mock.calls[0][0].where).toEqual({ isActive: true });
  });

  it('omits inactive groups and groups with nothing published', async () => {
    // findMany returns active groups only; HS has exams but is hidden.
    const { service } = make(
      [{ level: 'HS', _count: { _all: 3 } }],
      [group('KG', 0)],
    );
    expect(await service.levels()).toEqual({ items: [] });
  });
});
