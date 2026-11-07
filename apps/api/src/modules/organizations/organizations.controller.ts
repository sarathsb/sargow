import {
  Body,
  Controller,
  Get,
  NotFoundException,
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
  RequirePermissions,
  RequireTenant,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import {
  CreateAcademicYearDto,
  CreateBranchDto,
  CreateOrganizationDto,
  InviteMemberDto,
  OrganizationQueryDto,
  UpdateAcademicYearDto,
  UpdateBranchDto,
  UpdateOrganizationDto,
} from './dto/organization.dto';
import { OrganizationsService } from './organizations.service';
import { assertPathOrg, type TenantContext } from './tenant.service';

type AuthUser = { id: string; roles?: string[] };

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get('mine')
  listMine(@CurrentUser() user: AuthUser) {
    return this.organizations.listMine(user.id, user.roles ?? []);
  }

  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.read')
  @Get()
  listAll(@Query() query: OrganizationQueryDto) {
    return this.organizations.listAll(query);
  }

  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.create')
  @Post()
  create(
    @Body() dto: CreateOrganizationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.organizations.create(dto, user.id);
  }

  @Get(':id')
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const mine = await this.organizations.listMine(user.id, user.roles ?? []);
    const allowed =
      user.roles?.some((r) => ['SUPER_ADMIN', 'ADMIN'].includes(r)) ||
      mine.some((o: { id: string }) => o.id === id);
    if (!allowed) {
      // Uniform denial — avoid membership oracle
      throw new NotFoundException('Organization not found');
    }
    return this.organizations.getById(id);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('organization.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.update(
      tenant.organizationId,
      dto,
      user.id,
      tenant,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('branch.read')
  @Get(':id/branches')
  listBranches(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.listBranches(tenant.organizationId);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('branch.create')
  @Post(':id/branches')
  createBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBranchDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.createBranch(
      tenant.organizationId,
      dto,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('branch.update')
  @Patch(':id/branches/:branchId')
  updateBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpdateBranchDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.updateBranch(
      tenant.organizationId,
      branchId,
      dto,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('branch.archive')
  @Post(':id/branches/:branchId/archive')
  archiveBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.archiveBranch(
      tenant.organizationId,
      branchId,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('academicYear.read')
  @Get(':id/academic-years')
  listYears(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.listAcademicYears(tenant.organizationId);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('academicYear.create')
  @Post(':id/academic-years')
  createYear(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAcademicYearDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.createAcademicYear(
      tenant.organizationId,
      dto,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('academicYear.update')
  @Patch(':id/academic-years/:yearId')
  updateYear(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('yearId', ParseUUIDPipe) yearId: string,
    @Body() dto: UpdateAcademicYearDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.updateAcademicYear(
      tenant.organizationId,
      yearId,
      dto,
      user.id,
    );
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('membership.read')
  @Get(':id/members')
  listMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.listMembers(tenant.organizationId);
  }

  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @UseGuards(TenantGuard)
  @RequireTenant()
  @RequireOrgPermissions('membership.invite')
  @Post(':id/members')
  inviteMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InviteMemberDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, id);
    return this.organizations.inviteMember(
      tenant.organizationId,
      dto,
      user.id,
    );
  }
}
