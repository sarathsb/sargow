import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { isIsolatedLocal } from '../../config/production-config';

/**
 * Email over SMTP (D8: Brevo in production, Mailpit in dev). The provider is
 * swapped by env only. A deployed service without SMTP_HOST fails closed: send() throws
 * and the caller records the delivery as failed.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transport: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private host() {
    const host = this.config.get<string>('SMTP_HOST');
    if (host) return host;
    // A deployed service without SMTP_HOST has no way to deliver, so say so.
    if (!isIsolatedLocal(this.config)) return null;
    return 'localhost'; // Mailpit from infra/docker-compose.yml
  }

  isConfigured() {
    return this.host() !== null;
  }

  /** Brevo's free tier allows 300 a day; campaigns stop at this cap and resume the next day. */
  dailyCap() {
    return Number(this.config.get<string>('MAIL_DAILY_CAP') ?? 300) || 300;
  }

  private getTransport() {
    if (this.transport) return this.transport;
    const host = this.host();
    if (!host) throw new Error('Email is not configured (SMTP_HOST missing)');
    const user = this.config.get<string>('SMTP_USER');
    this.transport = nodemailer.createTransport({
      host,
      port: Number(
        this.config.get<string>('SMTP_PORT') ??
          (this.config.get('SMTP_HOST') ? 587 : 1025),
      ),
      secure: this.config.get<string>('SMTP_SECURE') === 'true',
      auth: user
        ? { user, pass: this.config.get<string>('SMTP_PASS') ?? '' }
        : undefined,
    });
    return this.transport;
  }

  async send(msg: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }) {
    const from =
      this.config.get<string>('MAIL_FROM') ?? 'Sargow <no-reply@sargow.local>';
    await this.getTransport().sendMail({ from, ...msg });
    this.logger.debug(`Mail sent to ${msg.to.replace(/(.).*@/, '$1***@')}`);
  }
}
