import { RequireReauth } from '../../common/guards/reauth.guard';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TeacherStatus } from '@prisma/client';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  AdminBookingQueryDto,
  AdminReviewQueryDto,
  AdminScheduleClassDto,
  AdminSessionQueryDto,
  AdminTeacherQueryDto,
  CancelDto,
  ModerateReviewDto,
  RefundProcessedDto,
  TeacherDecisionDto,
} from './dto/live.dto';
import { LiveClassesService } from './live-classes.service';
import { LiveEnabledGuard } from './live-enabled.guard';
import { TeachersService } from './teachers.service';

type AuthUser = { id: string };

@ApiTags('admin-live')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin')
export class AdminLiveController {
  constructor(
    private readonly teachers: TeachersService,
    private readonly live: LiveClassesService,
  ) {}

  @RequirePermissions('teacher.verify')
  @Get('teachers')
  teacherList(@Query() query: AdminTeacherQueryDto) {
    return this.teachers.adminList(query);
  }

  @RequirePermissions('teacher.verify')
  @Post('teachers/:id/status')
  async decide(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TeacherDecisionDto,
  ) {
    const teacher = await this.teachers.decide(
      id,
      dto.status,
      dto.reason,
      user.id,
    );
    const cancelled =
      dto.status === TeacherStatus.SUSPENDED
        ? await this.live.suspendTeacher(id, user.id, dto.reason ?? '')
        : 0;
    return { teacher, sessionsCancelled: cancelled };
  }

  @RequirePermissions('live.manage')
  @Get('live-sessions')
  sessions(@Query() query: AdminSessionQueryDto) {
    return this.live.adminSessions(query);
  }

  @RequirePermissions('live.manage')
  @UseGuards(LiveEnabledGuard)
  @Post('live-sessions')
  schedule(@CurrentUser() user: AuthUser, @Body() dto: AdminScheduleClassDto) {
    const { teacherId, ...rest } = dto;
    return this.live.adminSchedule(user.id, teacherId, rest);
  }

  @RequirePermissions('live.manage')
  @Post('live-sessions/:id/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDto,
  ) {
    return this.live.cancelSession(
      id,
      'ADMIN',
      user.id,
      dto.reason || 'Cancelled by Sargow',
    );
  }

  @RequirePermissions('live.manage')
  @Get('live-bookings')
  bookings(@Query() query: AdminBookingQueryDto) {
    return this.live.adminBookings(query);
  }

  @RequireReauth()
  @RequirePermissions('live.manage')
  @Post('live-bookings/:id/refund-processed')
  refunded(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundProcessedDto,
  ) {
    return this.live.markRefunded(id, dto.reference);
  }

  @RequirePermissions('review.moderate')
  @Get('teacher-reviews')
  reviews(@Query() query: AdminReviewQueryDto) {
    return this.teachers.adminReviews(query);
  }

  @RequirePermissions('review.moderate')
  @Patch('teacher-reviews/:id')
  moderate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateReviewDto,
  ) {
    return this.teachers.moderateReview(id, dto.status);
  }
}
