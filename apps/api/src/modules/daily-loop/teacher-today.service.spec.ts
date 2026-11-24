import { ConflictException, NotFoundException } from '@nestjs/common';
import { OrganizationMemberRole } from '@prisma/client';
import type { TenantContext } from '../organizations/tenant.service';
import { TeacherTodayService } from './teacher-today.service';
import { nudgeKey, parseTaskId } from './nudge';

const ORG = '11111111-1111-1111-1111-111111111111';
const B1 = 'b1000000-0000-0000-0000-000000000001';
const B2 = 'b2000000-0000-0000-0000-000000000002';
const B3 = 'b3000000-0000-0000-0000-000000000003';
const A1 = 'a1000000-0000-0000-0000-000000000001';
const H1 = 'c1000000-0000-0000-0000-000000000001';
const NOW = new Date('2026-11-22T06:30:00.000Z'); // 12:00 IST
const QUIET = new Date('2026-11-22T17:00:00.000Z'); // 22:30 IST
const IN_1H = new Date(NOW.getTime() + 3_600_000);

const BATCHES = [
  {
    id: B1,
    name: 'Class 10 A',
    branchId: 'br1',
    organizationId: ORG,
    deletedAt: null,
  },
  {
    id: B2,
    name: 'Class 10 B',
    branchId: 'br1',
    organizationId: ORG,
    deletedAt: null,
  },
  {
    id: B3,
    name: 'Class 9',
    branchId: 'br2',
    organizationId: ORG,
    deletedAt: null,
  },
];

/** Evaluates the simple where shapes the service builds, so scope is tested for real. */
function matches(row: any, where: any): boolean {
  return Object.entries(where ?? {}).every(([k, v]: [string, any]) => {
    if (k === 'AND') return (v as any[]).every((w) => matches(row, w));
    if (v && typeof v === 'object' && 'in' in v) return v.in.includes(row[k]);
    return row[k] === v;
  });
}

const tenant = (over: Partial<TenantContext> = {}): TenantContext => ({
  organizationId: ORG,
  userId: 'teacher-user',
  membershipId: 'm1',
  role: OrganizationMemberRole.TEACHER,
  permissions: ['assessment.read', 'assessment.update'],
  scope: { kind: 'BATCH', branchIds: [], batchIds: [B1] },
  ...over,
});

type Attempt = {
  userId: string;
  scheduledAssessmentId: string;
  status: string;
  score: number | null;
  maxScore: number | null;
  submittedAt: Date | null;
};
const attempt = (
  userId: string,
  status: string,
  score: number | null,
  submittedAt: string | null,
): Attempt => ({
  userId,
  scheduledAssessmentId: A1,
  status,
  score,
  maxScore: 100,
  submittedAt: submittedAt ? new Date(submittedAt) : null,
});

function build(
  o: {
    attempts?: Attempt[];
    submissions?: Array<{
      assignmentId?: string;
      studentProfileId: string;
      status: string;
      marksAwarded?: number | null;
    }>;
    nudged?: string[];
  } = {},
) {
  const committed: string[] = [];
  let lock: Promise<void> = Promise.resolve();
  const enrollments = ['s1', 's2', 's3'].map((s, i) => ({
    batchId: B1,
    studentProfileId: s,
    student: { userId: `u${i + 1}`, user: { displayName: `Student ${i + 1}` } },
  }));
  const assessment = { id: A1, batchId: B1, title: 'Unit test', endsAt: IN_1H };
  const prisma: any = {
    batch: {
      findMany: jest.fn(async ({ where }: any) =>
        BATCHES.filter((b) => matches(b, where)),
      ),
      findFirst: jest.fn(
        async ({ where }: any) =>
          BATCHES.find((b) => matches(b, where)) ?? null,
      ),
    },
    batchEnrollment: {
      findMany: jest.fn(async ({ where }: any) =>
        enrollments.filter((e) => where.batchId.in.includes(e.batchId)),
      ),
    },
    scheduledAssessment: {
      findMany: jest.fn(async () => [assessment]),
      findFirst: jest.fn(async ({ where }: any) => {
        if (where.id !== A1) return null;
        if (where.organizationId !== ORG || where.deletedAt !== null)
          return null;
        if (!where.status.in.includes('LIVE')) return null;
        if (where.endsAt.gte.getTime() > assessment.endsAt.getTime())
          return null;
        if (where.startsAt.lt.getTime() <= NOW.getTime() - 86_400_000)
          return null;
        const b = BATCHES.find((x) => x.id === B1)!;
        return matches(b, { AND: where.batch.AND }) ? assessment : null;
      }),
    },
    assignment: {
      findMany: jest.fn(async () => [
        {
          id: H1,
          batchId: B1,
          title: 'Worksheet',
          dueAt: IN_1H,
          maxMarks: 100,
        },
      ]),
      findFirst: jest.fn(async ({ where }: any) => {
        if (where.id !== H1 || where.organizationId !== ORG) return null;
        if (where.dueAt.lt.getTime() <= IN_1H.getTime()) return null;
        if (where.dueAt.gte.getTime() > IN_1H.getTime()) return null;
        return { batchId: B1, title: 'Worksheet', dueAt: IN_1H, maxMarks: 100 };
      }),
    },
    attempt: { findMany: jest.fn(async () => o.attempts ?? []) },
    assignmentSubmission: {
      findMany: jest.fn(async () =>
        (o.submissions ?? []).map((s) => ({ assignmentId: H1, ...s })),
      ),
    },
    notification: {
      findMany: jest.fn(async () =>
        [...(o.nudged ?? []), ...committed].map((key) => ({
          data: { nudgeKey: key },
        })),
      ),
    },
    // Serialises transactions like the advisory lock; rows are visible only once committed.
    $transaction: jest.fn(async (fn: any) => {
      const run = lock.then(async () => {
        const pending: string[] = [];
        const tx = {
          $executeRaw: jest.fn().mockResolvedValue(1),
          notification: {
            findMany: prisma.notification.findMany,
            pending,
          },
        };
        const out = await fn(tx);
        committed.push(...pending);
        return out;
      });
      lock = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    }),
  };
  const notifications: any = {
    createNotificationRows: jest.fn(async (tx: any, p: any) => {
      tx.notification.pending.push(p.data.nudgeKey);
      return { userIds: p.userIds, title: p.title, body: p.body, data: p.data };
    }),
    pushForRows: jest.fn().mockResolvedValue(undefined),
  };
  return {
    prisma,
    notifications,
    service: new TeacherTodayService(prisma, notifications),
  };
}

