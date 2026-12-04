import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { ReauthGuard } from '../../common/guards/reauth.guard';
import { AuthService } from './auth.service';

const config = new ConfigService({
  JWT_ACCESS_SECRET: 'access-secret-min-32-chars-long!!!!!',
  JWT_REFRESH_SECRET: 'refresh-secret-min-32-chars-long!!!!',
});

function build(
  user: Record<string, unknown> = {},
  sessions: Array<{ deviceInfo: unknown }> = [],
) {
  const row = {
    id: 'u1',
    email: 'a@b.c',
    isActive: true,
    isSuspended: false,
    failedLoginCount: 0,
    lockedUntil: null as Date | null,
    passwordHash: bcrypt.hashSync('right-password', 4),
    ...user,
  };
  const prisma = {
    user: {
      findFirst: jest.fn(async () => row),
      update: jest.fn(async ({ data }: { data: Record<string, any> }) => {
        for (const [k, v] of Object.entries(data)) {
          (row as any)[k] =
            v && typeof v === 'object' && 'increment' in v
              ? (row as any)[k] + v.increment
              : v;
        }
        return row;
      }),
    },
    userSession: {
      create: jest.fn(async () => ({})),
      findMany: jest.fn(async () => sessions),
    },
  };
  const mail = { send: jest.fn(async () => undefined) };
  const service = new AuthService(
    prisma as never,
    new JwtService({}),
    config,
    {} as never,
    mail as never,
  );
  return { service, prisma, mail, row };
}

const wrong = (s: AuthService) =>
  s.login({ email: 'a@b.c', password: 'nope-nope' });
const right = (s: AuthService, userAgent = 'Firefox') =>
  s.login(
    { email: 'a@b.c', password: 'right-password' },
    {
      userAgent,
    },
  );

describe('login lockout', () => {
  it('locks after the 5th bad password and refuses the 6th even when correct', async () => {
    const { service, row } = build();
    for (let i = 0; i < 5; i++)
      await expect(wrong(service)).rejects.toThrow('Invalid credentials');
    expect(row.lockedUntil!.getTime() - Date.now()).toBeGreaterThan(
      14 * 60_000,
    );
    await expect(right(service)).rejects.toMatchObject({ status: 429 });
  });

  it('doubles the lock the next time', async () => {
    const { service, row } = build({ failedLoginCount: 9 });
    await expect(wrong(service)).rejects.toThrow();
    expect(row.lockedUntil!.getTime() - Date.now()).toBeGreaterThan(
      29 * 60_000,
    );
  });

  it('clears the counter on success', async () => {
    const { service, row } = build({ failedLoginCount: 3 });
    await right(service);
    expect(row.failedLoginCount).toBe(0);
  });
});

describe('new-device alert', () => {
  it('emails when the device was never seen', async () => {
    const { service, mail, prisma } = build({}, [
      { deviceInfo: { fingerprint: 'other' } },
    ]);
    await right(service);
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'a@b.c' }),
    );
    expect(prisma.userSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deviceInfo: expect.objectContaining({ userAgent: 'Firefox' }),
        }),
      }),
    );
  });

  it('stays quiet for a first sign-in and a known device', async () => {
    const first = build();
    await right(first.service);
    expect(first.mail.send).not.toHaveBeenCalled();
    const fingerprint = (
      first.prisma.userSession.create.mock.calls[0] as any
    )[0].data.deviceInfo.fingerprint;
    const again = build({}, [{ deviceInfo: { fingerprint } }]);
    await right(again.service);
    expect(again.mail.send).not.toHaveBeenCalled();
  });

  it('still signs in when the mail fails', async () => {
    const { service, mail } = build({}, [
      { deviceInfo: { fingerprint: 'other' } },
    ]);
    mail.send.mockRejectedValue(new Error('smtp'));
    await expect(right(service)).resolves.toHaveProperty('accessToken');
  });
});

describe('password re-entry', () => {
  const guard = new ReauthGuard(config);
  const ctx = (token: string | undefined, sessionId = 's1') =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'x-reauth-token': token },
          user: { id: 'u1', sessionId },
        }),
      }),
    }) as never;

  it('gives a token that passes the guard for that session only', async () => {
    const { service } = build();
    const { reauthToken } = await service.reauth('u1', 's1', 'right-password');
    expect(guard.canActivate(ctx(reauthToken))).toBe(true);
    expect(() => guard.canActivate(ctx(reauthToken, 's2'))).toThrow();
  });

  it('is not an access token, and an access token is not it', async () => {
    const { service } = build();
    const { reauthToken } = await service.reauth('u1', 's1', 'right-password');
    expect(() =>
      new JwtService({}).verify(reauthToken, {
        secret: config.get('JWT_ACCESS_SECRET'),
      }),
    ).toThrow();
    const { accessToken } = await right(service);
    expect(() => guard.canActivate(ctx(accessToken))).toThrow();
  });

  it('answers REAUTH_REQUIRED without a token', () => {
    try {
      guard.canActivate(ctx(undefined));
      throw new Error('passed');
    } catch (e: any) {
      expect(e.getStatus()).toBe(403);
      expect(e.getResponse().code).toBe('REAUTH_REQUIRED');
    }
  });

  it('counts a wrong password towards the lock', async () => {
    const { service, row } = build();
    await expect(service.reauth('u1', 's1', 'nope')).rejects.toMatchObject({
      status: 400,
    });
    expect(row.failedLoginCount).toBe(1);
  });
});
