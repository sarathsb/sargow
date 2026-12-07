import { Module } from '@nestjs/common';
import { CoachController } from './coach.controller';
import { BadgesService } from './badges.service';
import { CoachService } from './coach.service';
import { ProgressController } from './progress.controller';
import { ProgressService } from './progress.service';

@Module({
  controllers: [ProgressController, CoachController],
  providers: [ProgressService, CoachService, BadgesService],
  exports: [ProgressService],
})
export class ProgressModule {}