describe('task id + nudge key', () => {
  it('parses TEST: and HOMEWORK: ids and rejects others', () => {
    expect(parseTaskId(`TEST:${A1}`)).toEqual({ kind: 'TEST', id: A1 });
    expect(parseTaskId(`HOMEWORK:${H1}`)).toEqual({ kind: 'HOMEWORK', id: H1 });
    expect(parseTaskId('PLANNER:x')).toBeNull();
    expect(parseTaskId('nope')).toBeNull();
  });

  it('keys by IST day', () => {
    expect(nudgeKey(`TEST:${A1}`, 's1', NOW)).toBe(
      `nudge:TEST:${A1}:s1:2026-11-22`,
    );
    // 19:00Z on the 22nd is already the 23rd in IST
    expect(
      nudgeKey(`TEST:${A1}`, 's1', new Date('2026-11-22T19:00:00.000Z')),
    ).toBe(`nudge:TEST:${A1}:s1:2026-11-23`);
  });
});

const taskOf = (res: any, student: string, taskId: string) =>
  res.students
    .find((x: any) => x.studentProfileId === student)
    .tasks.find((t: any) => t.taskId === taskId);

describe('TeacherTodayService.batchDetail statuses', () => {
  it('stuck uses the latest submitted attempt below 40%', async () => {
    const { service } = build({
      attempts: [
        attempt('u1', 'SUBMITTED', 90, '2026-11-22T03:00:00.000Z'),
        attempt('u1', 'SUBMITTED', 30, '2026-11-22T05:00:00.000Z'),
        attempt('u2', 'IN_PROGRESS', null, null),
      ],
    });
    const res = await service.batchDetail(ORG, B1, tenant(), NOW);
    expect(taskOf(res, 's1', `TEST:${A1}`)).toEqual({
      taskId: `TEST:${A1}`,
      status: 'STUCK',
      scorePct: 30,
    });
    expect(taskOf(res, 's2', `TEST:${A1}`)).toEqual({
      taskId: `TEST:${A1}`,
      status: 'IN_PROGRESS',
      scorePct: null,
    });
    expect(taskOf(res, 's3', `TEST:${A1}`)).toEqual({
      taskId: `TEST:${A1}`,
      status: 'NOT_STARTED',
      scorePct: null,
    });
  });

  it('a later good attempt clears stuck and the score rounds to 1 decimal', async () => {
    const { service } = build({
      attempts: [
        attempt('u1', 'SUBMITTED', 10, '2026-11-22T03:00:00.000Z'),
        {
          ...attempt('u1', 'AUTO_SUBMITTED', 2, '2026-11-22T05:00:00.000Z'),
          maxScore: 3,
        },
      ],
    });
    const res = await service.batchDetail(ORG, B1, tenant(), NOW);
    expect(taskOf(res, 's1', `TEST:${A1}`)).toEqual({
      taskId: `TEST:${A1}`,
      status: 'DONE',
      scorePct: 66.7,
    });
  });

  it('homework is never STUCK, even with a low graded mark', async () => {
    const { service } = build({
      submissions: [
        { studentProfileId: 's1', status: 'GRADED', marksAwarded: 5 },
      ],
    });
    const res = await service.batchDetail(ORG, B1, tenant(), NOW);
    expect(taskOf(res, 's1', `HOMEWORK:${H1}`).status).toBe('DONE');
    expect(taskOf(res, 's2', `HOMEWORK:${H1}`).status).toBe('NOT_STARTED');
    const all = res.students
      .flatMap((s) => s.tasks)
      .filter((t) => t.taskId.startsWith('HOMEWORK'));
    expect(all.every((t) => t.status !== 'STUCK')).toBe(true);
  });

  it('overdue when the window is over with no submission', async () => {
    const { service } = build();
    const later = new Date(IN_1H.getTime() + 60_000);
    const res = await service.batchDetail(ORG, B1, tenant(), later);
    expect(res.students[0].tasks.map((t) => t.status)).toEqual([
      'OVERDUE',
      'OVERDUE',
    ]);
  });
});

