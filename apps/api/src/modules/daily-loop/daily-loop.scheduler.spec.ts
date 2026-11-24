// @nestjs/schedule ships ESM that Jest can't load; the cron decorator isn't under test.
jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

import { DailyLoopScheduler } from './daily-loop.scheduler';

const NOW = new Date('2026-11-22T15:30:00.000Z'); // 21:00 IST, 22 Nov
const QUIET = new Date('2026-11-22T17:00:00.000Z'); // 22:30 IST
const TODAY = new Date('2026-11-22T00:00:00.000Z');
const YESTERDAY = new Date('2026-11-21T00:00:00.000Z');

type Link = {
  parentUserId: string;
  studentUserId: string;
  status: string;
  name?: string;
};
type Log = {
  id?: string;
  userId: string;
  date: Date;
  activeSeconds?: number;
  quizzesDone?: number;
  questionsAnswered?: number;
  tasksDue?: number;
  tasksDone?: number;
  closedAt?: Date | null;
};

function build(opts: {
  links: Link[];
  logs?: Log[];
  due?: Record<string, number>;
  done?: Record<string, number>;
  ml?: string[];
}) {
  const stored: any[] = [];
  const logs = (opts.logs ?? []).map((l, i) => ({
    id: `log${String(i).padStart(4, '0')}`,
    activeSeconds: 0,
    quizzesDone: 0,
    questionsAnswered: 0,
    tasksDue: 0,
    tasksDone: 0,
    closedAt: null as Date | null,
    ...l,
  }));
  const notification = {
    findMany: jest.fn(({ where }: any) =>
      Promise.resolve(
        stored.filter(
          (n) =>
            n.userIds.includes(where.userId) &&
            n.data.cardKey === where.data.equals,
        ),
      ),
    ),
  };
  const prisma: any = {
    familyLink: {
      findMany: jest.fn(({ where, distinct }: any) => {
        const rows = opts.links.filter(
          (l) =>
            l.status === where.status &&
            (!where.parentUserId?.gt ||
              l.parentUserId > where.parentUserId.gt) &&
            (!where.parentUserId?.in ||
              where.parentUserId.in.includes(l.parentUserId)),
        );
        if (distinct) {
          const ids = [...new Set(rows.map((r) => r.parentUserId))].sort();
          return Promise.resolve(ids.map((parentUserId) => ({ parentUserId })));
        }
        return Promise.resolve(
          rows.map((r) => ({
            parentUserId: r.parentUserId,
            studentUserId: r.studentUserId,
            studentUser: { displayName: r.name ?? r.studentUserId },
          })),
        );
      }),
    },
    userPreference: {
      findMany: jest.fn(() =>
        Promise.resolve(
          (opts.ml ?? []).map((userId) => ({ userId, preferMalayalam: true })),
        ),
      ),
    },
    dailyStudyLog: {
      findMany: jest.fn(({ where, take }: any) => {
        let rows = logs.filter((l) => {
          if (where.userId?.in && !where.userId.in.includes(l.userId))
            return false;
          if (where.date?.gte && l.date < where.date.gte) return false;
          if (where.date?.lte && l.date > where.date.lte) return false;
          if (
            where.date instanceof Date &&
            l.date.getTime() !== where.date.getTime()
          )
            return false;
          if (where.closedAt === null && l.closedAt !== null) return false;
          if (where.id?.gt && !(l.id > where.id.gt)) return false;
          return true;
        });
        rows = rows.sort((a, b) => (a.id < b.id ? -1 : 1));
        return Promise.resolve(take ? rows.slice(0, take) : rows);
      }),
      update: jest.fn(({ where, data }: any) => {
        const row = logs.find((l) => l.id === where.id)!;
        Object.assign(row, data);
        return Promise.resolve(row);
      }),
    },
    attempt: { findMany: jest.fn().mockResolvedValue([]) },
    assignmentSubmission: { findMany: jest.fn().mockResolvedValue([]) },
    plannerItem: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((fn: any) =>
      fn({ $executeRaw: jest.fn().mockResolvedValue(1), notification }),
    ),
  };
  const notifications: any = {
    createNotificationRows: jest.fn((_tx: any, p: any) => {
      stored.push({ ...p });
      return Promise.resolve({
        userIds: p.userIds,
        title: p.title,
        body: p.body,
        data: p.data,
      });
    }),
    pushForRows: jest.fn().mockResolvedValue({}),
  };
  const today: any = {
    taskCountsFor: jest.fn((userId: string) =>
      Promise.resolve({
        due: opts.due?.[userId] ?? 0,
        done: opts.done?.[userId] ?? 0,
      }),
    ),
  };
  return {
    prisma,
    notifications,
    today,
    logs,
    scheduler: Object.assign(
      new DailyLoopScheduler(prisma, notifications, today),
      { clock: () => NOW },
    ),
  };
}

