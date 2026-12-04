import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomInt, randomUUID } from 'crypto';
import { allowOtpDebug } from '../../config/production-config';
import { parseTtlToMs } from '../../config/ttl';
import { removalDate } from '../privacy/account-deletion.service';
import { PrismaService } from '../../prisma/prisma.module';
import {
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

import { EmailCodesService } from './email-codes.service';
import { type GoogleKey, verifyGoogleIdToken } from './google-id-token';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly codes: EmailCodesService,
  ) {}

  async register(dto: RegisterDto) {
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

    return this.issueTokens(user.id);
  }

  async login(dto: LoginDto) {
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

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueTokens(user.id);
  }

  /**
   * Sign in with a Google ID token. An existing account is linked only when its
   * email was already verified; otherwise someone could register another
   * person's address first and wait for them to arrive.
   */
  async google(idToken: string) {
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
    return this.issueTokens(user.id);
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

    return this.issueTokens(payload.sub);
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

  async verifyOtp(dto: VerifyOtpDto) {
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

    return this.issueTokens(user.id);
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
      data: { passwordHash: await bcrypt.hash(password, 12), emailVerified: true },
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

  private async issueTokens(userId: string) {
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

    await this.prisma.userSession.create({
      data: {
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

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
