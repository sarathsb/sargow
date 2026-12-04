import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { StudyPlanService, toPlannerRows } from './study-plan.service';
import { CreateStudyPlanDto } from './dto/study-plan.dto';

const EXAM = '11111111-1111-4111-8111-111111111111';
const SUBJ = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2027-01-04T05:00:00.000Z'); // 10:30 IST, Monday

const dto = (over: Partial<CreateStudyPlanDto> = {}): CreateStudyPlanDto => ({
  examId: EXAM,
  subjects: [{ subjectId: SUBJ, confidence: 2, examDate: '2027-02-10' }],
  weekdayHours: 2,
  holidayHours: 4,
  ...over,
});

function makePrisma(over: Record<string, unknown> = {}) {
  const tx = {
    studyPlan: { update: jest.fn() },
    studyPlanSubject: { deleteMany: jest.fn(), createMany: jest.fn() },
    studyPlanBreak: { deleteMany: jest.fn(), createMany: jest.fn() },
    plannerItem: { deleteMany: jest.fn(), createMany: jest.fn() },
    $executeRaw: jest.fn(),
  };
  const planRow = {
    id: 'plan-1',
    userId: 'user-a',
    examId: EXAM,
    weekdayHours: 2,
    holidayHours: 4,
    saturdayHoliday: false,
    startsOn: new Date('2027-01-04T00:00:00.000Z'),
    endsOn: new Date('2027-02-09T00:00:00.000Z'),
    status: 'ACTIVE',
    subjects: [
      {
        subjectId: SUBJ,
        confidence: 2,
        examDate: new Date('2027-02-10T00:00:00.000Z'),
        subject: { name: { en: 'Physics' } },
      },
    ],
    breaks: [],
  };
  const prisma = {
    studyPlan: {
      findUnique: jest.fn().mockResolvedValue(null),
      findUniqueOrThrow: jest.fn().mockResolvedValue(planRow),
      create: jest.fn().mockResolvedValue({ id: 'plan-1' }),
      delete: jest.fn(),
    },
    exam: { findFirst: jest.fn().mockResolvedValue({ id: EXAM }) },
    subject: { count: jest.fn().mockResolvedValue(1) },
    topic: {
      findMany: jest.fn().mockResolvedValue([
        { id: 't1', subjectId: SUBJ, name: { en: 'Kinematics' } },
        { id: 't2', subjectId: SUBJ, name: { en: 'Optics' } },
      ]),
    },
    attempt: { findMany: jest.fn().mockResolvedValue([]) },
    quiz: { findMany: jest.fn().mockResolvedValue([]) },
    plannerItem: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    dailyStudyLog: { findUnique: jest.fn().mockResolvedValue(null) },
    userTopicProgress: { findMany: jest.fn().mockResolvedValue([]) },
    mistakeCard: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (arg: unknown) =>
      typeof arg === 'function' ? (arg as (t: typeof tx) => unknown)(tx) : arg,
    ),
    tx,
    planRow,
    ...over,
  };
  return prisma;
}