describe('TeacherTodayService.overview', () => {
  it('counts finished (incl. stuck), notStarted and stuck per task', async () => {
    const { service } = build({
      attempts: [
        attempt('u1', 'SUBMITTED', 30, '2026-11-22T05:00:00.000Z'),
        attempt('u2', 'IN_PROGRESS', null, null),
      ],
      submissions: [{ studentProfileId: 's2', status: 'SUBMITTED' }],
    });
    const res = await service.overview(ORG, tenant(), NOW);
    expect(res.batches).toHaveLength(1);
    const [test, hw] = res.batches[0].tasks;
    expect(test).toMatchObject({
      id: `TEST:${A1}`,
      kind: 'TEST',
      finished: 1,
      notStarted: 1,
      stuck: 1,
    });
    expect(hw).toMatchObject({
      id: `HOMEWORK:${H1}`,
      kind: 'HOMEWORK',
      finished: 1,
      notStarted: 2,
      stuck: 0,
    });
  });
});

describe('teacher scope reaches the where clause', () => {
  it('BATCH-scope teacher sees only assigned batches', async () => {
    const { service } = build();
    const res = await service.overview(ORG, tenant(), NOW);
    expect(res.batches.map((b) => b.id)).toEqual([B1]);
    await expect(
      service.batchDetail(ORG, B2, tenant(), NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('BRANCH-scope staff sees batches of their branch only', async () => {
    const t = tenant({
      role: OrganizationMemberRole.STAFF,
      scope: { kind: 'BRANCH', branchIds: ['br1'], batchIds: [] },
    });
    const { service } = build();
    const res = await service.overview(ORG, t, NOW);
    expect(res.batches.map((b) => b.id).sort()).toEqual([B1, B2].sort());
    await expect(service.batchDetail(ORG, B3, t, NOW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('admin sees every org batch', async () => {
    const t = tenant({
      role: OrganizationMemberRole.ADMIN,
      scope: { kind: 'ORG', branchIds: [], batchIds: [] },
    });
    const { service } = build();
    expect((await service.overview(ORG, t, NOW)).batches).toHaveLength(3);
  });

  it('a student (SELF scope) sees nothing', async () => {
    const t = tenant({
      role: OrganizationMemberRole.STUDENT,
      scope: { kind: 'SELF', branchIds: [], batchIds: [] },
    });
    const { service } = build();
    expect((await service.overview(ORG, t, NOW)).batches).toEqual([]);
  });
});

describe('TeacherTodayService.nudge', () => {
  it('sends to unfinished students, one dedupe-keyed row each, skipping finished', async () => {
    const { service, notifications } = build({
      attempts: [attempt('u1', 'SUBMITTED', 80, '2026-11-22T05:00:00.000Z')],
    });
    const res = await service.nudge(
      ORG,
      { taskId: `TEST:${A1}` },
      tenant(),
      NOW,
    );
    expect(res).toEqual({ sent: 2, skipped: 0 });
    const calls = notifications.createNotificationRows.mock.calls.map(
      (c: any) => c[1],
    );
    expect(calls.map((c: any) => c.userIds)).toEqual([['u2'], ['u3']]);
    expect(calls[0].organizationId).toBe(ORG);
    expect(calls[0].data.nudgeKey).toBe(nudgeKey(`TEST:${A1}`, 's2', NOW));
  });

  it('stores English and Malayalam text and routes the tap to /home', async () => {
    const { service, notifications } = build();
    await service.nudge(
      ORG,
      { taskId: `TEST:${A1}`, studentProfileIds: ['s1'] },
      tenant(),
      NOW,
    );
    const p = notifications.createNotificationRows.mock.calls[0][1];
    expect(p.title).toEqual({ en: 'Unit test', ml: 'ഓർമ്മപ്പെടുത്തൽ' });
    expect(p.body).toEqual({
      en: 'Your teacher is waiting for you to take this test.',
      ml: 'Unit test പൂർത്തിയാക്കാൻ ടീച്ചർ ആവശ്യപ്പെടുന്നു',
    });
    expect(p.data.route).toBe('/home');
  });

  it('second nudge the same day is skipped', async () => {
    const { service, notifications } = build({
      nudged: [
        nudgeKey(`TEST:${A1}`, 's2', NOW),
        nudgeKey(`TEST:${A1}`, 's3', NOW),
      ],
    });
    const res = await service.nudge(
      ORG,
      { taskId: `TEST:${A1}`, studentProfileIds: ['s2', 's3'] },
      tenant(),
      NOW,
    );
    expect(res).toEqual({ sent: 0, skipped: 2 });
    expect(notifications.createNotificationRows).not.toHaveBeenCalled();
  });

  it('explicit ids outside the batch are skipped, not nudged', async () => {
    const { service, notifications } = build();
    const res = await service.nudge(
      ORG,
      { taskId: `TEST:${A1}`, studentProfileIds: ['s1', 'stranger'] },
      tenant(),
      NOW,
    );
    expect(res).toEqual({ sent: 1, skipped: 1 });
    expect(
      notifications.createNotificationRows.mock.calls[0][1].userIds,
    ).toEqual(['u1']);
  });

  it('at 22:30 IST -> 409 QUIET_HOURS and nothing is sent', async () => {
    const { service, notifications } = build();
    const err: any = await service
      .nudge(ORG, { taskId: `TEST:${A1}` }, tenant(), QUIET)
      .catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse()).toMatchObject({ code: 'QUIET_HOURS' });
    expect(notifications.createNotificationRows).not.toHaveBeenCalled();
  });

  it('a task in a batch outside scope, or a malformed id -> 404', async () => {
    const { service } = build();
    const out = tenant({
      scope: { kind: 'BATCH', branchIds: [], batchIds: [B2] },
    });
    await expect(
      service.nudge(ORG, { taskId: `TEST:${A1}` }, out, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.nudge(ORG, { taskId: 'garbage' }, tenant(), NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('two concurrent nudges send once; the second reports skipped', async () => {
    const { service, notifications } = build();
    const task = { taskId: `TEST:${A1}` };
    const [a, b] = await Promise.all([
      service.nudge(ORG, task, tenant(), NOW),
      service.nudge(ORG, task, tenant(), NOW),
    ]);
    expect([a, b]).toEqual(
      expect.arrayContaining([
        { sent: 3, skipped: 0 },
        { sent: 0, skipped: 3 },
      ]),
    );
    expect(notifications.createNotificationRows).toHaveBeenCalledTimes(3);
    expect(notifications.pushForRows).toHaveBeenCalledTimes(3);
  });

  it('looks up today dedupe rows scoped by org, entity, key path and day', async () => {
    const { service, prisma } = build();
    const taskId = `TEST:${A1}`;
    await service.nudge(ORG, { taskId }, tenant(), NOW);
    const where = prisma.notification.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({
      organizationId: ORG,
      relatedEntityType: 'DailyNudge',
      relatedEntityId: taskId,
      createdAt: { gte: new Date('2026-11-21T18:30:00.000Z') },
    });
    expect(where.OR[0]).toEqual({
      data: { path: ['nudgeKey'], equals: nudgeKey(taskId, 's1', NOW) },
    });
  });

  it('only today tasks in an active state can be nudged', async () => {
    const { service, prisma } = build();
    await service.nudge(ORG, { taskId: `TEST:${A1}` }, tenant(), NOW);
    const where = prisma.scheduledAssessment.findFirst.mock.calls[0][0].where;
    expect(where.status.in).toEqual(['SCHEDULED', 'LIVE', 'COMPLETED']);
    const later = new Date(IN_1H.getTime() + 3 * 86_400_000);
    await expect(
      service.nudge(ORG, { taskId: `TEST:${A1}` }, tenant(), later),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a task id from another organization -> 404', async () => {
    const other = '99999999-9999-9999-9999-999999999999';
    const { service } = build();
    await expect(
      service.nudge(
        other,
        { taskId: `TEST:${A1}` },
        tenant({ organizationId: other }),
        NOW,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('homework due long ago is not nudgeable', async () => {
    const { service } = build();
    const later = new Date(IN_1H.getTime() + 10 * 86_400_000);
    await expect(
      service.nudge(ORG, { taskId: `HOMEWORK:${H1}` }, tenant(), later),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
