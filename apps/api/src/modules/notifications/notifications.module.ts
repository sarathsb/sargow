import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { NotificationWorker } from '../queue/notification.worker';
import { ReportsModule } from '../reports/reports.module';
import { FcmClient } from './fcm.client';
import { NotificationSettingsController } from './notification-settings.controller';
import { NotificationSettingsService } from './notification-settings.service';
import { RealtimeService } from './realtime.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { RemindersService } from './reminders.service';

@Module({
  imports: [OrganizationsModule, ReportsModule, ScheduleModule.forRoot()],
  controllers: [NotificationsController, NotificationSettingsController],
  providers: [
    FcmClient,
    NotificationSettingsService,
    RealtimeService,
    NotificationsService,
    RemindersService,
    NotificationWorker,
    TenantGuard,
  ],
  exports: [
    NotificationsService,
    RemindersService,
    FcmClient,
    NotificationSettingsService,
  ],
})
export class NotificationsModule {}
