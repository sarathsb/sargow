import {
  Body,
  ConflictException,
  Controller,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { DailyLoopScheduler } from './daily-loop.scheduler';

import { studyDayBounds } from '../progress/learner-tracking';

const SEND_FROM_MS = 21 * 3_600_000;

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
      // An early run would use up the day's cardKey and send a part-day card.
      const now = new Date();
      const sinceMidnight = now.getTime() - studyDayBounds(now).start.getTime();
      if (
        process.env.NODE_ENV === 'production' &&
        sinceMidnight < SEND_FROM_MS
      ) {
        throw new ConflictException({
          code: 'TOO_EARLY',
          message: 'Parent cards can only be sent from 9 pm IST',
        });
      }
      return { job: dto.job, ...(await this.scheduler.sendParentCards()) };
    }
    return { job: dto.job, ...(await this.scheduler.closeYesterday()) };
  }
}
