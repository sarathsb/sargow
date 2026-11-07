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
  AddLeadActivityDto,
  AdmitLeadDto,
  CreateLeadDto,
  LeadQueryDto,
  UpdateLeadDto,
} from './dto/lead.dto';
import { LeadsService } from './leads.service';

type AuthUser = { id: string };

@ApiTags('leads')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @RequireOrgPermissions('lead.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: LeadQueryDto,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.list(tenant.organizationId, query, tenant);
  }

  @RequireOrgPermissions('lead.read')
  @Get(':leadId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.get(tenant.organizationId, leadId, tenant);
  }

  @RequireOrgPermissions('lead.manage')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateLeadDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.create(tenant.organizationId, dto, user.id, tenant);
  }

  @RequireOrgPermissions('lead.manage')
  @Patch(':leadId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: UpdateLeadDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.update(
      tenant.organizationId,
      leadId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('lead.manage')
  @Post(':leadId/activities')
  addActivity(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: AddLeadActivityDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.addActivity(
      tenant.organizationId,
      leadId,
      dto,
      user.id,
      tenant,
    );
  }

  @RequireOrgPermissions('lead.manage', 'student.create')
  @Post(':leadId/admit')
  admit(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: AdmitLeadDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.leads.admit(
      tenant.organizationId,
      leadId,
      dto,
      user.id,
      tenant,
    );
  }
}