const active = (
  parentUserId: string,
  studentUserId: string,
  name?: string,
): Link => ({ parentUserId, studentUserId, status: 'ACTIVE', name });

describe('DailyLoopScheduler.sendParentCards', () => {
  it('sends one card with the honest numbers of the day', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana')],
      logs: [{ userId: 's1', date: TODAY, activeSeconds: 2519, tasksDone: 9 }],
      due: { s1: 3 },
      done: { s1: 2 }, // the card uses the one task list, not the live counter
    });
    expect(await t.scheduler.sendParentCards(NOW)).toEqual({
      processed: 1,
      sent: 1,
    });
    const args = t.notifications.createNotificationRows.mock.calls[0][1];
    expect(args.userIds).toEqual(['p1']);
    expect(args.kind).toBe('GENERAL');
    expect(args.title).toEqual({
      en: 'Today at Sargow',
      ml: 'ഇന്ന് സർഗോവിൽ',
    });
    expect(args.body.en).toBe('Sana: 41 min, 2/3 tasks'); // 2519 s floors to 41
    expect(args.relatedEntityType).toBe('ParentCard');
    expect(args.data).toMatchObject({
      route: '/parent',
      cardKey: 'card:p1:2026-11-22',
    });
    expect(t.notifications.pushForRows).toHaveBeenCalledTimes(1);
  });

  it('skips the parent when only a dormant child is linked', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana')],
      logs: [
        {
          userId: 's1',
          date: new Date('2026-11-10T00:00:00.000Z'),
          activeSeconds: 600,
        },
      ],
    });
    expect(await t.scheduler.sendParentCards(NOW)).toEqual({
      processed: 1,
      sent: 0,
    });
    expect(t.notifications.createNotificationRows).not.toHaveBeenCalled();
  });

  it('keeps a child active this week and drops the dormant sibling', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana'), active('p1', 's2', 'Arun')],
      logs: [
        {
          userId: 's1',
          date: new Date('2026-11-18T00:00:00.000Z'),
          activeSeconds: 600,
        },
      ],
    });
    await t.scheduler.sendParentCards(NOW);
    expect(
      t.notifications.createNotificationRows.mock.calls[0][1].body.en,
    ).toBe('Sana: no study today');
  });

  it('includes a child with a task due today even without activity', async () => {
    const t = build({ links: [active('p1', 's1', 'Sana')], due: { s1: 2 } });
    await t.scheduler.sendParentCards(NOW);
    expect(
      t.notifications.createNotificationRows.mock.calls[0][1].body.en,
    ).toBe('Sana: no study today');
  });

  it('never includes a revoked child or reads a pending link', async () => {
    const t = build({
      links: [
        active('p1', 's1', 'Sana'),
        {
          parentUserId: 'p1',
          studentUserId: 's2',
          status: 'REVOKED',
          name: 'Arun',
        },
        {
          parentUserId: 'p2',
          studentUserId: 's3',
          status: 'PENDING',
          name: 'Mira',
        },
      ],
      logs: [
        { userId: 's1', date: TODAY, activeSeconds: 600 },
        { userId: 's2', date: TODAY, activeSeconds: 600 },
        { userId: 's3', date: TODAY, activeSeconds: 600 },
      ],
      due: { s2: 5, s3: 5 },
    });
    expect(await t.scheduler.sendParentCards(NOW)).toEqual({
      processed: 1,
      sent: 1,
    });
    expect(t.notifications.createNotificationRows).toHaveBeenCalledTimes(1);
    const body =
      t.notifications.createNotificationRows.mock.calls[0][1].body.en;
    expect(body).toContain('Sana');
    expect(body).not.toContain('Arun');
  });

  it('is idempotent: a second run sends nothing', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana')],
      logs: [{ userId: 's1', date: TODAY, activeSeconds: 600 }],
    });
    await t.scheduler.sendParentCards(NOW);
    expect(await t.scheduler.sendParentCards(NOW)).toEqual({
      processed: 1,
      sent: 0,
    });
    expect(t.notifications.pushForRows).toHaveBeenCalledTimes(1);
  });

  it('stores the Malayalam card next to English (push picks the parent language)', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana')],
      logs: [{ userId: 's1', date: TODAY, activeSeconds: 600 }],
      due: { s1: 1 },
      ml: ['p1'],
    });
    await t.scheduler.sendParentCards(NOW);
    const args = t.notifications.createNotificationRows.mock.calls[0][1];
    expect(args.title.ml).toBe('ഇന്ന് സർഗോവിൽ');
    expect(args.body.ml).toBe('Sana: 10 മിനിറ്റ്, 0/1 ടാസ്ക്');
  });

  it('stops mid-run when the clock turns quiet', async () => {
    const t = build({
      links: [active('p1', 's1', 'Sana'), active('p2', 's2', 'Arun')],
      due: { s1: 1, s2: 1 },
    });
    let calls = 0;
    t.scheduler.clock = () => (calls++ === 0 ? NOW : QUIET);
    expect(await t.scheduler.sendParentCards(NOW)).toEqual({
      processed: 2,
      sent: 1,
    });
    expect(t.notifications.pushForRows).toHaveBeenCalledTimes(1);
  });

  it('does nothing in quiet hours', async () => {
    const t = build({
      links: [active('p1', 's1')],
      logs: [{ userId: 's1', date: TODAY, activeSeconds: 600 }],
    });
    expect(await t.scheduler.sendParentCards(QUIET)).toEqual({
      processed: 0,
      sent: 0,
    });
    expect(t.prisma.familyLink.findMany).not.toHaveBeenCalled();
  });

  it('cron entry points do nothing when DAILY_LOOP_CRON_ENABLED is false', async () => {
    process.env.DAILY_LOOP_CRON_ENABLED = 'false';
    try {
      const t = build({ links: [active('p1', 's1')], due: { s1: 1 } });
      await t.scheduler.cronParentCards();
      await t.scheduler.cronCloseDay();
      expect(t.prisma.familyLink.findMany).not.toHaveBeenCalled();
      expect(t.prisma.dailyStudyLog.findMany).not.toHaveBeenCalled();
    } finally {
      delete process.env.DAILY_LOOP_CRON_ENABLED;
    }
  });
});

