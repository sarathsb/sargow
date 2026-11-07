import {
  Body,
  Controller,
  Delete,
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
  CreateTimetableSlotDto,
  TimetableQueryDto,
  UpdateTimetableSlotDto,
} from './dto/timetable.dto';
import { TimetableService } from './timetable.service';

type AuthUser = { id: string };

@ApiTags('timetable')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/timetable')
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @RequireOrgPermissions('timetable.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: TimetableQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.timetable.list(tenant.organizationId, query, tenant);
  }

  @RequireOrgPermissions('timetable.manage')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateTimetableSlotDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.timetable.create(
      tenant.organizationId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('timetable.manage')
  @Patch(':slotId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('slotId', ParseUUIDPipe) slotId: string,
    @Body() dto: UpdateTimetableSlotDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.timetable.update(
      tenant.organizationId,
      slotId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('timetable.manage')
  @Delete(':slotId')
  remove(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('slotId', ParseUUIDPipe) slotId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.timetable.remove(
      tenant.organizationId,
      slotId,
      user.id,
      tenant,
    );
  }
}
