import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { EngageModule } from '../engage/engage.module';
import { FamilyModule } from '../family/family.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { DailyLoopAdminController } from './daily-loop-admin.controller';
import { DailyLoopScheduler } from './daily-loop.scheduler';
import { ParentViewController } from './parent-view.controller';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { StudyTimeController } from './study-time.controller';
import { StudyTimeService } from './study-time.service';
import { TeacherTodayController } from './teacher-today.controller';
import { TeacherTodayService } from './teacher-today.service';
import { TodayController } from './today.controller';
import { TodayService } from './today.service';

@Module({
  imports: [EngageModule, FamilyModule, OrganizationsModule, NotificationsModule],
  controllers: [
    RolesController,
    StudyTimeController,
    TodayController,
    ParentViewController,
    TeacherTodayController,
    DailyLoopAdminController,
  ],
  providers: [
    RolesService,
    StudyTimeService,
    TodayService,
    TeacherTodayService,
    DailyLoopScheduler,
    TenantGuard,
  ],
})
export class DailyLoopModule {}
