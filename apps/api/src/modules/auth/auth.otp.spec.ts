import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

describe('AuthService OTP hardening', () => {
  function build(opts?: {
    allowOtpDebug?: boolean;
    lastChallenge?: Record<string, unknown> | null;
    recentCount?: number;
    verifyChallenge?: Record<string, unknown> | null;
  }) {
    const prisma = {
      otpChallenge: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(
            opts && 'lastChallenge' in opts ? opts.lastChallenge : null,
          )
          .mockResolvedValue(
            opts && 'verifyChallenge' in opts ? opts.verifyChallenge : null,
          ),
        count: jest.fn().mockResolvedValue(opts?.recentCount ?? 0),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        create: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'user-1',
          isSuspended: false,
          isActive: true,
          deletedAt: null,
        }),
      },
      userSession: {
        create: jest.fn().mockResolvedValue({}),
      },
      role: { findUnique: jest.fn() },
    };

    const jwt = {
      signAsync: jest.fn().mockResolvedValue('token'),
    };

    const config = new ConfigService({
      NODE_ENV: 'development',
      ALLOW_OTP_DEBUG: opts?.allowOtpDebug === false ? 'false' : 'true',
      JWT_ACCESS_SECRET: 'access-secret-min-32-chars-long!!',
      JWT_REFRESH_SECRET: 'refresh-secret-min-32-chars-long!',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '30d',
    });

    const service = new AuthService(
      prisma as never,
      jwt as unknown as JwtService,
      config,
    );
    return { service, prisma };
  }

  it('enforces resend cooldown', async () => {
    const { service } = build({
      lastChallenge: { createdAt: new Date(), id: 'x' },
    });
    await expect(
      service.requestOtp({ channel: 'EMAIL', target: 'a@b.c' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces request rate limit', async () => {
    const { service } = build({ recentCount: 5 });
    await expect(
      service.requestOtp({ channel: 'EMAIL', target: 'a@b.c' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('fails closed when OTP delivery provider missing and debug disabled', async () => {
    const { service, prisma } = build({ allowOtpDebug: false });
    prisma.otpChallenge.findFirst = jest.fn().mockResolvedValue(null);
    await expect(
      service.requestOtp({
        channel: 'email',
        target: 'a@b.c',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
  });

  it('returns debug OTP only when debug delivery is explicitly enabled', async () => {
    const { service, prisma } = build({ allowOtpDebug: true });
    prisma.otpChallenge.findFirst = jest.fn().mockResolvedValue(null);
    const res = await service.requestOtp({
      channel: 'email',
      target: 'a@b.c',
    });
    expect(res.sent).toBe(true);
    expect(res.delivery).toBe('debug');
    expect(res.debugCode).toMatch(/^\d{6}$/);
  });

  it('rejects expired/missing OTP', async () => {
    const { service } = build({
      lastChallenge: null,
      verifyChallenge: null,
    });
    // Force verify path: requestOtp not called — rebuild with verify-only mock
    const prisma = {
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
      },
    };
    const service2 = new AuthService(
      prisma as never,
      { signAsync: jest.fn() } as never,
      new ConfigService({
        JWT_ACCESS_SECRET: 'access-secret-min-32-chars-long!!',
        JWT_REFRESH_SECRET: 'refresh-secret-min-32-chars-long!',
      }),
    );
    await expect(
      service2.verifyOtp({ target: 'a@b.c', code: '123456' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects reused OTP (consumed)', async () => {
    const prisma = {
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue(null), // consumed filtered out
        update: jest.fn(),
      },
    };
    const service = new AuthService(
      prisma as never,
      { signAsync: jest.fn() } as never,
      new ConfigService({
        JWT_ACCESS_SECRET: 'access-secret-min-32-chars-long!!',
        JWT_REFRESH_SECRET: 'refresh-secret-min-32-chars-long!',
      }),
    );
    await expect(
      service.verifyOtp({ target: 'a@b.c', code: '123456' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects after excessive attempts', async () => {
    const hash = await bcrypt.hash('123456', 10);
    const prisma = {
      otpChallenge: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c1',
          codeHash: hash,
          attempts: 5,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const service = new AuthService(
      prisma as never,
      { signAsync: jest.fn() } as never,
      new ConfigService({
        JWT_ACCESS_SECRET: 'access-secret-min-32-chars-long!!',
        JWT_REFRESH_SECRET: 'refresh-secret-min-32-chars-long!',
      }),
    );
    await expect(
      service.verifyOtp({ target: 'a@b.c', code: '123456' }),
    ).rejects.toThrow(/attempts exceeded/i);
  });
});
