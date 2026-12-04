import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { studyDayBounds } from '../progress/learner-tracking';

export const SETTINGS_KEY = 'notifications.settings';
const CACHE_MS = 30_000;

export type NotificationSettings = {
  /** Phone push for automatic and app-triggered notifications. Campaigns are sent from their own page. */
  pushEnabled: boolean;
  /** Tell open apps over the socket that something new arrived. */
  instantEnabled: boolean;
  examReminders: { enabled: boolean; hours: number[] };
  parentCards: { enabled: boolean; hour: number };
  weeklyReport: { enabled: boolean; hour: number };
  instituteReminders: { enabled: boolean };
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  pushEnabled: true,
  instantEnabled: true,
  examReminders: { enabled: true, hours: [8, 13, 18] },
  parentCards: { enabled: true, hour: 21 },
  weeklyReport: { enabled: true, hour: 18 },
  instituteReminders: { enabled: true },
};

/** Whole IST hour, 0-23. */
export function istHour(now: Date): number {
  return Math.floor(
    (now.getTime() - studyDayBounds(now).start.getTime()) / 3_600_000,
  );
}

/** Admin-managed settings, kept as one feature_flags row. */
@Injectable()
export class NotificationSettingsService {
  private cached?: { at: number; value: NotificationSettings };

  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<NotificationSettings> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS)
      return this.cached.value;
    const row = await this.prisma.featureFlag.findUnique({
      where: { key: SETTINGS_KEY },
    });
    const stored = (row?.rules ?? {}) as Partial<NotificationSettings>;
    const value = { ...DEFAULT_SETTINGS, ...stored };
    this.cached = { at: Date.now(), value };
    return value;
  }

  async save(value: NotificationSettings): Promise<NotificationSettings> {
    const rules = value as unknown as Prisma.InputJsonValue;
    await this.prisma.featureFlag.upsert({
      where: { key: SETTINGS_KEY },
      create: {
        key: SETTINGS_KEY,
        description:
          'Notification settings (edit under Engagement, Push settings)',
        enabled: true,
        rules,
      },
      update: { rules },
    });
    this.cached = { at: Date.now(), value };
    return value;
  }
}
