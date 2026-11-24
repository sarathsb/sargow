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
import { TodayService } from './today.service';

/** A malformed child id is just another child you cannot see: 404, never 400/500. */
const childIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('Not found'),
});

@ApiTags('family')
@ApiBearerAuth()
@Controller('family/children')
export class ParentViewController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly todayService: TodayService,
  ) {}

  @Get(':studentUserId/today')
  async today(
    @CurrentUser() user: { id: string },
    @Param('studentUserId', childIdPipe) studentUserId: string,
  ) {
    await assertActiveParentOf(this.prisma, user.id, studentUserId);
    return this.todayService.forChild(studentUserId);
  }

  @Get(':studentUserId/week')
  async week(
    @CurrentUser() user: { id: string },
    @Param('studentUserId', childIdPipe) studentUserId: string,
  ) {
    await assertActiveParentOf(this.prisma, user.id, studentUserId);
    return this.todayService.weekFor(studentUserId);
  }
}
