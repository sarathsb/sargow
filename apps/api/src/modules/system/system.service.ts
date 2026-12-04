import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.module';

export type Maintenance = {
  enabled: boolean;
  message: { en: string; ml?: string };
};
export type Settings = {
  maintenance: Maintenance;
  general: { supportEmail: string };
};

const DEFAULTS: Settings = {
  maintenance: {
    enabled: false,
    message: { en: 'We are doing some work. Please try again soon.' },
  },
  general: { supportEmail: '' },
};

/** How long one instance trusts its copy; other instances follow within this. */
const CACHE_MS = 10_000;

@Injectable()
export class SystemService {
  private cache?: { at: number; value: Settings };

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {}

  async settings(): Promise<Settings> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS)
      return this.cache.value;
    const rows = await this.prisma.systemSetting.findMany();
    const stored = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const value = {
      maintenance: {
        ...DEFAULTS.maintenance,
        ...(stored.maintenance as object),
      },
      general: { ...DEFAULTS.general, ...(stored.general as object) },
    };
    this.cache = { at: Date.now(), value };
    return value;
  }

  /** Settings plus which integrations have keys. Key values are never returned. */
  async get() {
    const has = (...keys: string[]) =>
      keys.every((k) => !!this.config.get<string>(k));
    return {
      ...(await this.settings()),
      integrations: {
        email: has('SMTP_HOST'),
        payments: has(
          'RAZORPAY_KEY_ID',
          'RAZORPAY_KEY_SECRET',
          'RAZORPAY_WEBHOOK_SECRET',
        ),
        push: has('FCM_PROJECT_ID', 'FCM_SERVICE_ACCOUNT_JSON'),
        googleSignIn: has('GOOGLE_CLIENT_IDS'),
        fileStorage: has(
          'S3_BUCKET',
          'S3_ACCESS_KEY_ID',
          'S3_SECRET_ACCESS_KEY',
        ),
      },
    };
  }

  async update(
    changes: Partial<Settings>,
    actor: { id: string; ip?: string; userAgent?: string },
  ) {
    const before = await this.settings();
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) continue;
      const json = JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
      await this.prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: json },
        update: { value: json },
      });
    }
    this.cache = undefined;
    await this.audit.log({
      actorId: actor.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'SystemSetting',
      entityId: Object.keys(changes).join(',') || 'none',
      before,
      after: changes,
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
    return this.get();
  }
}
