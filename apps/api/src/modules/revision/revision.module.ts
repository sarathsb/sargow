import { Module } from '@nestjs/common';
import {
  AdminRevisionController,
  RevisionController,
} from './revision.controller';
import { RevisionService } from './revision.service';

@Module({
  controllers: [RevisionController, AdminRevisionController],
  providers: [RevisionService],
})
export class RevisionModule {}
