import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { RequiresConsent } from '../../common/decorators/requires-consent.decorator';
import { KERALA_DISTRICTS } from './districts';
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

  @IsOptional()
  @IsIn(KERALA_DISTRICTS)
  district?: string;
}

@ApiTags('leaderboard')
@Controller('leaderboard')
export class LeaderboardsController {
  constructor(private readonly leaderboards: LeaderboardsService) {}

  @ApiBearerAuth()
  @RequiresConsent()
  @Get()
  list(@Query() query: LeaderboardQuery, @CurrentUser() user: { id: string }) {
    if (query.district) {
      return this.leaderboards.listDistrict({
        period: query.period,
        periodKey: query.periodKey,
        examId: query.examId,
        district: query.district,
        viewerId: user.id,
      });
    }
    return this.leaderboards.listWithUsers({
      period: query.period,
      periodKey: query.periodKey,
      examId: query.examId,
      viewerId: user.id,
    });
  }
}
