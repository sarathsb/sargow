import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.module';
import { assertActiveParentOf } from '../family/family-access';
import { StudyPlanService } from './study-plan.service';

/** A malformed child id is just another child you cannot see: 404, never 400/500. */
const childIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Not found'),
});

@ApiTags('family')
@ApiBearerAuth()
@Controller('family/children')
export class ParentStudyPlanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: StudyPlanService,
  ) {}

  /** A linked child's plan: progress, exam dates, today's tasks. Null when the child has no plan. */
  @Get(':studentUserId/study-plan')
  async studyPlan(
    @CurrentUser() user: { id: string },
    @Param('studentUserId', childIdPipe) studentUserId: string,
  ) {
    await assertActiveParentOf(this.prisma, user.id, studentUserId);
    return this.plans.forParent(studentUserId);
  }
}
