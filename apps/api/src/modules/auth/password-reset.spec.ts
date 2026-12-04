import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

function build(user: Record<string, unknown> | null) {
  const prisma = {
    user: {
      findFirst: jest.fn().mockResolvedValue(user),
      update: jest.fn().mockResolvedValue({}),
    },
    userSession: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
  };
  const codes = {
    assertAvailable: jest.fn(),
    send: jest.fn().mockResolvedValue(undefined),
    consume: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AuthService(
    prisma as never,
    {} as never,
    {} as never,
    codes as never,
    {} as never,
  );
  return { service, prisma, codes };
}

const active = { id: 'u1', isSuspended: false, isActive: true, bannedAt: null };

describe('password reset (FR-AUTH-03)', () => {
  it('sends a code to a known account', async () => {
    const { service, codes } = build(active);
    expect(await service.forgotPassword('  A@B.test ')).toEqual({ sent: true });
    expect(codes.send).toHaveBeenCalledWith('a@b.test', 'RESET', 'u1');
  });

  it('replies the same for an unknown account and mails nothing', async () => {
    const { service, codes } = build(null);
    expect(await service.forgotPassword('no@b.test')).toEqual({ sent: true });
    expect(codes.send).not.toHaveBeenCalled();
  });

  it('sets the new password and signs out everywhere', async () => {
    const { service, prisma, codes } = build(active);
    expect(
      await service.resetPassword('a@b.test', '123456', 'new-password-1'),
    ).toEqual({ reset: true });
    expect(codes.consume).toHaveBeenCalledWith('a@b.test', 'RESET', '123456');
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(await bcrypt.compare('new-password-1', data.passwordHash)).toBe(
      true,
    );
    expect(data.emailVerified).toBe(true);
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it.each([
    ['suspended', { ...active, isSuspended: true }],
    ['inactive', { ...active, isActive: false }],
    ['missing', null],
  ])('refuses a %s account', async (_name, user) => {
    const { service, prisma } = build(user);
    await expect(
      service.resetPassword('a@b.test', '123456', 'new-password-1'),
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
