import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { DailyLoopScheduler } from './daily-loop.scheduler';

export const DAILY_LOOP_JOBS = ['parent-cards', 'close-day'] as const;

export class RunDailyLoopJobDto {
  @IsIn(DAILY_LOOP_JOBS)
  job!: (typeof DAILY_LOOP_JOBS)[number];
}

/** Runs the nightly jobs on demand, for dev without Redis or cron. */
@ApiTags('Daily loop admin')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('notification.send')
@Controller('admin/daily-loop')
export class DailyLoopAdminController {
  constructor(private readonly scheduler: DailyLoopScheduler) {}

  @Post('run')
  async run(@Body() dto: RunDailyLoopJobDto) {
    if (dto.job === 'parent-cards') {
      return { job: dto.job, ...(await this.scheduler.sendParentCards()) };
    }
    return { job: dto.job, ...(await this.scheduler.closeYesterday()) };
  }
}
