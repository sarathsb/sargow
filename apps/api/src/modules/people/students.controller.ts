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
import {
  CreateStudentDto,
  PeopleQueryDto,
  UpdateStudentDto,
} from './dto/people.dto';
import { StudentsService } from './students.service';

type AuthUser = { id: string };

@ApiTags('students')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @RequireOrgPermissions('student.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PeopleQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.students.list(tenant.organizationId, tenant, query);
  }

  @RequireOrgPermissions('student.read')
  @Get('me')
  me(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.students.me(tenant.organizationId, tenant);
  }

  @RequireOrgPermissions('student.read')
  @Get(':studentId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.students.get(tenant.organizationId, studentId, tenant);
  }

  @RequireOrgPermissions('student.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateStudentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.students.create(tenant.organizationId, dto, user.id, tenant);
  }

  @RequireOrgPermissions('student.update')
  @Patch(':studentId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.students.update(
      tenant.organizationId,
      studentId,
      dto,
      user.id,
    );
  }
}
