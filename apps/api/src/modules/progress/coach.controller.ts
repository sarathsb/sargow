import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { CoachService } from './coach.service';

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
}
