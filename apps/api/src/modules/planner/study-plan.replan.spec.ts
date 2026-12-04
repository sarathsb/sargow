import { NotFoundException } from '@nestjs/common';
import { StudyPlanService } from './study-plan.service';

const SUBJ = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2027-01-05T05:00:00.000Z');

function setup(donePlanItems: { relatedId: string }[] = []) {
  const plan = {
    id: 'plan-1',
    userId: 'u',
    examId: 'e',
    status: 'ACTIVE',
    weekdayHours: 2,
    holidayHours: 4,
    saturdayHoliday: false,
    startsOn: new Date('2027-01-04T00:00:00.000Z'),
    endsOn: new Date('2027-02-09T00:00:00.000Z'),
    subjects: [
      {
        subjectId: SUBJ,
        confidence: 3,
        examDate: new Date('2027-02-10T00:00:00.000Z'),
        subject: { name: { en: 'Physics' } },
      },
    ],
    breaks: [],
  };
  const tx = {
    plannerItem: { deleteMany: jest.fn(), createMany: jest.fn() },
    $executeRaw: jest.fn(),
  };
  const prisma = {
    studyPlan: {
      findUnique: jest.fn().mockResolvedValue(plan),
      findUniqueOrThrow: jest.fn().mockResolvedValue(plan),
      update: jest.fn(),
    },
    topic: {
      findMany: jest.fn().mockResolvedValue([
        { id: 't1', subjectId: SUBJ, name: { en: 'Kinematics' } },
        { id: 't2', subjectId: SUBJ, name: { en: 'Optics' } },
      ]),
    },
    attempt: { findMany: jest.fn().mockResolvedValue([]) },
    mistakeCard: { findMany: jest.fn().mockResolvedValue([]) },
    quiz: { findMany: jest.fn().mockResolvedValue([]) },
    plannerItem: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue(donePlanItems),
    },
    dailyStudyLog: { findUnique: jest.fn().mockResolvedValue(null) },
    userTopicProgress: { findMany: jest.fn().mockResolvedValue([]) },
    subject: { findMany: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { prisma, tx, service: new StudyPlanService(prisma as never) };
}

describe('StudyPlanService.replan', () => {
  it('drops every unfinished item, missed days included, and plans only chapters not yet done', async () => {
    const { service, tx } = setup([{ relatedId: 't1' }]);
    await service.replan('u', NOW);
    expect(tx.plannerItem.deleteMany).toHaveBeenCalledWith({
      where: { planId: 'plan-1', status: 'PENDING' },
    });
    const rows = tx.plannerItem.createMany.mock.calls[0][0].data as {
      relatedId: string;
      revision: boolean;
    }[];
    const study = new Set(
      rows.filter((r) => !r.revision).map((r) => r.relatedId),
    );
    expect([...study]).toEqual(['t2']);
  });

  it('records what moved on the nightly run, and refuses a paused plan', async () => {
    const { service, prisma } = setup();
    prisma.plannerItem.count.mockResolvedValue(3);
    await service.replan('u', NOW, true);
    expect(prisma.studyPlan.update).toHaveBeenCalledWith({
      where: { id: 'plan-1' },
      data: { replannedAt: NOW, replannedMissed: 3 },
    });
    const plan = await prisma.studyPlan.findUnique();
    prisma.studyPlan.findUnique.mockResolvedValue({
      ...plan,
      status: 'PAUSED',
    });
    await expect(service.replan('u', NOW)).rejects.toThrow('paused');
  });

  it('is refused when there is no plan', async () => {
    const { service, prisma } = setup();
    prisma.studyPlan.findUnique.mockResolvedValue(null);
    await expect(service.replan('u', NOW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('StudyPlanService.get', () => {
  it('suggests a new confidence from quiz accuracy', async () => {
    const { service, prisma } = setup();
    prisma.userTopicProgress.findMany.mockResolvedValue([
      { questionsAttempted: 20, correctCount: 19, topic: { subjectId: SUBJ } },
    ]);
    const view = await service.get('u', NOW);
    expect(view?.suggestions).toEqual([
      {
        subjectId: SUBJ,
        current: 3,
        suggested: 5,
        accuracy: 95,
        attempted: 20,
      },
    ]);
  });
});

describe('StudyPlanService.chapters', () => {
  it('marks a chapter done or gives the item to tick', async () => {
    const { service, prisma } = setup();
    prisma.subject.findMany.mockResolvedValue([
      {
        id: SUBJ,
        name: { en: 'Physics' },
        topics: [
          { id: 't1', name: { en: 'Kinematics' } },
          { id: 't2', name: { en: 'Optics' } },
          { id: 't3', name: { en: 'Heat' } },
        ],
      },
    ]);
    prisma.plannerItem.findMany.mockResolvedValue([
      {
        id: 'i1',
        relatedId: 't1',
        status: 'DONE',
        scheduledAt: new Date('2027-01-04T01:00:00Z'),
      },
      {
        id: 'i2',
        relatedId: 't2',
        status: 'PENDING',
        scheduledAt: new Date('2027-01-06T01:00:00Z'),
      },
    ]);
    const out = await service.chapters('u', NOW);
    expect(out[0].topics).toEqual([
      {
        topicId: 't1',
        name: { en: 'Kinematics' },
        done: true,
        itemId: null,
        plannedOn: null,
      },
      {
        topicId: 't2',
        name: { en: 'Optics' },
        done: false,
        itemId: 'i2',
        plannedOn: '2027-01-06',
      },
      {
        topicId: 't3',
        name: { en: 'Heat' },
        done: false,
        itemId: null,
        plannedOn: null,
      },
    ]);
  });
});

describe('StudyPlanService.forParent', () => {
  it('reads without ticking the child items and leaves out hours and ratings', async () => {
    const { service, prisma } = setup();
    prisma.plannerItem.findMany.mockResolvedValue([
      { title: 'Study: Physics · Optics', status: 'DONE', durationMin: 60 },
    ]);
    const view = await service.forParent('child', NOW);
    expect(prisma.dailyStudyLog.findUnique).not.toHaveBeenCalled();
    expect(view).toEqual({
      status: 'ACTIVE',
      progress: { total: 0, done: 0, percent: 0 },
      daysLeft: expect.any(Number),
      nextExamDate: '2027-02-10',
      subjects: [{ name: { en: 'Physics' }, examDate: '2027-02-10' }],
      today: [
        {
          title: 'Study: Physics · Optics',
          titleMl: null,
          done: true,
          durationMin: 60,
        },
      ],
    });
    expect(JSON.stringify(view)).not.toMatch(
      /weekdayHours|confidence|suggestions/,
    );
  });

  it('is null when the child has no plan', async () => {
    const { service, prisma } = setup();
    prisma.studyPlan.findUnique.mockResolvedValue(null);
    expect(await service.forParent('child', NOW)).toBeNull();
  });
});

describe('StudyPlanService.calendar', () => {
  it('lists unfinished items from today and the exam dates', async () => {
    const { service, prisma } = setup();
    (prisma as any).subject.findMany.mockResolvedValue([
      { id: SUBJ, name: { en: 'Physics' } },
    ]);
    prisma.plannerItem.findMany.mockResolvedValue([
      {
        id: 'i1',
        title: 'Study: Physics · Optics',
        scheduledAt: new Date('2027-01-06T00:30:00Z'),
        durationMin: 60,
      },
    ]);
    const out = await service.calendar('u', NOW);
    expect(out.filename).toBe('sargow-study-plan.ics');
    expect(out.ics).toContain('UID:i1@sargow.in');
    expect(out.ics).toContain('SUMMARY:Exam: Physics');
    expect(prisma.plannerItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          planId: 'plan-1',
          status: 'PENDING',
          scheduledAt: { gte: new Date('2027-01-04T18:30:00.000Z') },
        },
      }),
    );
  });
});
