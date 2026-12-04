import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  AdminRevisionController,
  RevisionController,
} from './revision.controller';
import { RevisionReminders } from './revision.reminders';
import { RevisionService } from './revision.service';

@Module({
  imports: [NotificationsModule],
  controllers: [RevisionController, AdminRevisionController],
  providers: [RevisionService, RevisionReminders],
})
export class RevisionModule {}
