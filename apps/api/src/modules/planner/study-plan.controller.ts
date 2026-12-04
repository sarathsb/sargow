import { Body, Controller, Delete, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import {
  CreateStudyPlanDto,
  UpdateStudyPlanDto,
} from './dto/study-plan.dto';
import { StudyPlanService } from './study-plan.service';

type AuthUser = { id: string };

@ApiTags('study-plan')
@ApiBearerAuth()
@Controller('me/study-plan')
export class StudyPlanController {
  constructor(private readonly plans: StudyPlanService) {}

  /** The learner's plan with progress, or null when there is none yet. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.plans.get(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStudyPlanDto) {
    return this.plans.create(user.id, dto);
  }

  /** Plan what is left from today; missed days are planned again. The nightly job does the same. */
  @Post('replan')
  replan(@CurrentUser() user: AuthUser) {
    return this.plans.replan(user.id);
  }

  /** `{ filename, ics }`: the unfinished plan and exam dates as a calendar file. */
  @Get('calendar')
  calendar(@CurrentUser() user: AuthUser) {
    return this.plans.calendar(user.id);
  }

  /** Today and the next six days. */
  @Get('week')
  week(@CurrentUser() user: AuthUser) {
    return this.plans.week(user.id);
  }

  /** Chapters of the plan's subjects, studied or not, with the item to tick. */
  @Get('chapters')
  chapters(@CurrentUser() user: AuthUser) {
    return this.plans.chapters(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateStudyPlanDto) {
    return this.plans.update(user.id, dto);
  }

  @Delete()
  remove(@CurrentUser() user: AuthUser) {
    return this.plans.remove(user.id);
  }
}
