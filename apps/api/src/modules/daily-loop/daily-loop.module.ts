import { Module } from '@nestjs/common';
import { FamilyModule } from '../family/family.module';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { StudyTimeController } from './study-time.controller';
import { StudyTimeService } from './study-time.service';

@Module({
  imports: [FamilyModule],
  controllers: [RolesController, StudyTimeController],
  providers: [RolesService, StudyTimeService],
})
export class DailyLoopModule {}
