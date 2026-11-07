import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { TenantService } from './tenant.service';

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationsService, TenantService, TenantGuard],
  exports: [OrganizationsService, TenantService],
})
export class OrganizationsModule {}
