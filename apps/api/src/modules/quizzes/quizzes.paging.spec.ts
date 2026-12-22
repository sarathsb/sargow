import { QuizzesService } from './quizzes.service';

describe('QuizzesService.listPublished paging', () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const service = new QuizzesService(
    { quiz: { findMany } } as never,
    {} as never,
    {} as never,
  );

  beforeEach(() => findMany.mockClear());

  const args = () => findMany.mock.calls[0][0];

  it('defaults to the first 50, stable ordered', async () => {
    await service.listPublished({});
    expect(args().skip).toBe(0);
    expect(args().take).toBe(50);
    // The panel's order first; newest and id only break ties.
    expect(args().orderBy).toEqual([{ sortOrder: 'asc' }, { publishedAt: 'desc' }, { id: 'asc' }]);
  });

  it('skips by page and honours limit', async () => {
    await service.listPublished({ page: 3, limit: 20 });
    expect(args().skip).toBe(40);
    expect(args().take).toBe(20);
  });

  it('caps limit at 100', async () => {
    await service.listPublished({ limit: 5000 });
    expect(args().take).toBe(100);
  });

  it('never lists institute quizzes', async () => {
    await service.listPublished({});
    expect(args().where.organizationId).toBeNull();
  });
});
