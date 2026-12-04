import { MaintenanceGuard } from './maintenance.guard';
import { SystemService } from './system.service';

function build(value: unknown = null, env: Record<string, string> = {}) {
  const prisma = {
    systemSetting: {
      findMany: jest.fn(async () =>
        value ? [{ key: 'maintenance', value }] : [],
      ),
      upsert: jest.fn(async () => ({})),
    },
  };
  const audit = { log: jest.fn(async () => ({})) };
  const service = new SystemService(
    prisma as never,
    audit as never,
    { get: (k: string) => env[k] } as never,
  );
  return { service, prisma, audit, guard: new MaintenanceGuard(service) };
}

const ctx = (path: string, roles?: string[]) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ path, user: roles ? { roles } : undefined }),
    }),
  }) as never;

const on = { enabled: true, message: { en: 'Back at 5', ml: '5 മണിക്ക്' } };

describe('maintenance mode', () => {
  it('blocks learners and signed-out calls with 503 MAINTENANCE', async () => {
    const { guard } = build(on);
    for (const roles of [['USER'], ['PREMIUM_USER', 'USER'], undefined]) {
      await expect(
        guard.canActivate(ctx('/api/v1/quizzes', roles)),
      ).rejects.toMatchObject({
        status: 503,
        response: { code: 'MAINTENANCE', message: 'Back at 5' },
      });
    }
  });
  it('lets staff in', async () => {
    await expect(
      build(on).guard.canActivate(ctx('/api/v1/quizzes', ['USER', 'ANALYST'])),
    ).resolves.toBe(true);
  });
  it.each([
    '/api/v1/health',
    '/api/v1/health/ready',
    '/api/v1/auth/login',
    '/api/v1/payments/webhooks/razorpay',
    '/api/v1/public/maintenance',
    '/api/v1/public/account-deletion',
  ])('keeps %s open', async (path) => {
    await expect(build(on).guard.canActivate(ctx(path))).resolves.toBe(true);
  });
  it('is off by default', async () => {
    await expect(
      build().guard.canActivate(ctx('/api/v1/quizzes')),
    ).resolves.toBe(true);
  });
  it('does not lock learners out when the setting cannot be read', async () => {
    const { guard, prisma } = build(on);
    prisma.systemSetting.findMany.mockRejectedValue(new Error('db'));
    await expect(guard.canActivate(ctx('/api/v1/quizzes'))).resolves.toBe(true);
  });
  it('does not read the database on every request', async () => {
    const { guard, prisma } = build();
    await guard.canActivate(ctx('/api/v1/quizzes'));
    await guard.canActivate(ctx('/api/v1/quizzes'));
    expect(prisma.systemSetting.findMany).toHaveBeenCalledTimes(1);
  });
});

describe('system settings', () => {
  it('returns defaults and which integrations have keys, never the keys', async () => {
    const { service } = build(null, {
      SMTP_HOST: 'smtp.example',
      RAZORPAY_KEY_ID: 'secret-id',
    });
    const res = await service.get();
    expect(res.maintenance.enabled).toBe(false);
    expect(res.integrations).toMatchObject({ email: true, payments: false });
    expect(JSON.stringify(res)).not.toContain('secret-id');
  });
  it('saves, audits and applies at once', async () => {
    const { service, prisma, audit } = build();
    await service.get();
    await service.update({ maintenance: on }, { id: 'me' });
    expect(prisma.systemSetting.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'maintenance' } }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SETTINGS_UPDATED' }),
    );
    await service.get();
    expect(prisma.systemSetting.findMany.mock.calls.length).toBeGreaterThan(1);
  });
});
