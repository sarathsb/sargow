import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { EmailCodesService } from './email-codes.service';
import { otpTable } from './email-codes.testing';

/** The real code service over an in-memory table, with a capturing mail adapter. */
function build(opts: { mailConfigured?: boolean; userExists?: boolean } = {}) {
  const otpChallenge = otpTable();
  const sent: { to: string; text: string }[] = [];
  const mail = {
    isConfigured: () => opts.mailConfigured ?? true,
    send: jest.fn(async (m: { to: string; text: string }) => void sent.push(m)),
  };
  const user = {
    id: 'user-1',
    isSuspended: false,
    isActive: true,
    deletedAt: null,
  };
  const prisma = {
    otpChallenge,
    user: {
      findFirst: jest
        .fn()
        .mockResolvedValue((opts.userExists ?? true) ? user : null),
      update: jest.fn().mockResolvedValue({}),
    },
    userSession: {
      create: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
    },
  };
  // The old environment switch must have no effect.
  const config = new ConfigService({
    NODE_ENV: 'development',
    ALLOW_OTP_DEBUG: 'true',
  });
  const codes = new EmailCodesService(prisma as never, mail as never);
  const service = new AuthService(
    prisma as never,
    {} as never,
    config,
    codes,
    mail as never,
  );
  const mailedCode = () => /\b\d{6}\b/.exec(sent.at(-1)?.text ?? '')![0];
  return { service, prisma, otpChallenge, sent, mailedCode };
}

describe('one-time codes never reach the caller', () => {
  const email = 'a@b.test';
  afterEach(() => jest.useRealTimers());

  it('OTP request mails the code and returns only { sent: true }', async () => {
    const { service, sent, mailedCode, otpChallenge } = build();
    await expect(
      service.requestOtp({ channel: 'email', target: 'A@b.test' }),
    ).resolves.toEqual({ sent: true });
    expect(sent[0].to).toBe(email);
    expect(
      await bcrypt.compare(mailedCode(), otpChallenge.rows[0].codeHash),
    ).toBe(true);
  });

  it('refuses phone OTP: there is no SMS provider', async () => {
    const { service, otpChallenge } = build();
    await expect(
      service.requestOtp({ channel: 'phone', target: '+910000000000' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(otpChallenge.rows).toHaveLength(0);
  });

  it.each(['requestOtp', 'forgotPassword'] as const)(
    '%s fails closed without a mail provider',
    async (op) => {
      const { service, otpChallenge } = build({ mailConfigured: false });
      const call =
        op === 'requestOtp'
          ? service.requestOtp({ channel: 'email', target: email })
          : service.forgotPassword(email);
      await expect(call).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(otpChallenge.rows).toHaveLength(0);
    },
  );

  it('forgot password answers the same for a known and an unknown address', async () => {
    const known = build();
    const unknown = build({ userExists: false });
    await expect(known.service.forgotPassword(email)).resolves.toEqual({
      sent: true,
    });
    await expect(unknown.service.forgotPassword(email)).resolves.toEqual({
      sent: true,
    });
    expect(known.sent).toHaveLength(1);
    expect(unknown.sent).toHaveLength(0);
  });

  it('a mailed reset code works once and revokes sessions', async () => {
    const { service, prisma, mailedCode } = build();
    await service.forgotPassword(email);
    const code = mailedCode();
    await expect(
      service.resetPassword(email, code, 'New-pass-123'),
    ).resolves.toEqual({ reset: true });
    expect(prisma.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    await expect(
      service.resetPassword(email, code, 'Other-pass-123'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('an expired reset code is rejected', async () => {
    const { service, mailedCode } = build();
    await service.forgotPassword(email);
    const code = mailedCode();
    jest.useFakeTimers().setSystemTime(Date.now() + 16 * 60_000);
    await expect(
      service.resetPassword(email, code, 'New-pass-123'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a missing or consumed login OTP', async () => {
    const { service } = build();
    await expect(
      service.verifyOtp({ target: email, code: '123456' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
