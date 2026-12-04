import { CoachService } from './coach.service';

const NOW = new Date('2026-12-20T10:00:00.000Z'); // 20 Dec in IST

const topic = {
  id: 't1',
  name: { en: 'Lens', ml: 'ലെൻസ്' },
  subjectId: 's1',
  subject: { name: { en: 'Physics' }, exam: { slug: 'class-10' } },
};

function setup(opts: { progress?: unknown[]; done?: unknown[] } = {}) {
  const plannerItem = {
    findMany: jest.fn().mockResolvedValue(opts.done ?? []),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    createMany: jest.fn().mockResolvedValue({ count: 0 }),
  };
  const prisma = {
    userTopicProgress: {
      findMany: jest.fn().mockResolvedValue(opts.progress ?? []),
    },
    mistakeCard: { findMany: jest.fn().mockResolvedValue([]) },
    topic: {
      findMany: jest.fn().mockResolvedValue([topic]),
      groupBy: jest
        .fn()
        .mockResolvedValue([{ subjectId: 's1', _count: { _all: 5 } }]),
    },
    dailyStudyLog: { findMany: jest.fn().mockResolvedValue([]) },
    plannerItem,
    $transaction: jest.fn((fn: (tx: unknown) => unknown) =>
      fn({ plannerItem }),
    ),
  };
  return { service: new CoachService(prisma as never), prisma, plannerItem };
}

const weak = {
  topicId: 't1',
  questionsAttempted: 10,
  correctCount: 3,
  lastPracticedAt: NOW,
};

describe('CoachService', () => {
  it('scopes every learner query to the user and topics to published', async () => {
    const { service, prisma } = setup({ progress: [weak] });
    const coach = await service.get('u1', NOW);
    for (const query of [
      prisma.userTopicProgress.findMany,
      prisma.mistakeCard.findMany,
      prisma.dailyStudyLog.findMany,
    ]) {
      expect(query.mock.calls[0][0].where.userId).toBe('u1');
    }
    expect(prisma.topic.findMany.mock.calls[0][0].where).toMatchObject({
      status: 'PUBLISHED',
      deletedAt: null,
    });
    expect(coach.focus[0]).toMatchObject({ topicId: 't1', accuracy: 30 });
    expect(coach.subjects[0]).toMatchObject({ practised: 1, total: 5 });
  });

  it('adds nothing and deletes nothing for a new learner', async () => {
    const { service, plannerItem } = setup();
    await expect(service.makeWeekPlan('u1', NOW)).resolves.toEqual({
      added: 0,
    });
    expect(plannerItem.deleteMany).not.toHaveBeenCalled();
  });

  it('replaces only its own unfinished tasks and skips finished days', async () => {
    const { service, plannerItem } = setup({
      progress: [weak],
      // Today's coach task is already done.
      done: [{ scheduledAt: new Date('2026-12-20T12:30:00.000Z') }],
    });
    await expect(service.makeWeekPlan('u1', NOW)).resolves.toEqual({
      added: 6,
    });
    expect(plannerItem.deleteMany.mock.calls[0][0].where).toMatchObject({
      userId: 'u1',
      planId: null,
      notes: 'Study coach',
      status: 'PENDING',
      scheduledAt: { gte: new Date('2026-12-19T18:30:00.000Z') },
    });
    const rows = plannerItem.createMany.mock.calls[0][0].data;
    expect(rows[0]).toMatchObject({
      userId: 'u1',
      title: 'Fix: Lens',
      titleMl: 'പരിഹരിക്കുക: ലെൻസ്',
      relatedType: 'TOPIC',
      relatedId: 't1',
      durationMin: 30,
      scheduledAt: new Date('2026-12-21T12:30:00.000Z'),
    });
  });
});
