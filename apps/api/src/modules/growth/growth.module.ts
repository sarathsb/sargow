import { Module } from '@nestjs/common';
import { AdminGrowthController, GrowthController } from './growth.controller';
import { GrowthService } from './growth.service';

@Module({
  controllers: [GrowthController, AdminGrowthController],
  providers: [GrowthService],
  exports: [GrowthService],
})
export class GrowthModule {}
