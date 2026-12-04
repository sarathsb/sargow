import { Module } from '@nestjs/common';
import {
  AdminExamChecklistController,
  ExamChecklistController,
} from './exam-checklist.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamReminderScheduler } from './exam-reminder.scheduler';
import { ParentStudyPlanController } from './parent-study-plan.controller';
import { PlannerController } from './planner.controller';
import { PlannerService } from './planner.service';
import { StudyPlanController } from './study-plan.controller';
import { StudyPlanScheduler } from './study-plan.scheduler';
import { StudyPlanService } from './study-plan.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    PlannerController,
    StudyPlanController,
    ParentStudyPlanController,
    ExamChecklistController,
    AdminExamChecklistController,
  ],
  providers: [
    PlannerService,
    StudyPlanService,
    StudyPlanScheduler,
    ExamReminderScheduler,
  ],
  exports: [PlannerService, StudyPlanService],
})
export class PlannerModule {}
