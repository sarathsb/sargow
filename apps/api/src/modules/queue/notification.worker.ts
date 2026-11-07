import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationKind } from '@prisma/client';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { NotificationsService } from '../notifications/notifications.service';
import { RemindersService } from '../notifications/reminders.service';
import { ReportsService } from '../reports/reports.service';
import { QUEUE_NAMES } from './queue.constants';

/**
 * In-process BullMQ worker (same API process or dedicated worker entrypoint).
 */
@Injectable()
export class NotificationWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationWorker.name);
  private workers: Worker[] = [];
  private connection: IORedis | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly reminders: RemindersService,
    private readonly reports: ReportsService,
  ) {}

  async onModuleInit() {
    const redisUrl = this.config.get<string>('REDIS_URL');
    const enabled = this.config.get<string>('QUEUE_ENABLED', 'auto');
    if (!redisUrl || enabled === 'false') return;

    try {
      this.connection = new IORedis(redisUrl, {
        maxRetriesPerRequest: null,
      });
      await this.connection.ping();

      this.workers.push(
        new Worker(
          QUEUE_NAMES.REMINDERS,
          async () => this.reminders.dispatchDueReminders(),
          { connection: this.connection.duplicate() },
        ),
        new Worker(
          QUEUE_NAMES.NOTIFICATIONS,
          async (job) => {
            const data = job.data as {
              organizationId: string;
              userIds: string[];
              title: string;
              body: string;
              kind?: NotificationKind;
              announcementId?: string;
              relatedEntityType?: string;
              relatedEntityId?: string;
              data?: Record<string, string>;
            };
            return this.notifications.notifyUsers({
              organizationId: data.organizationId,
              userIds: data.userIds,
              kind: data.kind ?? NotificationKind.GENERAL,
              title: data.title,
              body: data.body,
              announcementId: data.announcementId,
              relatedEntityType: data.relatedEntityType,
              relatedEntityId: data.relatedEntityId,
              data: data.data,
            });
          },
          { connection: this.connection.duplicate() },
        ),
        new Worker(
          QUEUE_NAMES.CAMPAIGNS,
          async (job) => {
            const data = job.data as {
              organizationId: string;
              userIds: string[];
              title: string;
              body: string;
              kind?: NotificationKind;
              announcementId?: string;
              relatedEntityType?: string;
              relatedEntityId?: string;
              data?: Record<string, string>;
            };
            return this.notifications.notifyUsers({
              organizationId: data.organizationId,
              userIds: data.userIds,
              kind: data.kind ?? NotificationKind.ANNOUNCEMENT,
              title: data.title,
              body: data.body,
              announcementId: data.announcementId,
              relatedEntityType: data.relatedEntityType,
              relatedEntityId: data.relatedEntityId,
              data: data.data,
            });
          },
          { connection: this.connection.duplicate() },
        ),
        new Worker(
          QUEUE_NAMES.REPORTS,
          async (job) => {
            const data = job.data as {
              organizationId: string;
              type: 'students' | 'dashboard';
            };
            // Queued exports are org-wide (enqueue restricted to org-wide tenants).
            const csv =
              data.type === 'dashboard'
                ? await this.reports.exportDashboardCsvOrgWide(
                    data.organizationId,
                  )
                : await this.reports.exportStudentsCsvOrgWide(
                    data.organizationId,
                  );
            return {
              organizationId: data.organizationId,
              type: data.type,
              bytes: Buffer.byteLength(csv, 'utf8'),
              generatedAt: new Date().toISOString(),
            };
          },
          { connection: this.connection.duplicate() },
        ),
      );
      this.logger.log('Notification / campaign / report workers started');
    } catch (err) {
      this.logger.warn(
        `Workers not started: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  async onModuleDestroy() {
    await Promise.all(
      this.workers.map((w) => w.close().catch(() => undefined)),
    );
    await this.connection?.quit().catch(() => undefined);
  }
}
