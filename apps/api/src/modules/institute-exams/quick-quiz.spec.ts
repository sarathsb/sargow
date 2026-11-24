import {
  BadRequestException,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import { pickQuestions } from './quick-quiz';
import { QuickQuizService } from './quick-quiz.service';
import type { TenantContext } from '../organizations/tenant.service';

const ORG = '11111111-1111-1111-1111-111111111111';
const BATCH = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const TOPIC = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const NOW = new Date('2026-11-22T04:30:00.000Z');
const DAY = 86_400_000;

const ids = (n: number) => Array.from({ length: n }, (_, i) => `q${i + 1}`);
const dueIn = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

describe('pickQuestions', () => {
  it('prefers unseen then tops up with seen', () => {
    const seen = new Set(['q1', 'q2', 'q3', 'q4', 'q5', 'q6']);
    const picked = pickQuestions(ids(8), seen, 5, () => 0.5);
    expect(picked).toHaveLength(5);
    expect(picked).toEqual(expect.arrayContaining(['q7', 'q8']));
    expect(new Set(picked).size).toBe(5);
    expect(picked.filter((p) => seen.has(p))).toHaveLength(3);
  });

  it('uses only unseen when enough exist', () => {
    const picked = pickQuestions(ids(10), new Set(['q1', 'q2']), 5, () => 0.1);
    expect(picked.some((p) => p === 'q1' || p === 'q2')).toBe(false);
  });

  it('returns all candidates when fewer than n', () => {
    expect(pickQuestions(ids(3), new Set(), 10)).toHaveLength(3);
  });
});

const tenant = (): TenantContext => ({
  organizationId: ORG,
  userId: 'teacher-1',
  membershipId: 'm1',
  role: OrganizationMemberRole.TEACHER,
  permissions: ['assessment.create'],
  scope: { kind: 'BATCH', branchIds: [], batchIds: [BATCH] },
});

function build(
  o: {
    candidates?: string[];
    seen?: string[];
    batch?: unknown;
    topic?: unknown;
    notifyFails?: boolean;
    now?: Date;
  } = {},
) {
  const created: { quiz?: any; assessment?: any } = {};
  const tx: any = {
    quiz: {
      create: jest.fn().mockImplementation(({ data }: any) => {
        created.quiz = data;
        return Promise.resolve({ id: 'quiz-1' });
      }),
    },
    scheduledAssessment: {
      create: jest.fn().mockImplementation(({ data }: any) => {
        created.assessment = data;
        return Promise.resolve({ id: 'sa-1' });
      }),
    },
  };
  const prisma: any = {
    batch: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          o.batch === undefined ? { id: BATCH, courseId: 'course-1' } : o.batch,
        ),
    },
    topic: {
      findFirst: jest.fn().mockResolvedValue(
        o.topic === undefined
          ? {
              id: TOPIC,
              name: { en: 'Fractions' },
              subjectId: 's1',
              subject: { id: 's1', examId: 'e1' },
            }
          : o.topic,
      ),
    },
    question: {
      findMany: jest
        .fn()
        .mockResolvedValue((o.candidates ?? ids(12)).map((id) => ({ id }))),
    },
    quizQuestion: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          (o.seen ?? []).map((questionId) => ({ questionId })),
        ),
    },
    staffProfile: { findFirst: jest.fn().mockResolvedValue({ id: 'staff-1' }) },
    batchEnrollment: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { student: { userId: 'u1' } },
          { student: { userId: 'u2' } },
        ]),
    },
    $transaction: jest.fn().mockImplementation((fn: any) => fn(tx)),
  };
  const notifications: any = {
    notifyUsers: o.notifyFails
      ? jest.fn().mockRejectedValue(new Error('fcm down'))
      : jest.fn().mockResolvedValue({ created: 2 }),
  };
  const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new QuickQuizService(
    prisma,
    audit,
    notifications,
    () => o.now ?? NOW,
  );
  return { service, prisma, tx, created, notifications };
}

const run = (
  service: QuickQuizService,
  dto: { questionCount?: number; dueAt?: string } = {},
) =>
  service.create(
    ORG,
    { batchId: BATCH, topicId: TOPIC, dueAt: dueIn(DAY), ...dto },
    'teacher-1',
    tenant(),
  );

