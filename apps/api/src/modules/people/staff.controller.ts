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
  CreateStaffDto,
  PeopleQueryDto,
  UpdateStaffDto,
} from './dto/people.dto';
import { StaffService } from './staff.service';

type AuthUser = { id: string };

@ApiTags('staff')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @RequireOrgPermissions('staff.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: PeopleQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.staff.list(tenant.organizationId, query, tenant);
  }

  @RequireOrgPermissions('staff.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateStaffDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.staff.create(tenant.organizationId, dto, user.id, tenant);
  }

  @RequireOrgPermissions('staff.update')
  @Patch(':staffId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: UpdateStaffDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.staff.update(
      tenant.organizationId,
      staffId,
      dto,
      user.id,
      tenant,
    );
  }
}
