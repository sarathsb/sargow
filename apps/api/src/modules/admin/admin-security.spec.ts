import { AdminSecurityService } from './admin-security.service';

const staff = {
  id: 'me',
  roles: ['ADMIN'],
  permissions: ['user.roles', 'role.manage', 'content.read'],
};
const boss = {
  id: 'boss',
  roles: ['SUPER_ADMIN'],
  permissions: [] as string[],
};
const role = (code: string, perms: string[] = [], users = 0) => ({
  id: `id-${code}`,
  code,
  name: code,
  description: null,
  permissions: perms.map((c) => ({ permission: { code: c } })),
  _count: { users },
});

function build(
  roles = [
    role('SUPER_ADMIN'),
    role('USER'),
    role('FINANCE', ['payment.refund']),
    role('READER', ['content.read']),
  ],
  held: string[] = [],
) {
  const prisma = {
    role: {
      findMany: jest.fn(async ({ where }: any = {}) =>
        where?.code
          ? roles.filter((r) => where.code.in.includes(r.code))
          : roles,
      ),
      findUnique: jest.fn(
        async ({ where }: any) =>
          roles.find((r) => r.id === where.id || r.code === where.code) ?? null,
      ),
      create: jest.fn(async () => ({ id: 'new' })),
      update: jest.fn(async () => ({})),
      delete: jest.fn(async () => ({})),
    },
    permission: {
      findMany: jest.fn(async ({ where }: any) =>
        where.code.in.map((c: string) => ({ id: `p-${c}`, code: c })),
      ),
    },
    rolePermission: { deleteMany: jest.fn(), createMany: jest.fn() },
    userRole: {
      findMany: jest.fn(async () => held.map((code) => ({ role: { code } }))),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    user: {
      findFirst: jest.fn(async (): Promise<unknown> => null),
      create: jest.fn(async () => ({ id: 'invited' })),
      update: jest.fn(async () => ({})),
    },
    userSession: {
      findMany: jest.fn(async () => []),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    $transaction: jest.fn(async (ops: unknown[]) => Promise.all(ops)),
  };
  const audit = { log: jest.fn(async () => ({})) };
  const mail = {
    isConfigured: () => true,
    send: jest.fn(async () => undefined),
  };
  const service = new AdminSecurityService(
    prisma as never,
    audit as never,
    mail as never,
  );
  return { service, prisma, audit, mail };
}

describe('role changes cannot escalate', () => {
  it('refuses making yourself super admin', async () => {
    const { service } = build();
    await expect(
      service.assertMayAssign(staff, 'me', ['SUPER_ADMIN']),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('refuses a role holding a permission you lack', async () => {
    const { service } = build();
    await expect(
      service.assertMayAssign(staff, 'x', ['FINANCE']),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('refuses taking such a role away', async () => {
    const { service } = build(undefined, ['FINANCE']);
    await expect(
      service.assertMayAssign(staff, 'x', ['READER']),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('allows roles within your own permissions, and anything for a super admin', async () => {
    await expect(
      build().service.assertMayAssign(staff, 'x', ['READER', 'USER']),
    ).resolves.toBeUndefined();
    await expect(
      build().service.assertMayAssign(boss, 'x', ['SUPER_ADMIN', 'FINANCE']),
    ).resolves.toBeUndefined();
  });
  it('keeps a super admin from removing their own super admin role', async () => {
    const { service } = build(undefined, ['SUPER_ADMIN']);
    await expect(
      service.assertMayAssign(boss, 'boss', ['USER']),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('role editing', () => {
  it('creates a custom role and audits it', async () => {
    const { service, prisma, audit } = build();
    await service.createRole(
      { code: 'HELPER', name: 'Helper', permissions: ['content.read'] },
      staff,
    );
    expect(prisma.role.create).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ROLE_CREATED' }),
    );
  });
  it('refuses a duplicate code', async () => {
    await expect(
      build().service.createRole(
        { code: 'READER', name: 'x', permissions: [] },
        boss,
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('refuses granting a permission you lack', async () => {
    await expect(
      build().service.updateRole(
        'id-READER',
        { permissions: ['content.read', 'payment.refund'] },
        staff,
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('never edits SUPER_ADMIN', async () => {
    await expect(
      build().service.updateRole('id-SUPER_ADMIN', { permissions: [] }, boss),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('deletes only unused custom roles', async () => {
    await expect(
      build().service.deleteRole('id-USER', boss),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      build([role('HELPER', [], 2)]).service.deleteRole('id-HELPER', boss),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      build([role('HELPER')]).service.deleteRole('id-HELPER', boss),
    ).resolves.toEqual({ deleted: true });
  });
});

describe('staff invite', () => {
  it('creates a passwordless account with the roles and emails it', async () => {
    const { service, prisma, mail } = build();
    await service.invite({ email: 'New@X.com', roleCodes: ['READER'] }, staff);
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ email: 'new@x.com' }),
      }),
    );
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'new@x.com' }),
    );
  });
  it('refuses an existing account (assign roles from Users instead)', async () => {
    const { service, prisma } = build();
    prisma.user.findFirst.mockResolvedValue({ id: 'old' });
    await expect(
      service.invite({ email: 'a@b.c', roleCodes: ['READER'] }, staff),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('needs a staff role', async () => {
    await expect(
      build().service.invite({ email: 'a@b.c', roleCodes: ['USER'] }, staff),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('staff sessions and unlock', () => {
  it('lists only live sessions of staff', async () => {
    const { service, prisma } = build();
    await service.staffSessions();
    expect(
      (prisma.userSession.findMany.mock.calls[0] as any)[0].where,
    ).toMatchObject({
      revokedAt: null,
      user: {
        roles: {
          some: { role: { code: { notIn: ['USER', 'PREMIUM_USER'] } } },
        },
      },
    });
  });
  it('revokes one session', async () => {
    const { service, audit } = build();
    await expect(service.revokeSession('s1', staff)).resolves.toEqual({
      revoked: 1,
    });
    expect(audit.log).toHaveBeenCalled();
  });
  it('unlocks an account', async () => {
    const { service, prisma } = build();
    prisma.user.findFirst.mockResolvedValue({ id: 'u' });
    await service.unlock('u', staff);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u' },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
  });
});
