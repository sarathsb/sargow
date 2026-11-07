import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LeaderboardsService } from './leaderboards.service';

/** Isolated so unit tests can import LeaderboardsService without ESM cron deps. */
@Injectable()
export class LeaderboardsScheduler {
  constructor(private readonly leaderboards: LeaderboardsService) {}

  @Cron(CronExpression.EVERY_HOUR)
  handleHourly() {
    return this.leaderboards.scheduledRecompute();
  }
}
