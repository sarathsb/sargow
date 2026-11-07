import { Module } from '@nestjs/common';
import { LeaderboardsController } from './leaderboards.controller';
import { LeaderboardsScheduler } from './leaderboards.scheduler';
import { LeaderboardsService } from './leaderboards.service';

@Module({
  controllers: [LeaderboardsController],
  providers: [LeaderboardsService, LeaderboardsScheduler],
  exports: [LeaderboardsService],
})
export class LeaderboardsModule {}
