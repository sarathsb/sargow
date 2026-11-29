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
import { BatchesService } from './batches.service';
import {
  AcademicQueryDto,
  AssignTeacherDto,
  CreateBatchDto,
  EnrollStudentDto,
  UpdateBatchDto,
} from './dto/academic.dto';

type AuthUser = { id: string };

@ApiTags('batches')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/batches')
export class BatchesController {
  constructor(private readonly batches: BatchesService) {}

  @RequireOrgPermissions('batch.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AcademicQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.list(tenant.organizationId, query, tenant);
  }

  @RequireOrgPermissions('batch.read')
  @Get(':batchId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.get(tenant.organizationId, batchId, tenant);
  }

  @RequireOrgPermissions('assessment.read')
  @Get(':batchId/syllabus')
  syllabus(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.syllabus(tenant.organizationId, batchId, tenant);
  }

  @RequireOrgPermissions('batch.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateBatchDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.create(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('batch.update')
  @Patch(':batchId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: UpdateBatchDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.update(tenant.organizationId, batchId, dto, user.id);
  }

  @RequireOrgPermissions('batch.assignTeacher')
  @Post(':batchId/teachers')
  assignTeacher(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: AssignTeacherDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.assignTeacher(
      tenant.organizationId,
      batchId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('student.update')
  @Post(':batchId/students')
  enrollStudent(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @Body() dto: EnrollStudentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.batches.enrollStudent(
      tenant.organizationId,
      batchId,
      dto,
      user.id,
    );
  }
}
