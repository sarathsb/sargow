import { Module } from '@nestjs/common';
import { FamilyModule } from '../family/family.module';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';

@Module({
  imports: [FamilyModule],
  controllers: [RolesController],
  providers: [RolesService],
})
export class DailyLoopModule {}
