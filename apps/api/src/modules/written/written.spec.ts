import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { QuestionType } from '@prisma/client';
import {
  cleanPointsHit,
  maxAnswerLength,
  parseWrittenSpec,
  QUIZZABLE,
  writtenSpecErrors,
} from './written-spec';
import { WrittenService } from './written.service';

const spec = {
  model: { en: 'Photosynthesis makes food from light.', ml: 'പ്രകാശസംശ്ലേഷണം' },
  points: [
    { en: 'Uses sunlight' },
    { en: 'Needs chlorophyll' },
    { en: 'Gives oxygen' },
  ],
};

const question = (over: Record<string, unknown> = {}) => ({
  id: 'q1',
  type: QuestionType.SHORT_ANSWER,
  stem: { en: 'What is photosynthesis?' },
  explanation: { en: 'Plants make food.' },
  year: null,
  source: null,
  isPremium: false,
  answerSpec: spec,
  topic: { id: 't1', name: { en: 'Plants' } },
  ...over,
});

const row = (over: Record<string, unknown> = {}) => ({
  userId: 'u1',
  questionId: 'q1',
  text: 'Plants use sunlight',
  pointsHit: [],
  pointsTotal: null,
  checkedAt: null,
  tries: 1,
  updatedAt: new Date('2026-12-07T10:00:00Z'),
  ...over,
});

function setup(q: unknown = question(), premium = false) {
  const prisma = {
    question: {
      findFirst: jest.fn().mockResolvedValue(q),
      findMany: jest.fn().mockResolvedValue([]),
    },
    writtenAnswer: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockImplementation(({ create }) => row(create)),
      update: jest.fn().mockImplementation(({ data }) => row(data)),
    },
  };
  const entitlements = {
    hasPremiumAccess: jest.fn().mockResolvedValue(premium),
  };
  const service = new WrittenService(prisma as never, entitlements as never);
  return { prisma, entitlements, service };
}

describe('written spec', () => {
  it('parses a model answer and 1-10 marking points', () => {
    expect(parseWrittenSpec(spec)).toMatchObject({
      kind: 'written',
      points: [
        { en: 'Uses sunlight' },
        { en: 'Needs chlorophyll' },
        { en: 'Gives oxygen' },
      ],
    });
    expect(parseWrittenSpec({ model: { en: 'x' }, points: [] })).toBeNull();
    expect(
      parseWrittenSpec({
        model: { en: 'x' },
        points: Array.from({ length: 11 }, () => ({ en: 'p' })),
      }),
    ).toBeNull();
    expect(
      parseWrittenSpec({ model: { ml: 'x' }, points: [{ en: 'p' }] }),
    ).toBeNull();
    expect(
      parseWrittenSpec({ model: { en: 'x', fr: 'y' }, points: [{ en: 'p' }] }),
    ).toBeNull();
    expect(writtenSpecErrors(undefined)).toHaveLength(1);
  });

  it('keeps ticked points unique and in range', () => {
    expect(cleanPointsHit([2, 0, 2], 3)).toEqual([0, 2]);
    expect(cleanPointsHit([3], 3)).toBeNull();
    expect(cleanPointsHit([], 3)).toEqual([]);
  });

  it('allows longer answers for long questions', () => {
    expect(maxAnswerLength(QuestionType.SHORT_ANSWER)).toBe(1000);
    expect(maxAnswerLength(QuestionType.LONG_ANSWER)).toBe(5000);
  });

  it('keeps written questions out of quiz pools', () => {
    expect(QUIZZABLE).toEqual({
      type: { notIn: [QuestionType.SHORT_ANSWER, QuestionType.LONG_ANSWER] },
    });
  });
});

describe('WrittenService', () => {
  it('hides the key until the learner has written an answer', async () => {
    const { service } = setup();
    const before = await service.get('q1', 'u1');
    expect(before).not.toHaveProperty('modelAnswer');
    expect(before).not.toHaveProperty('points');
    expect(before.pointCount).toBe(3);
    expect(before.mine).toBeNull();
  });

  it('reveals the key with the saved answer', async () => {
    const { service, prisma } = setup();
    const out = await service.answer('q1', 'u1', '  Plants use sunlight  ');
    expect(prisma.writtenAnswer.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_questionId: { userId: 'u1', questionId: 'q1' } },
        create: { userId: 'u1', questionId: 'q1', text: 'Plants use sunlight' },
      }),
    );
    expect(out.modelAnswer).toEqual(spec.model);
    expect(out.points).toHaveLength(3);
  });

  it('a new try clears the old ticks', async () => {
    const { service, prisma } = setup();
    await service.answer('q1', 'u1', 'Again');
    expect(prisma.writtenAnswer.upsert.mock.calls[0][0].update).toMatchObject({
      pointsHit: [],
      pointsTotal: null,
      checkedAt: null,
      tries: { increment: 1 },
    });
  });

  it('refuses empty and over-long answers', async () => {
    const { service } = setup();
    await expect(service.answer('q1', 'u1', '   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.answer('q1', 'u1', 'x'.repeat(1001)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('self-check needs an answer first and known points', async () => {
    const { service, prisma } = setup();
    await expect(service.selfCheck('q1', 'u1', [0])).rejects.toBeInstanceOf(
      ConflictException,
    );
    prisma.writtenAnswer.findUnique.mockResolvedValue({ userId: 'u1' });
    await expect(service.selfCheck('q1', 'u1', [5])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const out = await service.selfCheck('q1', 'u1', [2, 0]);
    expect(prisma.writtenAnswer.update.mock.calls[0][0].data).toMatchObject({
      pointsHit: [0, 2],
      pointsTotal: 3,
    });
    expect(out.mine).toMatchObject({ pointsHit: [0, 2], checked: true });
  });

  it('only serves published written questions', async () => {
    const { service, prisma } = setup(null);
    await expect(service.get('q1', 'u1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.question.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'q1',
      status: 'PUBLISHED',
      deletedAt: null,
      type: { in: ['SHORT_ANSWER', 'LONG_ANSWER'] },
    });
  });

  it('a broken key is treated as not found', async () => {
    const { service } = setup(question({ answerSpec: { model: 'x' } }));
    await expect(service.get('q1', 'u1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('premium questions need premium', async () => {
    const { service } = setup(question({ isPremium: true }));
    await expect(service.answer('q1', 'u1', 'hi')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('lists a chapter with the learner’s own progress only', async () => {
    const { service, prisma } = setup();
    prisma.question.findMany.mockResolvedValue([
      {
        id: 'q1',
        type: 'SHORT_ANSWER',
        stem: { en: 'Q' },
        year: null,
        source: null,
        isPremium: true,
        answerSpec: spec,
        writtenAnswers: [
          { pointsHit: [0, 1], pointsTotal: 3, checkedAt: new Date() },
        ],
      },
    ]);
    const [item] = await service.list('t1', 'u1');
    expect(
      prisma.question.findMany.mock.calls[0][0].select.writtenAnswers,
    ).toMatchObject({
      where: { userId: 'u1' },
    });
    expect(item).not.toHaveProperty('answerSpec');
    expect(item).toMatchObject({
      locked: true,
      pointCount: 3,
      mine: { checked: true, pointsHit: 2, pointsTotal: 3 },
    });
  });
});
