import { ContentStatus } from '@prisma/client';
import { RevisionService } from './revision.service';
import { nextReview } from './spacing';

function setup() {
  const prisma = {
    topic: { findFirst: jest.fn().mockResolvedValue(null) },
    revisionCard: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(2),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const audit = { log: jest.fn() };
  return {
    prisma,
    audit,
    service: new RevisionService(prisma as never, audit as never),
  };
}

const dto = {
  topicId: 't',
  kind: 'FLASH' as const,
  published: false,
  cards: [{ front: { en: 'q' }, back: { en: 'a' } }],
};

describe('revision cards', () => {
  it('shows learners published cards of published chapters only', async () => {
    const { service, prisma } = setup();
    await service.cards('t', 'FLASH', 'u');
    expect(prisma.revisionCard.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          topicId: 't',
          kind: 'FLASH',
          status: ContentStatus.PUBLISHED,
          topic: { status: ContentStatus.PUBLISHED, deletedAt: null },
        },
      }),
    );
  });

  it('refuses cards for a missing chapter', async () => {
    const { service, prisma } = setup();
    await expect(service.add(dto, 'admin')).rejects.toThrow('not found');
    expect(prisma.revisionCard.createMany).not.toHaveBeenCalled();
  });

  it('adds cards after the existing ones, as drafts, and logs it', async () => {
    const { service, prisma, audit } = setup();
    prisma.topic.findFirst.mockResolvedValue({ id: 't' });
    await expect(service.add(dto, 'admin')).resolves.toEqual({ added: 1 });
    expect(prisma.revisionCard.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ sortOrder: 2, status: ContentStatus.DRAFT }),
      ],
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REVISION_CARD_ADDED' }),
    );
  });
});

describe('card spacing', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n));

  it('brings a card back after 1, 3, 7 then 30 days', () => {
    let card = nextReview(null, true, day(1));
    expect(card).toEqual({ stage: 1, dueOn: day(2) });
    card = nextReview(card, true, day(2));
    expect(card.dueOn).toEqual(day(5));
    card = nextReview(card, true, day(5));
    expect(card.dueOn).toEqual(day(12));
  });

  it('restarts a forgotten card and ignores an early repeat', () => {
    const card = { stage: 3, dueOn: day(20) };
    expect(nextReview(card, false, day(5))).toEqual({
      stage: 0,
      dueOn: day(6),
    });
    expect(nextReview(card, true, day(5))).toEqual(card);
  });
});
