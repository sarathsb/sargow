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
  CreateLearningMaterialDto,
  LmsQueryDto,
  UpdateLearningMaterialDto,
} from './dto/lms.dto';
import { MaterialsService } from './materials.service';

type AuthUser = { id: string };

@ApiTags('learning-materials')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@UseGuards(TenantGuard)
@RequireTenant()
@Controller('organizations/:orgId/learning-materials')
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @RequireOrgPermissions('material.read')
  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @Query() query: LmsQueryDto,
  ) {
    assertPathOrg(tenant, orgId);
    return this.materials.list(tenant.organizationId, tenant, query);
  }

  @RequireOrgPermissions('material.read')
  @Get(':materialId')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.materials.get(tenant.organizationId, materialId, tenant);
  }

  @RequireOrgPermissions('material.create')
  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateLearningMaterialDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.materials.create(tenant.organizationId, dto, user.id);
  }

  @RequireOrgPermissions('material.update')
  @Patch(':materialId')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('materialId', ParseUUIDPipe) materialId: string,
    @Body() dto: UpdateLearningMaterialDto,
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: TenantContext,
  ) {
    assertPathOrg(tenant, orgId);
    return this.materials.update(
      tenant.organizationId,
      materialId,
      dto,
      user.id,
    );
  }
}