describe('QuickQuizService.create', () => {
  it('uses only PUBLISHED questions of the topic', async () => {
    const { service, prisma } = build();
    await run(service);
    expect(prisma.question.findMany.mock.calls[0][0].where).toMatchObject({
      topicId: TOPIC,
      status: 'PUBLISHED',
      deletedAt: null,
    });
    expect(prisma.topic.findFirst.mock.calls[0][0].where).toMatchObject({
      id: TOPIC,
      status: 'PUBLISHED',
    });
  });

  it('fewer than 5 published questions -> 422 with exact message', async () => {
    const { service, tx } = build({ candidates: ids(4) });
    const p = run(service);
    await expect(p).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(p).rejects.toThrow(
      'Not enough published questions in this chapter',
    );
    expect(tx.quiz.create).not.toHaveBeenCalled();
  });

  it('creates ScheduledAssessment starting now ending dueAt for that batch', async () => {
    const { service, created } = build();
    const due = dueIn(2 * DAY);
    const res = await run(service, { dueAt: due });
    expect(res).toEqual({
      scheduledAssessmentId: 'sa-1',
      quizId: 'quiz-1',
      questionCount: 10,
    });
    expect(created.assessment).toMatchObject({
      organizationId: ORG,
      batchId: BATCH,
      courseId: 'course-1',
      quizId: 'quiz-1',
      startsAt: NOW,
      endsAt: new Date(due),
      status: 'LIVE',
      createdByUserId: 'teacher-1',
      durationSec: 600,
    });
    expect(created.quiz).toMatchObject({
      organizationId: ORG,
      status: 'PUBLISHED',
      quizType: 'INSTITUTE',
      totalMarks: 10,
      topicId: TOPIC,
    });
    expect(created.quiz.title).toEqual({ en: 'Quick quiz: Fractions' });
    expect(created.quiz.questions.create).toHaveLength(10);
    expect(created.quiz.questions.create[0]).toMatchObject({ marks: 1 });
  });

  it('honours questionCount and avoids recently seen ids of the same batch', async () => {
    const { service, created, prisma } = build({
      candidates: ids(12),
      seen: ['q1', 'q2'],
    });
    const res = await run(service, { questionCount: 8 });
    expect(res.questionCount).toBe(8);
    const used = created.quiz.questions.create.map((q: any) => q.questionId);
    expect(used).not.toContain('q1');
    expect(used).not.toContain('q2');
    const seenWhere = JSON.stringify(
      prisma.quizQuestion.findMany.mock.calls[0][0].where,
    );
    expect(seenWhere).toContain(BATCH);
    expect(seenWhere).toContain(ORG);
  });

  it('pushes enrolled students and survives a notify failure', async () => {
    const ok = build();
    await run(ok.service);
    expect(ok.notifications.notifyUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        userIds: ['u1', 'u2'],
        relatedEntityType: 'ScheduledAssessment',
        relatedEntityId: 'sa-1',
      }),
    );

    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const bad = build({ notifyFails: true });
    await expect(run(bad.service)).resolves.toMatchObject({
      scheduledAssessmentId: 'sa-1',
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('skips the push during quiet hours but still creates the quiz', async () => {
    const quiet = new Date('2026-11-22T17:00:00.000Z'); // 22:30 IST
    const { service, notifications } = build({ now: quiet });
    const res = await service.create(
      ORG,
      {
        batchId: BATCH,
        topicId: TOPIC,
        dueAt: new Date(quiet.getTime() + DAY).toISOString(),
      },
      'teacher-1',
      tenant(),
    );
    expect(res.scheduledAssessmentId).toBe('sa-1');
    expect(notifications.notifyUsers).not.toHaveBeenCalled();
  });

  it('rejects dueAt in the past or more than 14 days ahead (400)', async () => {
    const { service } = build();
    for (const due of [dueIn(-1000), dueIn(15 * DAY)]) {
      await expect(run(service, { dueAt: due })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
  });

  it('scopes the batch lookup to the teacher and 404s when outside scope', async () => {
    const { service, prisma } = build({ batch: null });
    await expect(run(service)).rejects.toMatchObject({ status: 404 });
    const where = prisma.batch.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({
      organizationId: ORG,
      deletedAt: null,
    });
    expect(JSON.stringify(where)).toContain(`{"id":"${BATCH}"}`);
    expect(JSON.stringify(where)).toContain(`"in":["${BATCH}"]`);
  });
});

/** Minimal Prisma where-matcher for batch rows: AND, equality, null, { not }, { in }. */
function batchMatches(row: any, where: any): boolean {
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (key === 'AND') return cond.every((w: any) => batchMatches(row, w));
    if (cond === null) return row[key] == null;
    if (typeof cond === 'object') {
      if ('not' in cond) return row[key] !== cond.not;
      if ('in' in cond) return cond.in.includes(row[key]);
    }
    return row[key] === cond;
  });
}

describe('QuickQuizService.create push', () => {
  it('routes the push tap to /home', async () => {
    const { service, notifications } = build();
    await run(service);
    expect(notifications.notifyUsers.mock.calls[0][0].data).toMatchObject({
      type: 'quick_quiz',
      route: '/home',
    });
  });
});

describe('QuickQuizService.create batch filter', () => {
  const OTHER = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const ARCHIVED = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  const rows = [
    { id: BATCH, branchId: 'br-1', status: 'ACTIVE' },
    { id: OTHER, branchId: 'br-2', status: 'ACTIVE' },
    { id: ARCHIVED, branchId: 'br-1', status: 'ARCHIVED' },
  ].map((b) => ({
    ...b,
    organizationId: ORG,
    deletedAt: null,
    courseId: 'course-1',
  }));
  const branchTenant: TenantContext = {
    ...tenant(),
    role: OrganizationMemberRole.TEACHER,
    scope: { kind: 'BRANCH', branchIds: ['br-1'], batchIds: [] },
  };
  const create = (batchId: string, t: TenantContext) => {
    const { service, prisma } = build();
    prisma.batch.findFirst.mockImplementation(
      async ({ where }: any) =>
        rows.find((r) => batchMatches(r, where)) ?? null,
    );
    return service.create(
      ORG,
      { batchId, topicId: TOPIC, dueAt: dueIn(DAY) },
      'teacher-1',
      t,
    );
  };

  it('BRANCH scope: own-branch batch works, another branch is a 404', async () => {
    await expect(create(BATCH, branchTenant)).resolves.toMatchObject({
      scheduledAssessmentId: 'sa-1',
    });
    await expect(create(OTHER, branchTenant)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('an archived batch is a 404 even inside scope', async () => {
    await expect(create(ARCHIVED, branchTenant)).rejects.toMatchObject({
      status: 404,
    });
  });
});
