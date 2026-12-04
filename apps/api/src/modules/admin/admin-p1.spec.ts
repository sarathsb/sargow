import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AdminMetricsService } from './admin-metrics.service';
import { AdminSavedViewsService } from './admin-saved-views.service';
import { AdminSearchService } from './admin-search.service';
import { AdminUsersService, userStatus } from './admin-users.service';
import { AdminWorkspaceController } from './admin-workspace.controller';
import {
  addDays,
  eachDay,
  istDay,
  istDayStart,
  previousPeriod,
} from './metrics-days';

describe('metrics days (India time)', () => {
  it('maps UTC instants to India days', () => {
    expect(istDay(new Date('2026-11-18T18:29:00Z'))).toBe('2026-11-18');
    expect(istDay(new Date('2026-11-18T18:31:00Z'))).toBe('2026-11-19');
    expect(istDayStart('2026-11-19').toISOString()).toBe(
      '2026-11-18T18:30:00.000Z',
    );
  });

  it('builds ranges and the previous period', () => {
    expect(eachDay('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(previousPeriod('2026-11-10', '2026-11-19')).toEqual({
      from: '2026-10-31',
      to: '2026-11-09',
    });
  });
});

describe('AdminMetricsService', () => {
  const now = new Date('2026-11-19T06:00:00Z'); // India day 2026-11-19

  function make(
    stored: Array<{ date: Date; metric: string; value: number }> = [],
  ) {
    const prisma = {
      dailyMetric: {
        findMany: jest.fn().mockResolvedValue(stored),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const svc = new AdminMetricsService(prisma as never);
    return { svc, prisma };
  }

  it('stores days older than yesterday and computes yesterday and today live', async () => {
    const { svc, prisma } = make();
    const compute = jest
      .spyOn(svc, 'compute')
      .mockImplementation(async (from, to) => {
        const m = new Map();
        for (const d of eachDay(from, to))
          m.set(d, {
            dau: 1,
            signups: 2,
            revenue: 0,
            paid_subscribers: 0,
            mrr: 0,
            quiz_attempts: 0,
            mock_completions: 0,
            churned: 0,
          });
        return m;
      });
    const days = await svc.days('2026-11-15', '2026-11-19', now);
    expect(days.get('2026-11-19')!.signups).toBe(2);
    // Stored: 15..17 (missing → computed once and saved); live: 18..19.
    expect(compute).toHaveBeenCalledWith('2026-11-15', '2026-11-17', now);
    expect(compute).toHaveBeenCalledWith('2026-11-18', '2026-11-19', now);
    const saved = prisma.dailyMetric.createMany.mock.calls[0][0].data as Array<{
      date: Date;
    }>;
    expect(
      new Set(saved.map((r) => r.date.toISOString().slice(0, 10))),
    ).toEqual(new Set(['2026-11-15', '2026-11-16', '2026-11-17']));
  });

  it('does not recompute fully stored days', async () => {
    const metrics = [
      'dau',
      'signups',
      'revenue',
      'paid_subscribers',
      'mrr',
      'quiz_attempts',
      'mock_completions',
      'churned',
    ];
    const stored = metrics.map((metric) => ({
      date: new Date('2026-11-10T00:00:00Z'),
      metric,
      value: metric === 'signups' ? 7 : 0,
    }));
    const { svc, prisma } = make(stored);
    const compute = jest.spyOn(svc, 'compute');
    const days = await svc.days('2026-11-10', '2026-11-10', now);
    expect(days.get('2026-11-10')!.signups).toBe(7);
    expect(compute).not.toHaveBeenCalled();
    expect(prisma.dailyMetric.createMany).not.toHaveBeenCalled();
  });

  it('sums flows, snapshots end-of-period values and compares with the previous period', async () => {
    const { svc } = make();
    jest.spyOn(svc, 'mau').mockResolvedValue(10);
    jest.spyOn(svc, 'days').mockImplementation(async (from, to) => {
      const m = new Map();
      for (const d of eachDay(from, to)) {
        const cur = d >= '2026-11-18';
        m.set(d, {
          dau: cur ? 4 : 2,
          signups: cur ? 3 : 1,
          revenue: cur ? 99 : 0,
          paid_subscribers: cur ? 5 : 4,
          mrr: 0,
          quiz_attempts: 0,
          mock_completions: 0,
          churned: cur ? 1 : 0,
        });
      }
      return m;
    });
    const res = await svc.kpis('2026-11-18', '2026-11-19', now);
    expect(res.kpis.signups).toEqual({ value: 6, previous: 2, change: 200 });
    expect(res.kpis.dau.value).toBe(4);
    expect(res.kpis.paid_subscribers.value).toBe(5);
    expect(res.kpis.revenue.value).toBe(198);
    // 2 churned over a base of 4 subscribers the day before the period.
    expect(res.kpis.churn_rate.value).toBe(50);
    expect(res.kpis.mau.change).toBe(0);
  });

  it('rejects bad ranges', () => {
    const { svc } = make();
    expect(() => svc.assertRange('2026-11-19', '2026-11-18', now)).toThrow(
      BadRequestException,
    );
    expect(() => svc.assertRange('2026-11-19', '2026-11-20', now)).toThrow(
      BadRequestException,
    );
    expect(() => svc.assertRange('2025-01-01', '2026-11-19', now)).toThrow(
      BadRequestException,
    );
  });
});

describe('AdminUsersService actions', () => {
  function make(target: Record<string, unknown> | null) {
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue(target),
        update: jest.fn().mockReturnValue('update'),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'u1',
          email: null,
          phone: null,
          displayName: null,
          locale: 'en',
          isActive: true,
          isSuspended: true,
          bannedAt: new Date(),
          lastLoginAt: null,
          createdAt: new Date(),
          roles: [],
          subscriptions: [],
        }),
        findMany: jest.fn().mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]),
      },
      userSession: { updateMany: jest.fn().mockReturnValue('revoke') },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const audit = { log: jest.fn().mockResolvedValue({}) };
    return {
      svc: new AdminUsersService(prisma as never, audit as never),
      prisma,
      audit,
    };
  }
  const learner = {
    isActive: true,
    isSuspended: false,
    bannedAt: null,
    statusReason: null,
    roles: [{ role: { code: 'USER' } }],
  };
  const actor = { id: 'admin-1', ip: '1.2.3.4' };

  it('bans: sets bannedAt and reason, revokes sessions, audits', async () => {
    const { svc, prisma, audit } = make(learner);
    await svc.patchStatus('u1', { action: 'ban', reason: 'spam' }, actor);
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.bannedAt).toBeInstanceOf(Date);
    expect(data.statusReason).toBe('spam');
    expect(prisma.$transaction.mock.calls[0][0]).toEqual(['update', 'revoke']);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_BANNED',
        actorId: 'admin-1',
        entityId: 'u1',
      }),
    );
  });

  it('maps the legacy isSuspended flag to an action', async () => {
    const { svc, audit } = make(learner);
    await svc.patchStatus('u1', { isSuspended: true }, actor);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_SUSPENDED' }),
    );
  });

  it('refuses to suspend yourself or a super admin', async () => {
    const { svc } = make({
      ...learner,
      roles: [{ role: { code: 'SUPER_ADMIN' } }],
    });
    await expect(
      svc.patchStatus('admin-1', { action: 'suspend' }, actor),
    ).rejects.toThrow(BadRequestException);
    await expect(
      svc.patchStatus('u9', { action: 'ban' }, actor),
    ).rejects.toThrow(BadRequestException);
  });

  it('404s for unknown users', async () => {
    const { svc } = make(null);
    await expect(
      svc.patchStatus('nope', { action: 'activate' }, actor),
    ).rejects.toThrow(NotFoundException);
  });

  it('bulk skips the caller and reports counts', async () => {
    const { svc, prisma } = make(learner);
    prisma.user.findMany.mockResolvedValue([{ id: 'u1' }]);
    const res = await svc.bulk(
      { ids: ['u1', 'admin-1'], action: 'suspend' },
      actor,
    );
    expect(prisma.user.findMany.mock.calls[0][0].where.id.in).toEqual(['u1']);
    expect(res).toEqual({ updated: 1, skipped: 1 });
  });

  it('derives a single status', () => {
    expect(
      userStatus({ isActive: true, isSuspended: true, bannedAt: new Date() }),
    ).toBe('banned');
    expect(
      userStatus({ isActive: true, isSuspended: true, bannedAt: null }),
    ).toBe('suspended');
    expect(
      userStatus({ isActive: false, isSuspended: false, bannedAt: null }),
    ).toBe('inactive');
  });

  it('builds filters into the where clause', async () => {
    const prisma = {
      exam: { findMany: jest.fn().mockResolvedValue([{ id: 'e1' }]) },
    };
    const svc = new AdminUsersService(prisma as never, {} as never);
    const where = await svc.buildWhere({
      status: 'active',
      plan: 'free',
      examCategoryId: 'c1',
      locale: 'ml',
      kind: 'staff',
      joinedFrom: '2026-11-01',
    });
    const and = where.AND as Array<Record<string, unknown>>;
    expect(and).toContainEqual({
      bannedAt: null,
      isSuspended: false,
      isActive: true,
    });
    expect(and).toContainEqual({
      preference: { preferredExamIds: { hasSome: ['e1'] } },
    });
    expect(and).toContainEqual({ locale: 'ml' });
    expect(and).toContainEqual({
      createdAt: { gte: istDayStart('2026-11-01') },
    });
  });
});

