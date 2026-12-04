import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  AdminExamNoticesController,
  ExamNoticesController,
} from './exam-notices.controller';
import { ExamNoticesService } from './exam-notices.service';

@Module({
  imports: [NotificationsModule],
  controllers: [ExamNoticesController, AdminExamNoticesController],
  providers: [ExamNoticesService],
})
export class ExamNoticesModule {}
