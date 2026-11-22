import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.module';
import { assertActiveParentOf } from '../family/family-access';
import { TodayService } from './today.service';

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
    @Param('studentUserId') studentUserId: string,
  ) {
    await assertActiveParentOf(this.prisma, user.id, studentUserId);
    return this.todayService.forChild(studentUserId);
  }

  @Get(':studentUserId/week')
  async week(
    @CurrentUser() user: { id: string },
    @Param('studentUserId') studentUserId: string,
  ) {
    await assertActiveParentOf(this.prisma, user.id, studentUserId);
    return this.todayService.weekFor(studentUserId);
  }
}
