import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WrittenController } from './written.controller';
import { WrittenService } from './written.service';

@Module({
  imports: [SubscriptionsModule],
  controllers: [WrittenController],
  providers: [WrittenService],
})
export class WrittenModule {}
