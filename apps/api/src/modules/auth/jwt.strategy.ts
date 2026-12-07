import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.module';

export type JwtPayload = {
  sub: string;
  sid: string;
};

/**
 * Access-token validation strategy.
 *
 * Security + performance approach:
 * - Keep access TTL short (default 15m) so revocation windows stay small.
 * - On each authenticated request, validate session by primary key (`sid`) —
 *   a single indexed lookup; reject if revoked/expired/missing.
 * - Also require user active + not deleted/suspended.
 * - Refresh tokens remain the rotation/reuse-detection path.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload?.sub || !payload?.sid) {
      throw new UnauthorizedException('Invalid token payload');
    }

    const session = await this.prisma.userSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, deviceInfo: true },
    });
    if (!session) {
      throw new UnauthorizedException('Session revoked or expired');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        id: payload.sub,
        deletedAt: null,
        isActive: true,
        isSuspended: false,
      },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Account is not active');
    }

    const roles = user.roles.map(
      (r: { role: { code: string } }) => r.role.code,
    );
    const permissions = [
      ...new Set(
        user.roles.flatMap(
          (r: {
            role: { permissions: Array<{ permission: { code: string } }> };
          }) =>
            r.role.permissions.map(
              (p: { permission: { code: string } }) => p.permission.code,
            ),
        ),
      ),
    ];

    // Touch lastUsedAt without blocking the request path heavily.
    void this.prisma.userSession
      .update({
        where: { id: session.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => undefined);

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      roles,
      permissions,
      sessionId: payload.sid,
      client:
        (session.deviceInfo as { client?: string } | null)?.client === 'mobile'
          ? ('mobile' as const)
          : ('web' as const),
    };
  }
}
