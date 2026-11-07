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
import { AttendanceService } from './attendance.service';
import {
  AttendanceQueryDto,
  CreateAttendanceSessionDto,
  UpsertAttendanceRecordsDto,
} from './dto/attendance.dto';

type AuthUser = { id: string };

@ApiTags('attendance')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @RequireOrgPermissions('attendance.mark')
  @Post('sessions')
  createSession(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateAttendanceSessionDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.createSession(
      tenant.organizationId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('attendance.read')
  @Get('sessions')
  listSessions(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AttendanceQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.listSessions(tenant.organizationId, tenant, query);
  }

  @RequireOrgPermissions('attendance.read')
  @Get('sessions/:sessionId')
  getSession(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.getSession(
      tenant.organizationId,
      sessionId,
      tenant,
    );
  }

  @RequireOrgPermissions('attendance.mark')
  @Put('sessions/:sessionId/records')
  upsertRecords(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: UpsertAttendanceRecordsDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.upsertRecords(
      tenant.organizationId,
      sessionId,
      dto,
      user.id,
    );
  }

  @RequireOrgPermissions('attendance.close')
  @Patch('sessions/:sessionId/close')
  closeSession(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.closeSession(
      tenant.organizationId,
      sessionId,
      user.id,
    );
  }

  @RequireOrgPermissions('attendance.read')
  @Get('students/:studentProfileId/summary')
  studentSummary(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AttendanceQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.studentSummary(
      tenant.organizationId,
      studentProfileId,
      tenant,
      query,
    );
  }

  @RequireOrgPermissions('attendance.read')
  @Get('batches/:batchId/report')
  batchReport(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AttendanceQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.attendance.batchReport(
      tenant.organizationId,
      batchId,
      query,
    );
  }
}
