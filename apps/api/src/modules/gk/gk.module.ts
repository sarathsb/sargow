import { Module } from '@nestjs/common';
import { AdminGkController, GkController } from './gk.controller';
import { GkService } from './gk.service';

@Module({
  controllers: [GkController, AdminGkController],
  providers: [GkService],
})
export class GkModule {}