describe('DailyLoopScheduler.closeYesterday', () => {
  const nowAfterMidnight = new Date('2026-11-21T18:40:00.000Z'); // 00:10 IST, 22 Nov

  it('rewrites only tasksDue, tasksDone and closedAt of yesterday open rows', async () => {
    const t = build({
      links: [],
      logs: [
        {
          userId: 's1',
          date: YESTERDAY,
          activeSeconds: 900,
          quizzesDone: 2,
          tasksDue: 1,
          tasksDone: 0,
        },
        {
          userId: 's2',
          date: YESTERDAY,
          closedAt: new Date('2026-11-21T19:00:00Z'),
        },
        { userId: 's3', date: TODAY },
      ],
      due: { s1: 4 },
      done: { s1: 3 },
    });

    expect(await t.scheduler.closeYesterday(nowAfterMidnight)).toEqual({
      processed: 1,
    });
    expect(t.prisma.dailyStudyLog.update).toHaveBeenCalledTimes(1);
    const call = t.prisma.dailyStudyLog.update.mock.calls[0][0];
    expect(Object.keys(call.data).sort()).toEqual([
      'closedAt',
      'tasksDone',
      'tasksDue',
    ]);
    expect(call.data.tasksDue).toBe(4);
    expect(call.data.tasksDone).toBe(3);
    // counted for yesterday's IST day, from the one shared task list
    expect(t.today.taskCountsFor).toHaveBeenCalledWith(
      's1',
      new Date('2026-11-20T18:30:00.000Z'),
    );
    expect(call.data.closedAt).toEqual(nowAfterMidnight);
    const s1 = t.logs.find((l) => l.userId === 's1')!;
    expect(s1.activeSeconds).toBe(900);
    expect(s1.quizzesDone).toBe(2);
    expect(t.logs.find((l) => l.userId === 's3')!.closedAt).toBeNull();
  });

  it('works through the rows in pages of 200', async () => {
    const logs = Array.from({ length: 450 }, (_, i) => ({
      id: `l${String(i).padStart(4, '0')}`,
      userId: `u${i}`,
      date: YESTERDAY,
    }));
    const t = build({ links: [], logs });
    expect(await t.scheduler.closeYesterday(nowAfterMidnight)).toEqual({
      processed: 450,
    });
    const takes = t.prisma.dailyStudyLog.findMany.mock.calls.map(
      (c: any) => c[0].take,
    );
    expect(takes).toEqual([200, 200, 200]);
  });

  it('also closes older open rows left by a missed run, each on its own day', async () => {
    const t = build({
      links: [],
      logs: [
        { userId: 's1', date: new Date('2026-11-19T00:00:00.000Z') },
        { userId: 's2', date: YESTERDAY },
        { userId: 's3', date: TODAY },
      ],
    });
    expect(await t.scheduler.closeYesterday(nowAfterMidnight)).toEqual({
      processed: 2,
    });
    const days = t.today.taskCountsFor.mock.calls.map((c: any) =>
      c[1].toISOString(),
    );
    expect(days).toEqual([
      '2026-11-18T18:30:00.000Z',
      '2026-11-20T18:30:00.000Z',
    ]);
    expect(t.logs.find((l) => l.userId === 's3')!.closedAt).toBeNull();
  });
});
