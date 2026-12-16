import { Module } from '@nestjs/common';
import { AdminGroupsController } from './admin-groups.controller';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { GroupsService } from './groups.service';

@Module({
  controllers: [ExamsController, AdminGroupsController],
  providers: [ExamsService, GroupsService],
  exports: [ExamsService, GroupsService],
})
export class ExamsModule {}
