import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsUUID,
  Matches,
} from 'class-validator';
import {
  CurrentTenant,
  RequireOrgPermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  assertPathOrg,
  type TenantContext,
} from '../organizations/tenant.service';
import { TeacherTodayService } from './teacher-today.service';

export class NudgeDto {
  /** `TEST:<scheduledAssessmentId>` or `HOMEWORK:<assignmentId>`. */
  @Matches(/^(TEST|HOMEWORK):[0-9a-fA-F-]{36}$/)
  taskId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  studentProfileIds?: string[];
}

@ApiTags('teacher-today')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/teacher-today')
export class TeacherTodayController {
  constructor(private readonly teacherToday: TeacherTodayService) {}

  @RequireOrgPermissions('assessment.read')
  @Get()
  overview(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.teacherToday.overview(tenant.organizationId, tenant);
  }

  @RequireOrgPermissions('assessment.read')
  @Get('batches/:batchId')
  batch(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.teacherToday.batchDetail(
      tenant.organizationId,
      batchId,
      tenant,
    );
  }

  @RequireOrgPermissions('assessment.update')
  @Post('nudges')
  nudge(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: NudgeDto,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.teacherToday.nudge(tenant.organizationId, dto, tenant);
  }
}