describe('StudyPlanService', () => {
  it('create builds the plan for this user and fills the planner', async () => {
    const prisma = makePrisma();
    const service = new StudyPlanService(prisma as never);
    await service.create('user-a', dto(), NOW);

    expect(prisma.studyPlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-a',
          examId: EXAM,
          endsOn: new Date('2027-02-09T00:00:00.000Z'), // day before the last exam
        }),
      }),
    );
    const rows = (
      prisma.tx.plannerItem.createMany.mock.calls[0][0] as {
        data: { userId: string; planId: string }[];
      }
    ).data;
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.every((r) => r.userId === 'user-a' && r.planId === 'plan-1'),
    ).toBe(true);
  });

  it('create refuses a second plan', async () => {
    const prisma = makePrisma();
    prisma.studyPlan.findUnique.mockResolvedValue({ id: 'old' });
    await expect(
      new StudyPlanService(prisma as never).create('user-a', dto(), NOW),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.studyPlan.create).not.toHaveBeenCalled();
  });

  it('create needs an end: an exam date or endsOn', async () => {
    const prisma = makePrisma();
    await expect(
      new StudyPlanService(prisma as never).create(
        'user-a',
        dto({ subjects: [{ subjectId: SUBJ, confidence: 3 }] }),
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create rejects past exams, backwards windows and breaks', async () => {
    const svc = new StudyPlanService(makePrisma() as never);
    await expect(
      svc.create(
        'u',
        dto({
          subjects: [
            { subjectId: SUBJ, confidence: 3, examDate: '2027-01-04' },
          ],
        }),
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.create('u', dto({ endsOn: '2027-01-01' }), NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.create(
        'u',
        dto({
          breaks: [
            { kind: 'VACATION', fromDate: '2027-01-20', toDate: '2027-01-10' },
          ],
        }),
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create rejects a subject from another class or an unpublished one', async () => {
    const prisma = makePrisma();
    prisma.subject.count.mockResolvedValue(0);
    await expect(
      new StudyPlanService(prisma as never).create('user-a', dto(), NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.subject.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        examId: EXAM,
        status: 'PUBLISHED',
        deletedAt: null,
      }),
    });
  });

  it('create rejects an unpublished class', async () => {
    const prisma = makePrisma();
    prisma.exam.findFirst.mockResolvedValue(null);
    await expect(
      new StudyPlanService(prisma as never).create('user-a', dto(), NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('get, update and remove only look at the caller own plan', async () => {
    const prisma = makePrisma();
    const svc = new StudyPlanService(prisma as never);
    expect(await svc.get('user-b', NOW)).toBeNull();
    await expect(
      svc.update('user-b', { weekdayHours: 3 }, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.remove('user-b')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    for (const call of prisma.studyPlan.findUnique.mock.calls) {
      expect(call[0].where).toEqual({ userId: 'user-b' });
    }
    expect(prisma.studyPlan.delete).not.toHaveBeenCalled();
  });

  it('update replaces only unfinished plan items from today on', async () => {
    const prisma = makePrisma();
    prisma.studyPlan.findUnique.mockResolvedValue({
      ...prisma.planRow,
      subjects: prisma.planRow.subjects,
    });
    await new StudyPlanService(prisma as never).update(
      'user-a',
      { weekdayHours: 3 },
      NOW,
    );
    expect(prisma.tx.plannerItem.deleteMany).toHaveBeenCalledWith({
      where: {
        planId: 'plan-1',
        status: 'PENDING',
        // Midnight IST of 2027-01-04 is 2027-01-03T18:30Z.
        scheduledAt: { gte: new Date('2027-01-03T18:30:00.000Z') },
      },
    });
  });
});

describe('toPlannerRows', () => {
  it('lays items out from 06:00 IST, links the chapter and labels revision', () => {
    const rows = toPlannerRows(
      'u',
      'p',
      [
        {
          date: '2027-01-05',
          subjectId: 's',
          topicId: 't1',
          durationMin: 60,
          revision: false,
        },
        {
          date: '2027-01-05',
          subjectId: 's',
          topicId: 't2',
          durationMin: 30,
          revision: true,
        },
      ],
      {
        subject: new Map([['s', 'Physics']]),
        topic: new Map([
          ['t1', 'Kinematics'],
          ['t2', 'Optics'],
        ]),
      },
    );
    expect(rows[0]).toMatchObject({
      title: 'Study: Physics · Kinematics',
      scheduledAt: new Date('2027-01-05T00:30:00.000Z'), // 06:00 IST
      durationMin: 60,
      relatedType: 'TOPIC',
      relatedId: 't1',
    });
    expect(rows[1].title).toBe('Revise: Physics · Optics');
    expect(rows[1].scheduledAt).toEqual(new Date('2027-01-05T01:30:00.000Z'));
  });
});

describe('weak chapters', () => {
  it('counts low accuracy or three open mistakes, for this learner only', async () => {
    const prisma = makePrisma();
    prisma.userTopicProgress.findMany.mockResolvedValue([
      { topicId: 'low', questionsAttempted: 10, correctCount: 2 },
      { topicId: 'fine', questionsAttempted: 10, correctCount: 9 },
    ] as never);
    const card = (topicId: string) => ({ question: { topicId } });
    prisma.mistakeCard.findMany.mockResolvedValue([
      card('three'),
      card('three'),
      card('three'),
      card('one'),
    ] as never);
    const service = new StudyPlanService(prisma as never);
    const weak = await (
      service as unknown as {
        weakTopicIds(u: string, t: string[]): Promise<Set<string>>;
      }
    ).weakTopicIds('u1', ['low', 'fine', 'three', 'one']);
    expect([...weak].sort()).toEqual(['low', 'three']);
    expect(prisma.mistakeCard.findMany.mock.calls[0]).toMatchObject([
      { where: { userId: 'u1', resolvedAt: null } },
    ]);
  });
});
