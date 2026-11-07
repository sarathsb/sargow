import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy session revoke', () => {
  function build(opts?: {
    session?: { id: string } | null;
    user?: Record<string, unknown> | null;
  }) {
    const prisma = {
      userSession: {
        findFirst: jest
          .fn()
          .mockResolvedValue(
            opts && 'session' in opts ? opts.session : { id: 'sid-1' },
          ),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue(
          opts && 'user' in opts
            ? opts.user
            : {
                id: 'user-1',
                email: 'a@b.c',
                phone: null,
                displayName: 'A',
                roles: [
                  {
                    role: {
                      code: 'USER',
                      permissions: [{ permission: { code: 'read' } }],
                    },
                  },
                ],
              },
        ),
      },
    };
    const strategy = new JwtStrategy(
      new ConfigService({
        JWT_ACCESS_SECRET: 'test-secret-min-32-chars-long!!!!',
      }),
      prisma as never,
    );
    return { strategy, prisma };
  }

  it('rejects token when session revoked/missing', async () => {
    const { strategy } = build({ session: null });
    await expect(
      strategy.validate({ sub: 'user-1', sid: 'sid-1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects inactive/deleted users even with valid session', async () => {
    const { strategy } = build({ user: null });
    await expect(
      strategy.validate({ sub: 'user-1', sid: 'sid-1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts active session and returns sessionId', async () => {
    const { strategy } = build();
    const user = await strategy.validate({ sub: 'user-1', sid: 'sid-1' });
    expect(user.sessionId).toBe('sid-1');
    expect(user.id).toBe('user-1');
    expect(user.roles).toContain('USER');
  });

  it('rejects payload without sid', async () => {
    const { strategy } = build();
    await expect(
      strategy.validate({ sub: 'user-1', sid: '' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
