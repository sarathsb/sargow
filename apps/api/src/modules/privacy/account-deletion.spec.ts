import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AccountDeletionService, GRACE_DAYS } from './account-deletion.service';

/** Every model and method exists as a jest mock, created on first use. */
function mockPrisma() {
  const models: Record<string, any> = {};
  const prisma: any = new Proxy(
    {},
    {
      get: (_t, name: string) => {
        if (name === 'then') return undefined;
        if (name === '$transaction')
          return jest.fn(async (arg: any) =>
            typeof arg === 'function' ? arg(prisma) : Promise.all(arg),
          );
        models[name] ??= new Proxy({} as Record<string, jest.Mock>, {
          get: (m, method: string) =>
            (m[method] ??= jest
              .fn()
              .mockResolvedValue(
                method === 'findMany'
                  ? []
                  : method.endsWith('Many')
                    ? { count: 1 }
                    : {},
              )),
        });
        return models[name];
      },
    },
  );
  return prisma;
}

const hash = bcrypt.hashSync('right-password', 4);
const learner = {
  id: 'u1',
  email: 'a@b.test',
  passwordHash: hash,
  deletionRequestedAt: null,
  roles: [{ role: { code: 'USER' } }],
};
const NOW = new Date('2026-12-04T10:00:00Z');

function build(user: any = learner) {
  const prisma = mockPrisma();
  prisma.user.findFirst.mockResolvedValue(user);
  const codes = {
    assertAvailable: jest.fn(),
    send: jest.fn().mockResolvedValue({}),
    consume: jest.fn().mockResolvedValue(undefined),
  };
  const subs = {
    cancelAutopay: jest.fn().mockRejectedValue(new NotFoundException()),
  };
  const audit = { log: jest.fn().mockResolvedValue({}) };
  const service = new AccountDeletionService(
    prisma,
    codes as never,
    subs as never,
    audit as never,
  );
  return { service, prisma, codes, subs, audit };
}
const scheduled = (prisma: any) =>
  prisma.user.update.mock.calls.some((c: any) => c[0].data.deletionRequestedAt);

describe('account deletion request (FR-AUTH-09)', () => {
  beforeEach(() =>
    jest.useFakeTimers({
      now: NOW,
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout'],
    }),
  );
  afterEach(() => jest.useRealTimers());

  it('refuses a wrong password and schedules nothing', async () => {
    const { service, prisma } = build();
    await expect(service.request('u1', { password: 'nope' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(scheduled(prisma)).toBe(false);
  });

  it('schedules 30 days out, signs out everywhere and drops device tokens', async () => {
    const { service, prisma } = build();
    const out = await service.request('u1', { password: 'right-password' });
    expect(out.deleteAfter).toBe('2027-01-03T10:00:00.000Z');
    expect(prisma.userSession.updateMany).toHaveBeenCalled();
    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('accepts an emailed code instead of a password', async () => {
    const { service, codes, prisma } = build({
      ...learner,
      passwordHash: null,
    });
    await service.request('u1', { code: '123456' });
    expect(codes.consume).toHaveBeenCalledWith('a@b.test', 'DELETE', '123456');
    expect(scheduled(prisma)).toBe(true);
  });

  it('cancels auto-pay first, and schedules nothing if that fails', async () => {
    const { service, subs, prisma } = build();
    subs.cancelAutopay.mockRejectedValue(new Error('razorpay down'));
    await expect(
      service.request('u1', { password: 'right-password' }),
    ).rejects.toThrow('razorpay down');
    expect(scheduled(prisma)).toBe(false);
  });

  it('does not let staff delete themselves', async () => {
    const { service, prisma } = build({
      ...learner,
      roles: [{ role: { code: 'ADMIN' } }],
    });
    await expect(
      service.request('u1', { password: 'right-password' }),
    ).rejects.toThrow(ForbiddenException);
    expect(scheduled(prisma)).toBe(false);
  });

  it('tells a linked parent', async () => {
    const { service, prisma } = build();
    prisma.familyLink.findMany.mockResolvedValue([{ parentUserId: 'p1' }]);
    await service.request('u1', { password: 'right-password' });
    expect(prisma.notification.createMany.mock.calls[0][0].data[0].userId).toBe(
      'p1',
    );
  });

  it('can be cancelled', async () => {
    const { service, prisma } = build();
    expect(await service.cancel('u1')).toEqual({ cancelled: true });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1', anonymisedAt: null },
      data: { deletionRequestedAt: null },
    });
  });

  it('web request: unknown email gets the same reply and no mail', async () => {
    const { service, codes } = build(null);
    expect(await service.publicCode('no@b.test')).toEqual({ sent: true });
    expect(codes.send).not.toHaveBeenCalled();
  });
});

describe('account removal job', () => {
  it('only picks requests at least 30 days old', async () => {
    const { service, prisma } = build();
    await service.purgeDue(NOW);
    const where = prisma.user.findMany.mock.calls[0][0].where;
    expect(where.anonymisedAt).toBeNull();
    expect(NOW.getTime() - where.deletionRequestedAt.lte.getTime()).toBe(
      GRACE_DAYS * 86_400_000,
    );
  });

  it('anonymises the user, removes learning data and keeps payments', async () => {
    const { service, prisma } = build();
    prisma.user.findMany.mockResolvedValue([{ id: 'u1', email: 'a@b.test' }]);
    expect(await service.purgeDue(NOW)).toEqual({ removed: 1 });
    const data = prisma.user.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({
      email: null,
      phone: null,
      passwordHash: null,
      displayName: 'Deleted user',
      isActive: false,
    });
    expect(prisma.attempt.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(prisma.familyLink.deleteMany).toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(prisma.payment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.subscription.deleteMany).not.toHaveBeenCalled();
  });

  it('does nothing when another run already claimed the account', async () => {
    const { service, prisma } = build();
    prisma.user.findMany.mockResolvedValue([{ id: 'u1', email: null }]);
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    expect(await service.purgeDue(NOW)).toEqual({ removed: 0 });
    expect(prisma.attempt.deleteMany).not.toHaveBeenCalled();
  });

  it('carries on after one account fails', async () => {
    const { service, prisma } = build();
    prisma.user.findMany.mockResolvedValue([
      { id: 'bad', email: null },
      { id: 'u2', email: null },
    ]);
    prisma.user.updateMany.mockRejectedValueOnce(new Error('db'));
    expect(await service.purgeDue(NOW)).toEqual({ removed: 1 });
  });
});
