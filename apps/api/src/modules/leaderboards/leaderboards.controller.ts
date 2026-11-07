import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { Public } from '../../common/decorators/auth.decorators';
import {
  LeaderboardsService,
  type LeaderboardPeriod,
} from './leaderboards.service';

class LeaderboardQuery {
  @IsIn(['daily', 'weekly', 'monthly', 'all_time'])
  period!: LeaderboardPeriod;

  @IsOptional()
  @IsString()
  periodKey?: string;

  @IsOptional()
  @IsUUID()
  examId?: string;
}

@ApiTags('leaderboard')
@Controller('leaderboard')
export class LeaderboardsController {
  constructor(private readonly leaderboards: LeaderboardsService) {}

  @Public()
  @Get()
  list(@Query() query: LeaderboardQuery) {
    return this.leaderboards.listWithUsers({
      period: query.period,
      periodKey: query.periodKey,
      examId: query.examId,
    });
  }
}