describe('admin workspace (search and saved views)', () => {
  it('search only queries what the caller may read', async () => {
    const prisma = {
      user: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'u', displayName: 'Ravi', email: 'r@x', phone: null },
          ]),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    const svc = new AdminSearchService(prisma as never);
    const hits = await svc.search('ravi', {
      roles: ['SUPPORT_AGENT'],
      permissions: ['user.read'],
    });
    expect(hits).toEqual([
      { kind: 'user', id: 'u', title: 'Ravi', subtitle: 'r@x' },
    ]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(await svc.search('r', { roles: ['SUPER_ADMIN'] })).toEqual([]);
  });

  it('learners get 403 from workspace endpoints', () => {
    const ctrl = new AdminWorkspaceController({} as never, {} as never);
    expect(() =>
      ctrl.listViews({ tableKey: 'users' }, { id: 'l', roles: ['USER'] }),
    ).toThrow(ForbiddenException);
  });

  it("someone else's saved view is a 404", async () => {
    const prisma = {
      adminSavedView: {
        findFirst: jest.fn().mockResolvedValue(null),
        delete: jest.fn(),
      },
    };
    const svc = new AdminSavedViewsService(prisma as never);
    await expect(svc.remove('me', 'their-view')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.adminSavedView.findFirst).toHaveBeenCalledWith({
      where: { id: 'their-view', userId: 'me' },
      select: { id: true },
    });
    expect(prisma.adminSavedView.delete).not.toHaveBeenCalled();
  });
});
