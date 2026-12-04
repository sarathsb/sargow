import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { PrismaService } from '../../prisma/prisma.module';
import { MailService } from '../engage/mail.service';

export type CodePurpose = 'LOGIN' | 'RESET' | 'DELETE';

const TTL_MS = 15 * 60_000;
const COOLDOWN_MS = 60_000;
const WINDOW_MS = 10 * 60_000;
const MAX_SENDS = 5;
const MAX_TRIES = 5;

/** Six-digit codes sent by email. A code only works for the purpose it was sent for. */
@Injectable()
export class EmailCodesService {
  private readonly logger = new Logger(EmailCodesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /** Call before looking the account up, so the failure says nothing about it. */
  assertAvailable() {
    if (!this.mail.isConfigured())
      throw new ServiceUnavailableException('Email is not configured');
  }

  /** Says nothing when rate limited: a different reply would reveal the account. */
  async send(
    email: string,
    purpose: CodePurpose,
    userId?: string,
  ): Promise<void> {
    this.assertAvailable();
    const recent = await this.prisma.otpChallenge.count({
      where: {
        target: email,
        purpose,
        createdAt: { gte: new Date(Date.now() - COOLDOWN_MS) },
      },
    });
    const inWindow = await this.prisma.otpChallenge.count({
      where: {
        target: email,
        purpose,
        createdAt: { gte: new Date(Date.now() - WINDOW_MS) },
      },
    });
    if (recent > 0 || inWindow >= MAX_SENDS) return;

    await this.prisma.otpChallenge.updateMany({
      where: { target: email, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    const code = String(randomInt(100000, 1000000));
    await this.prisma.otpChallenge.create({
      data: {
        userId,
        channel: 'email',
        target: email,
        purpose,
        codeHash: await bcrypt.hash(code, 10),
        expiresAt: new Date(Date.now() + TTL_MS),
      },
    });
    try {
      await this.mail.send({
        to: email,
        subject: 'Your Sargow code',
        text: `Your Sargow code is ${code}. It works once, for 15 minutes.\nIf you did not ask for it, ignore this email.`,
      });
    } catch (err) {
      // The SMTP error text can quote the message, so only its code is logged.
      this.logger.error(
        `Code email failed: ${(err as { code?: string }).code ?? 'send error'}`,
      );
    }
  }

  async consume(
    email: string,
    purpose: CodePurpose,
    code: string,
  ): Promise<void> {
    const invalid = () => new UnauthorizedException('Invalid or expired code');
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        target: email,
        purpose,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge || challenge.attempts >= MAX_TRIES) throw invalid();
    if (!(await bcrypt.compare(code, challenge.codeHash))) {
      await this.prisma.otpChallenge.updateMany({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw invalid();
    }
    // Only one of two simultaneous requests may use it.
    const used = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) throw invalid();
  }
}
