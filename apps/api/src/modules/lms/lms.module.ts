import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';
import { MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [MaterialsController, AssignmentsController],
  providers: [MaterialsService, AssignmentsService, TenantGuard],
  exports: [MaterialsService, AssignmentsService],
})
export class LmsModule {}
