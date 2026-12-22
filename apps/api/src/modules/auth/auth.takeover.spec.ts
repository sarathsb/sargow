import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { EmailCodesService } from './email-codes.service';
import { otpTable } from './email-codes.testing';

/**
 * Registration does not prove the address, so someone can register another
 * person's email first. Signing in by mailed code is what proves it.
 */
function build(emailVerified: boolean) {
  const user = {
    id: 'user-1',
    passwordHash: 'set-at-registration' as string | null,
    emailVerified,
    isSuspended: false,
    isActive: true,
    deletedAt: null,
  };
  const sent: string[] = [];
  const mail = {
    isConfigured: () => true,
    send: jest.fn(async (m: { text: string }) => void sent.push(m.text)),
  };
  const prisma = {
    otpChallenge: otpTable(),
    user: {
      findFirst: jest.fn(async () => ({ ...user })),
      findUniqueOrThrow: jest.fn(async () => ({ ...user, roles: [] })),
      update: jest.fn(async (args: { data: Partial<typeof user> }) =>
        Object.assign(user, args.data),
      ),
    },
    userSession: {
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const service = new AuthService(
    prisma as never,
    { signAsync: jest.fn().mockResolvedValue('token') } as never,
    new ConfigService({
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'r'.repeat(32),
    }),
    new EmailCodesService(prisma as never, mail as never),
    mail as never,
  );
  const signInByCode = async () => {
    await service.requestOtp({ channel: 'email', target: 'victim@b.test' });
    const code = /\b\d{6}\b/.exec(sent.at(-1) ?? '')![0];
    return service.verifyOtp({ target: 'victim@b.test', code });
  };
  return { prisma, user, signInByCode };
}

describe('code sign-in to an account whose email was never verified', () => {
  it('removes the password and ends the sessions set up before', async () => {
    const { prisma, user, signInByCode } = build(false);

    await signInByCode();

    expect(user.passwordHash).toBeNull();
    expect(user.emailVerified).toBe(true);
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('leaves a verified account alone', async () => {
    const { prisma, user, signInByCode } = build(true);

    await signInByCode();

    expect(user.passwordHash).toBe('set-at-registration');
    expect(prisma.userSession.updateMany).not.toHaveBeenCalled();
  });
});
