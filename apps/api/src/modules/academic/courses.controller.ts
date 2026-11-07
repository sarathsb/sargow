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
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import {
  CurrentTenant,
  CurrentUser,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import { CoursesService } from './courses.service';
import {
  AcademicQueryDto,
  CreateCourseDto,
  UpdateCourseDto,
} from './dto/academic.dto';

type AuthUser = { id: string };

@ApiTags('courses')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/courses')
export class CoursesController {
  constructor(private readonly courses: CoursesService) {}

  @RequireOrgPermissions('course.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AcademicQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.courses.list(tenant.organizationId, query);
  }

  @RequireOrgPermissions('course.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateCourseDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.courses.create(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('course.update')
  @Patch(':courseId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('courseId', ParseUUIDPipe) courseId: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.courses.update(
      tenant.organizationId,
      courseId,
      dto,
      user.id,
    );
  }
}
