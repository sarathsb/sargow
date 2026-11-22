import { Module } from '@nestjs/common';
import { FamilyModule } from '../family/family.module';
import { ParentViewController } from './parent-view.controller';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { StudyTimeController } from './study-time.controller';
import { StudyTimeService } from './study-time.service';
import { TodayController } from './today.controller';
import { TodayService } from './today.service';

@Module({
  imports: [FamilyModule],
  controllers: [
    RolesController,
    StudyTimeController,
    TodayController,
    ParentViewController,
  ],
  providers: [RolesService, StudyTimeService, TodayService],
})
export class DailyLoopModule {}
