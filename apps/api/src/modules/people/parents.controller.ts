import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { LinkParentDto } from './dto/people.dto';
import { ParentsService } from './parents.service';

type AuthUser = { id: string };

@ApiTags('parents')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/parents')
export class ParentsController {
  constructor(private readonly parents: ParentsService) {}

  @RequireOrgPermissions('parent.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.list(tenant.organizationId, tenant);
  }

  @RequireOrgPermissions('parent.link')
  @Post()
  link(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: LinkParentDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.link(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('parent.unlink')
  @Patch(':linkId/unlink')
  unlink(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.unlink(tenant.organizationId, linkId, user.id);
  }

  @RequireOrgPermissions('parent.read')
  @Get('portal/summary')
  portalSummary(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.portalSummary(tenant.organizationId);
  }

  /** Authenticated parent: list linked children. */
  @RequireOrgPermissions('parent.read')
  @Get('me/children')
  myChildren(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.listMyChildren(tenant.organizationId, user.id);
  }

  @RequireOrgPermissions('parent.read')
  @Get('me/children/:studentProfileId/report')
  myChildReport(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('studentProfileId', ParseUUIDPipe) studentProfileId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.parents.childReport(
      tenant.organizationId,
      user.id,
      studentProfileId,
    );
  }
}
