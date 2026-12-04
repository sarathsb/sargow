import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  ConflictException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomInt, randomUUID } from 'crypto';
import { allowOtpDebug } from '../../config/production-config';
import { parseTtlToMs } from '../../config/ttl';
import { removalDate } from '../privacy/account-deletion.service';
import { reauthSecret } from '../../common/guards/reauth.guard';
import { PrismaService } from '../../prisma/prisma.module';
import {
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

import { EmailCodesService } from './email-codes.service';
import { type GoogleKey, verifyGoogleIdToken } from './google-id-token';
import { MailService } from '../engage/mail.service';

export type ClientInfo = { userAgent?: string; ip?: string };

const LOCK_EVERY = 5;
const FIRST_LOCK_MS = 15 * 60_000;
const MAX_LOCK_MS = 24 * 60 * 60_000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly codes: EmailCodesService,
    private readonly mail: MailService,
  ) {}

  async register(dto: RegisterDto, client?: ClientInfo) {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Email or phone is required');
    }

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          dto.email ? { email: dto.email } : undefined,
          dto.phone ? { phone: dto.phone } : undefined,
        ].filter(Boolean) as Array<{ email?: string; phone?: string }>,
        deletedAt: null,
      },
    });
    if (existing) {
      throw new BadRequestException('Account already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const userRole = await this.prisma.role.findUnique({
      where: { code: 'USER' },
    });

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        phone: dto.phone,
        displayName: dto.displayName,
        passwordHash,
        roles: userRole ? { create: [{ roleId: userRole.id }] } : undefined,
        streak: { create: {} },
        xp: { create: {} },
      },
    });

    return this.issueTokens(user.id, client);
  }

  async login(dto: LoginDto, client?: ClientInfo) {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Email or phone is required');
    }

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          dto.email ? { email: dto.email } : undefined,
          dto.phone ? { phone: dto.phone } : undefined,
        ].filter(Boolean) as Array<{ email?: string; phone?: string }>,
        deletedAt: null,
      },
    });

    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.isSuspended || !user.isActive) {
      throw new UnauthorizedException('Account is not active');
    }

    this.assertNotLocked(user);
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      await this.countFailure(user.id);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
    });

    return this.issueTokens(user.id, client);
  }

  /** Password re-entry before sensitive staff actions; the token lasts 5 minutes. */
  async reauth(userId: string, sessionId: string, password: string) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user?.passwordHash) {
      throw new BadRequestException('Set a password first with "Forgot password"');
    }
    this.assertNotLocked(user);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      await this.countFailure(userId);
      // 400, not 401: a 401 would make the console think the session ended.
      throw new BadRequestException('Wrong password');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { failedLoginCount: 0, lockedUntil: null } });
    const reauthToken = await this.jwt.signAsync(
      { sub: userId, sid: sessionId },
      { secret: reauthSecret(this.config), expiresIn: '5m' },
    );
    return { reauthToken, expiresIn: 300 };
  }

  private assertNotLocked(user: { lockedUntil?: Date | null }) {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new HttpException(
        'Too many wrong passwords. Try again later or use "Forgot password".',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Every 5th failure locks: 15 minutes, then 30, 60 and so on up to a day. */
  private async countFailure(userId: string) {
    const { failedLoginCount } = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    if (failedLoginCount % LOCK_EVERY !== 0) return;
    const ms = Math.min(FIRST_LOCK_MS * 2 ** (failedLoginCount / LOCK_EVERY - 1), MAX_LOCK_MS);
    await this.prisma.user.update({ where: { id: userId }, data: { lockedUntil: new Date(Date.now() + ms) } });
  }

  /**
   * Sign in with a Google ID token. An existing account is linked only when its
   * email was already verified; otherwise someone could register another
   * person's address first and wait for them to arrive.
   */
  async google(idToken: string, client?: ClientInfo) {
    const clientIds = (this.config.get<string>('GOOGLE_CLIENT_IDS') ?? '').split(',').map((v) => v.trim()).filter(Boolean);
    if (!clientIds.length) throw new ServiceUnavailableException('Google sign-in is not set up');
    const profile = verifyGoogleIdToken(idToken, await this.googleKeys(), clientIds);
    let user = await this.prisma.user.findUnique({ where: { email: profile.email } });
    if (user) {
      if (!user.emailVerified) {
        throw new ConflictException('This email already has an account. Sign in with your password.');
      }
      if (user.isSuspended || !user.isActive || user.deletedAt) {
        throw new UnauthorizedException('Account is not active');
      }
    } else {
      const role = await this.prisma.role.findUnique({ where: { code: 'USER' } });
      user = await this.prisma.user.create({
        data: {
          email: profile.email,
          emailVerified: true,
          displayName: profile.name?.slice(0, 80) ?? 'Learner',
          roles: role ? { create: [{ roleId: role.id }] } : undefined,
          preference: { create: {} },
          streak: { create: {} },
          xp: { create: {} },
        },
      });
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.issueTokens(user.id, client);
  }

  private async googleKeys(): Promise<GoogleKey[]> {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new ServiceUnavailableException('Google sign-in is unavailable');
    return ((await res.json()) as { keys: GoogleKey[] }).keys;
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string; sid: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const session = await this.prisma.userSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!session) throw new UnauthorizedException('Session revoked');

    const hash = this.hashToken(refreshToken);
    if (hash !== session.refreshTokenHash) {
      await this.prisma.userSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    // CAS revoke — only one concurrent refresh wins this session.
    const claimed = await this.prisma.userSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: hash,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) {
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    return this.issueTokens(payload.sub, {
      userAgent: (session.deviceInfo as { userAgent?: string } | null)?.userAgent,
      ip: session.ipAddress ?? undefined,
    }, false);
  }

  async logout(userId: string, sessionId?: string) {
    if (sessionId) {
      await this.prisma.userSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async logoutAll(userId: string) {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true, allSessions: true };
  }

  /** The caller's signed-in devices. */
  async listSessions(userId: string, currentSessionId?: string) {
    const rows = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: { id: true, createdAt: true, lastUsedAt: true, ipAddress: true, deviceInfo: true },
    });
    return rows.map(({ deviceInfo, ...row }) => ({
      ...row,
      userAgent: (deviceInfo as { userAgent?: string } | null)?.userAgent ?? null,
      current: row.id === currentSessionId,
    }));
  }

  async requestOtp(dto: RequestOtpDto) {
    const target = dto.target.trim();
    if (!target) throw new BadRequestException('target is required');

    const last = await this.prisma.otpChallenge.findFirst({
      where: { target, purpose: 'LOGIN' },
      orderBy: { createdAt: 'desc' },
    });
    if (last && Date.now() - last.createdAt.getTime() < 60_000) {
      throw new BadRequestException(
        'OTP resend cooldown active. Try again shortly.',
      );
    }

    const recent = await this.prisma.otpChallenge.count({
      where: {
        target,
        purpose: 'LOGIN',
        createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
      },
    });
    if (recent >= 5) {
      throw new BadRequestException('Too many OTP requests. Try later.');
    }

    // Invalidate outstanding unused challenges for this target.
    await this.prisma.otpChallenge.updateMany({
      where: { target, purpose: 'LOGIN', consumedAt: null },
      data: { consumedAt: new Date() },
    });

    // No SMS/email provider is wired yet. Do not claim delivery success unless
    // explicit OTP debug mode is enabled (non-production only).
    if (!allowOtpDebug(this.config)) {
      throw new ServiceUnavailableException(
        'OTP delivery provider is not configured',
      );
    }

    const code = String(randomInt(100000, 999999));
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.otpChallenge.create({
      data: {
        channel: dto.channel,
        target,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    // Never log OTP. Debug code only when explicitly allowed outside production.
    return { sent: true, debugCode: code, delivery: 'debug' as const };
  }

  async verifyOtp(dto: VerifyOtpDto, client?: ClientInfo) {
    const target = dto.target.trim();
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        target,
        purpose: 'LOGIN',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }
    if (challenge.attempts >= 5) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      throw new UnauthorizedException('OTP attempts exceeded');
    }

    const ok = await bcrypt.compare(dto.code, challenge.codeHash);
    if (!ok) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts: { increment: 1 },
        consumedAt: new Date(),
      },
    });

    const isEmail = target.includes('@');
    let user = await this.prisma.user.findFirst({
      where: isEmail ? { email: target } : { phone: target },
    });

    if (!user) {
      const userRole = await this.prisma.role.findUnique({
        where: { code: 'USER' },
      });
      user = await this.prisma.user.create({
        data: {
          email: isEmail ? target : undefined,
          phone: isEmail ? undefined : target,
          emailVerified: isEmail,
          phoneVerified: !isEmail,
          roles: userRole ? { create: [{ roleId: userRole.id }] } : undefined,
          streak: { create: {} },
          xp: { create: {} },
        },
      });
    }

    if (user.isSuspended || !user.isActive || user.deletedAt) {
      throw new UnauthorizedException('Account is not active');
    }

    return this.issueTokens(user.id, client);
  }

  /** Same reply whether or not the account exists. */
  async forgotPassword(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase();
    this.codes.assertAvailable();
    const user = await this.findByEmail(email);
    if (!user || user.isSuspended || !user.isActive) return { sent: true };
    const { debugCode } = await this.codes.send(email, 'RESET', user.id);
    return { sent: true, ...(debugCode ? { debugCode } : {}) };
  }

  async resetPassword(rawEmail: string, code: string, password: string) {
    const email = rawEmail.trim().toLowerCase();
    await this.codes.consume(email, 'RESET', code);
    const user = await this.findByEmail(email);
    if (!user || user.isSuspended || !user.isActive) {
      throw new UnauthorizedException('Account is not active');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(password, 12), emailVerified: true, failedLoginCount: 0, lockedUntil: null },
    });
    await this.prisma.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { reset: true };
  }

  private findByEmail(email: string) {
    return this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
    });
  }

  private async issueTokens(userId: string, client?: ClientInfo, alert = true) {
    const sessionId = randomUUID();
    const accessTtl = this.config.get<string>('JWT_ACCESS_TTL', '15m');
    const refreshTtl = this.config.get<string>('JWT_REFRESH_TTL', '30d');
    const refreshMs = parseTtlToMs(refreshTtl, 30 * 24 * 60 * 60 * 1000);

    const accessToken = await this.jwt.signAsync(
      { sub: userId, sid: sessionId },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: accessTtl as JwtSignOptions['expiresIn'],
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: userId, sid: sessionId },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: refreshTtl as JwtSignOptions['expiresIn'],
      },
    );

    const userAgent = client?.userAgent?.slice(0, 300);
    const fingerprint = userAgent ? this.hashToken(userAgent) : undefined;
    if (alert && fingerprint) await this.alertIfNewDevice(userId, fingerprint, userAgent!);

    await this.prisma.userSession.create({
      data: {
        ...(fingerprint ? { deviceInfo: { userAgent, fingerprint } } : {}),
        ipAddress: client?.ip,
        id: sessionId,
        userId,
        refreshTokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshMs),
      },
    });

    const account = await this.prisma.user.findFirst({
      where: { id: userId },
      select: { deletionRequestedAt: true },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: accessTtl,
      // The app offers to keep the account (FR-AUTH-09).
      ...(account?.deletionRequestedAt
        ? { deletionPendingAt: removalDate(account.deletionRequestedAt).toISOString() }
        : {}),
    };
  }

  /** Mail failures never block a sign-in; a first sign-in is not news. */
  private async alertIfNewDevice(userId: string, fingerprint: string, userAgent: string) {
    try {
      const sessions = await this.prisma.userSession.findMany({
        where: { userId },
        select: { deviceInfo: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      const seen = sessions
        .map((s) => (s.deviceInfo as { fingerprint?: string } | null)?.fingerprint)
        .filter(Boolean);
      if (!seen.length || seen.includes(fingerprint)) return;
      const user = await this.prisma.user.findFirst({ where: { id: userId }, select: { email: true } });
      if (!user?.email) return;
      // Not awaited: a slow mail server must not slow the sign-in.
      void this.mail
        .send({
          to: user.email,
          subject: 'New sign-in to your Sargow account',
          text: `Your account was just signed in to from a device we have not seen before.\n\n${userAgent}\n\nIf this was not you, use "Forgot password" now: it signs every device out.`,
        })
        .catch(() => undefined);
    } catch {
      // the alert is best effort
    }
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
