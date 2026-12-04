import { TodayService } from './today.service';

// 2026-11-22 10:00 IST
const NOW = new Date('2026-11-22T04:30:00.000Z');
const HOUR = 3_600_000;

type Opts = {
  enrollments?: any[];
  assessments?: any[];
  attempts?: any[];
  assignments?: any[];
  planner?: any[];
  logs?: any[];
  streak?: any;
  prefs?: any;
  topic?: any;
  quiz?: any;
};

function build(o: Opts = {}) {
  const prisma: any = {
    batchEnrollment: {
      findMany: jest.fn().mockResolvedValue(o.enrollments ?? []),
    },
    scheduledAssessment: {
      findMany: jest
        .fn()
        .mockImplementation(({ where }: any) =>
          Promise.resolve(
            (o.assessments ?? []).filter((a) =>
              where.batchId.in.includes(a.batchId),
            ),
          ),
        ),
    },
    attempt: { findMany: jest.fn().mockResolvedValue(o.attempts ?? []) },
    assignment: {
      findMany: jest.fn().mockImplementation(({ where, take }: any) => {
        const all = o.assignments ?? [];
        const due = where.dueAt;
        const hit = all.filter(
          (a) =>
            (!due.gte || a.dueAt >= due.gte) &&
            (!due.lt || a.dueAt < due.lt) &&
            (!where.submissions || a.submissions.length === 0),
        );
        const sorted = hit.sort((a, b) =>
          take
            ? b.dueAt.getTime() - a.dueAt.getTime()
            : a.dueAt.getTime() - b.dueAt.getTime(),
        );
        return Promise.resolve(take ? sorted.slice(0, take) : sorted);
      }),
    },
    plannerItem: { findMany: jest.fn().mockResolvedValue(o.planner ?? []) },
    dailyStudyLog: {
      findMany: jest.fn().mockResolvedValue(o.logs ?? []),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    userStreak: { findUnique: jest.fn().mockResolvedValue(o.streak ?? null) },
    userPreference: {
      findUnique: jest.fn().mockResolvedValue(o.prefs ?? null),
    },
    topic: {
      findFirst: jest.fn().mockResolvedValue(o.topic ?? null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    quiz: { findFirst: jest.fn().mockResolvedValue(o.quiz ?? null) },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  return { prisma, service: new TodayService(prisma) };
}

const enrollment = (
  batchId = 'b1',
  orgId = 'o1',
  examId: string | null = null,
) => ({
  organizationId: orgId,
  batchId,
  batch: { course: { examId } },
});

const assessment = (over: any = {}) => ({
  id: 'a1',
  organizationId: 'o1',
  batchId: 'b1',
  title: 'Unit test',
  status: 'LIVE',
  startsAt: new Date(NOW.getTime() - HOUR),
  endsAt: new Date(NOW.getTime() + HOUR),
  ...over,
});

describe('TodayService.forStudent', () => {
  it('lists live scheduled assessment for enrolled batch only', async () => {
    const { prisma, service } = build({
      enrollments: [enrollment('b1')],
      assessments: [assessment(), assessment({ id: 'a2', batchId: 'other' })],
    });
    const r = await service.forStudent('u1', NOW);
    const tests = r.tasks.filter((t) => t.kind === 'TEST');
    expect(tests.map((t) => t.id)).toEqual(['a1']);
    expect(tests[0]).toMatchObject({
      status: 'TODO',
      route: '/institute/exams',
      orgId: 'o1',
    });
    expect(
      prisma.scheduledAssessment.findMany.mock.calls[0][0].where.batchId,
    ).toEqual({ in: ['b1'] });
  });

  it('marks tests done, in progress or overdue from attempts and window', async () => {
    const { service } = build({
      enrollments: [enrollment('b1')],
      assessments: [
        assessment({ id: 'done' }),
        assessment({ id: 'prog' }),
        assessment({ id: 'late', endsAt: new Date(NOW.getTime() - 60_000) }),
      ],
      attempts: [
        { scheduledAssessmentId: 'done', status: 'SUBMITTED' },
        { scheduledAssessmentId: 'prog', status: 'IN_PROGRESS' },
      ],
    });
    const r = await service.forStudent('u1', NOW);
    const by = Object.fromEntries(r.tasks.map((t) => [t.id, t.status]));
    expect(by).toMatchObject({
      done: 'DONE',
      prog: 'IN_PROGRESS',
      late: 'OVERDUE',
    });
  });

  it('homework due yesterday unsubmitted is OVERDUE', async () => {
    const { service } = build({
      enrollments: [enrollment('b1')],
      assignments: [
        {
          id: 'h1',
          organizationId: 'o1',
          title: 'Worksheet',
          dueAt: new Date(NOW.getTime() - 24 * HOUR),
          submissions: [],
        },
        {
          id: 'h2',
          organizationId: 'o1',
          title: 'Essay',
          dueAt: new Date(NOW.getTime() + 2 * HOUR),
          submissions: [{ status: 'SUBMITTED' }],
        },
      ],
    });
    const r = await service.forStudent('u1', NOW);
    const hw = Object.fromEntries(
      r.tasks.filter((t) => t.kind === 'HOMEWORK').map((t) => [t.id, t]),
    );
    expect(hw.h1.status).toBe('OVERDUE');
    expect(hw.h2.status).toBe('DONE');
    expect(hw.h1).toMatchObject({ route: '/institute', orgId: 'o1' });
  });

  it('keeps today homework, caps overdue at 20 within the last 7 days', async () => {
    const hw = (id: string, dueAt: Date) => ({
      id,
      organizationId: 'o1',
      title: id,
      dueAt,
      submissions: [],
    });
    const overdue = Array.from({ length: 25 }, (_, i) =>
      hw('old' + i, new Date(NOW.getTime() - 24 * HOUR - i * HOUR)),
    );
    const tooOld = hw('ancient', new Date(NOW.getTime() - 10 * 24 * HOUR));
    const today = hw('today', new Date(NOW.getTime() + 2 * HOUR));
    const { service } = build({
      enrollments: [enrollment('b1')],
      assignments: [...overdue, tooOld, today],
    });
    const r = await service.forStudent('u1', NOW);
    const ids = r.tasks.filter((t) => t.kind === 'HOMEWORK').map((t) => t.id);
    expect(ids).toContain('today');
    expect(ids).not.toContain('ancient');
    expect(ids.filter((i) => i.startsWith('old'))).toHaveLength(20);
    expect(ids).toContain('old0');
    expect(r.log.tasksDue).toBe(21);
  });

  it('planner items map done and todo', async () => {
    const { service } = build({
      planner: [
        { id: 'p1', title: 'Revise', scheduledAt: NOW, status: 'DONE' },
        { id: 'p2', title: 'Read', scheduledAt: NOW, status: 'PENDING' },
      ],
    });
    const r = await service.forStudent('u1', NOW);
    expect(r.tasks.map((t) => [t.id, t.status, t.route])).toEqual([
      ['p1', 'DONE', '/planner'],
      ['p2', 'TODO', '/planner'],
    ]);
  });

  it('suggested task appears only when no other tasks', async () => {
    const topic = {
      id: 't1',
      name: { en: 'Fractions' },
      subject: { exam: { slug: 'class-5' } },
    };
    const none = build({
      logs: [{ topicIds: ['t1'] }],
      topic,
      quiz: { id: 'q1' },
    });
    const r = await none.service.forStudent('u1', NOW);
    expect(r.tasks).toHaveLength(1);
    expect(r.tasks[0]).toMatchObject({ kind: 'SUGGESTED', route: '/quiz/q1' });

    const withPlanner = build({
      planner: [
        { id: 'p1', title: 'Read', scheduledAt: NOW, status: 'PENDING' },
      ],
      logs: [{ topicIds: ['t1'] }],
      topic,
    });
    const r2 = await withPlanner.service.forStudent('u1', NOW);
    expect(r2.tasks.some((t) => t.kind === 'SUGGESTED')).toBe(false);
  });

  it('never suggests an institute quiz', async () => {
    const { service, prisma } = build({
      logs: [{ topicIds: ['t1'] }],
      topic: {
        id: 't1',
        name: { en: 'Light' },
        subject: { exam: { slug: 'class-8' } },
      },
    });
    await service.forStudent('u1', NOW);
    expect(
      prisma.quiz.findFirst.mock.calls[0][0].where.organizationId,
    ).toBeNull();
  });

  it('suggested falls back to the chapter route when no published quiz exists', async () => {
    const { service } = build({
      logs: [{ topicIds: ['t1'] }],
      topic: {
        id: 't1',
        name: { en: 'Fractions' },
        subject: { exam: { slug: 'class-5' } },
      },
    });
    const r = await service.forStudent('u1', NOW);
    expect(r.tasks[0].route).toBe('/chapter/class-5/t1');
  });

  it('no topic anywhere means no suggested task', async () => {
    const { service } = build();
    const r = await service.forStudent('u1', NOW);
    expect(r.tasks).toEqual([]);
  });

  it('sets tasksDue to the count of non-suggested tasks', async () => {
    const { prisma, service } = build({
      planner: [
        { id: 'p1', title: 'Read', scheduledAt: NOW, status: 'PENDING' },
      ],
    });
    const r = await service.forStudent('u1', NOW);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRaw.mock.calls[0]).toContain(1);
    expect(r.log.tasksDue).toBe(1);
  });

  it('returns an honest zero log and streak when nothing happened', async () => {
    const { service } = build();
    const r = await service.forStudent('u1', NOW);
    expect(r.date).toBe('2026-11-22');
    expect(r.streak).toBe(0);
    expect(r.log).toEqual({
      date: '2026-11-22',
      activeMinutes: 0,
      quizzesDone: 0,
      questionsAnswered: 0,
      correctCount: 0,
      tasksDue: 0,
      tasksDone: 0,
      topicIds: [],
      weakTopicIds: [],
    });
  });
});

describe('TodayService.weekFor', () => {
  it('week returns 7 entries with zeros for empty days', async () => {
    const { service } = build({
      logs: [
        {
          date: new Date('2026-11-21T00:00:00.000Z'),
          activeSeconds: 125,
          quizzesDone: 1,
          questionsAnswered: 10,
          correctCount: 7,
          tasksDue: 2,
          tasksDone: 1,
          topicIds: null,
          weakTopicIds: ['w'],
        },
      ],
    });
    const w = await service.weekFor('u1', NOW);
    expect(w.map((d) => d.date)).toEqual([
      '2026-11-16',
      '2026-11-17',
      '2026-11-18',
      '2026-11-19',
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
    ]);
    expect(w[5]).toMatchObject({
      activeMinutes: 2,
      correctCount: 7,
      topicIds: [],
      weakTopicIds: ['w'],
    });
    expect(w[0]).toMatchObject({
      activeMinutes: 0,
      quizzesDone: 0,
      tasksDue: 0,
    });
    expect(w[6].questionsAnswered).toBe(0);
  });
});

describe('TodayService.forChild', () => {
  it('returns child, pending homework and weak topics without writing the log', async () => {
    const { prisma, service } = build({
      enrollments: [enrollment('b1')],
      assignments: [
        {
          id: 'h1',
          organizationId: 'o1',
          title: 'Worksheet',
          dueAt: new Date(NOW.getTime() - 24 * HOUR),
          submissions: [],
        },
      ],
    });
    prisma.user = {
      findUnique: jest.fn().mockResolvedValue({ displayName: 'Anu' }),
    };
    prisma.dailyStudyLog.findUnique.mockResolvedValue({
      activeSeconds: 0,
      quizzesDone: 0,
      questionsAnswered: 0,
      correctCount: 0,
      tasksDue: 0,
      tasksDone: 0,
      topicIds: [],
      weakTopicIds: ['w1'],
    });
    prisma.topic.findMany.mockResolvedValue([
      { id: 'w1', name: { en: 'Fractions' } },
    ]);
    const r = await service.forChild('c1', NOW);
    expect(r.child).toEqual({ studentUserId: 'c1', displayName: 'Anu' });
    expect(r.pendingHomework).toEqual([
      { id: 'h1', title: 'Worksheet', dueAt: expect.any(String), orgId: 'o1' },
    ]);
    expect(r.weakTopics).toEqual([{ id: 'w1', name: 'Fractions' }]);
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });
});
