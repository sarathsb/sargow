import { ContentStatus, FeedKind } from '@prisma/client';
import { FeedService } from './feed.service';

describe('FeedService', () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const count = jest.fn().mockResolvedValue(0);
  const create = jest.fn().mockResolvedValue({ id: 'f1' });
  const service = new FeedService(
    {
      feedItem: { findMany, count, create },
      $transaction: (ops: unknown[]) => Promise.all(ops),
    } as never,
    { log: jest.fn() } as never,
  );

  it('shows learners published items only', async () => {
    await service.list({ kind: FeedKind.NEWS });
    expect(findMany.mock.calls[0][0].where).toEqual({
      deletedAt: null,
      status: ContentStatus.PUBLISHED,
      kind: FeedKind.NEWS,
    });
  });

  it('rejects news without a source', async () => {
    await expect(
      service.create(
        { kind: FeedKind.NEWS, category: 'KERALA', title: { en: 'x' } },
        'u',
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect(create).not.toHaveBeenCalled();
  });

  it('saves new items as drafts; GK needs no source', async () => {
    await service.create(
      { kind: FeedKind.GK, category: 'Kerala', title: { en: 'x' } },
      'u',
    );
    expect(create.mock.calls[0][0].data.status).toBe(ContentStatus.DRAFT);
  });
});
