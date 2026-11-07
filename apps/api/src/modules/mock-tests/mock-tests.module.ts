import { Module } from '@nestjs/common';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { MockTestsController } from './mock-tests.controller';
import { MockTestsService } from './mock-tests.service';

@Module({
  imports: [SubscriptionsModule, LeaderboardsModule],
  controllers: [MockTestsController],
  providers: [MockTestsService],
  exports: [MockTestsService],
})
export class MockTestsModule {}
