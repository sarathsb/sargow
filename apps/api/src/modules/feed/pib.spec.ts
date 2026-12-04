import { ContentStatus, FeedKind } from '@prisma/client';
import { FeedService } from './feed.service';
import { parsePibFeed } from './pib';

const item = (title: string, url: string) =>
  `<item><title>${title}</title><link>${url}</link></item>`;
const xml = `<rss><channel><title>PIB</title>
${item('Science &amp; Technology', 'https://pib.gov.in/a?PRID=1&amp;x=2')}
${item('<![CDATA[Old one]]>', 'https://pib.gov.in/b')}
${item('केंद्रीय', 'https://pib.gov.in/c')}
${item('Elsewhere', 'https://example.com/d')}
</channel></rss>`;

describe('PIB import', () => {
  it('reads English releases that link to pib.gov.in', () => {
    expect(parsePibFeed(xml)).toEqual([
      { title: 'Science & Technology', url: 'https://pib.gov.in/a?PRID=1&x=2' },
      { title: 'Old one', url: 'https://pib.gov.in/b' },
    ]);
  });

  const setup = () => {
    const prisma = {
      feedItem: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ sourceUrl: 'https://pib.gov.in/b' }]),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const audit = { log: jest.fn() };
    return {
      prisma,
      audit,
      service: new FeedService(prisma as never, audit as never),
    };
  };

  afterEach(() => jest.restoreAllMocks());

  it('adds only new releases, as drafts', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(xml));
    const { service, prisma, audit } = setup();
    await expect(service.importPib('admin')).resolves.toEqual({ added: 1 });
    expect(prisma.feedItem.createMany).toHaveBeenCalledWith({
      data: [
        {
          kind: FeedKind.CURRENT_AFFAIRS,
          category: 'NATIONAL',
          title: { en: 'Science & Technology' },
          sourceName: 'PIB',
          sourceUrl: 'https://pib.gov.in/a?PRID=1&x=2',
          status: ContentStatus.DRAFT,
        },
      ],
    });
    expect(audit.log).toHaveBeenCalled();
  });

  it('says so when PIB cannot be read', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('', { status: 500 }));
    const { service, prisma } = setup();
    await expect(service.importPib('admin')).rejects.toThrow('PIB');
    expect(prisma.feedItem.createMany).not.toHaveBeenCalled();
  });
});
