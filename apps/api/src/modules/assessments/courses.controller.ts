import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import type { Caller } from '../content-admin/content-admin.service';
import {
  CohortDto,
  EnrollDto,
  EnrollmentQueryDto,
  OutlineDto,
  SaveCourseDto,
} from './courses.dto';
import { CoursesService } from './courses.service';

type User = { id: string; roles?: string[]; permissions?: string[] };
const caller = (u: User, req: Request): Caller => ({ ...u, ip: req.ip });

/**
 * Learner courses (catalog_courses). The list and review steps live under
 * admin/content/courses; permissions (catalogCourse.manage, content.read) are checked in the service.
 */
@ApiTags('admin-courses')
@ApiBearerAuth()
@Controller('admin/courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Post()
  create(
    @Body() dto: SaveCourseDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.create(dto, caller(u, req));
  }

  @Get(':id')
  detail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.detail(id, caller(u, req));
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveCourseDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.update(id, dto, caller(u, req));
  }

  @Put(':id/outline')
  outline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OutlineDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.saveOutline(id, dto, caller(u, req));
  }

  @Post(':id/cohorts')
  createCohort(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CohortDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.saveCohort(id, null, dto, caller(u, req));
  }

  @Patch(':id/cohorts/:cohortId')
  updateCohort(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('cohortId', ParseUUIDPipe) cohortId: string,
    @Body() dto: CohortDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.saveCohort(id, cohortId, dto, caller(u, req));
  }

  @Get(':id/enrollments')
  enrollments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: EnrollmentQueryDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.enrollments(id, q, caller(u, req));
  }

  @Post(':id/enrollments')
  enroll(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EnrollDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.enroll(id, dto, caller(u, req));
  }

  @Post(':id/enrollments/:enrollmentId/cancel')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    return this.courses.cancelEnrollment(id, enrollmentId, caller(u, req));
  }
}
