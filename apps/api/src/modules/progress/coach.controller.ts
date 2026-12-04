import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { IsString, MaxLength } from 'class-validator';
import { CoachService } from './coach.service';

class FinalPlanDto {
  @IsString()
  @MaxLength(120)
  trackSlug!: string;
}

/** The signed-in learner's own study suggestions. */
@ApiTags('coach')
@ApiBearerAuth()
@Controller('me/coach')
export class CoachController {
  constructor(private readonly coach: CoachService) {}

  @Get()
  get(@CurrentUser() user: { id: string }) {
    return this.coach.get(user.id);
  }

  @Post('week-plan')
  weekPlan(@CurrentUser() user: { id: string }) {
    return this.coach.makeWeekPlan(user.id);
  }

  @Post('final-plan')
  finalPlan(@CurrentUser() user: { id: string }, @Body() dto: FinalPlanDto) {
    return this.coach.makeFinalPlan(user.id, dto.trackSlug);
  }
}
