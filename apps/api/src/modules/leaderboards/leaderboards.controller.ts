import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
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

  @ApiBearerAuth()
  @RequiresConsent()
  @Get()
  list(@Query() query: LeaderboardQuery) {
    return this.leaderboards.listWithUsers({
      period: query.period,
      periodKey: query.periodKey,
      examId: query.examId,
    });
  }
}
