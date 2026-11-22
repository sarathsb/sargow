import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { QuizzesModule } from '../quizzes/quizzes.module';
import { QuickQuizService } from './quick-quiz.service';
import { ScheduledAssessmentsController } from './scheduled-assessments.controller';
import { ScheduledAssessmentsService } from './scheduled-assessments.service';

@Module({
  imports: [OrganizationsModule, QuizzesModule, NotificationsModule],
  controllers: [ScheduledAssessmentsController],
  providers: [ScheduledAssessmentsService, QuickQuizService, TenantGuard],
  exports: [ScheduledAssessmentsService],
})
export class InstituteExamsModule {}
