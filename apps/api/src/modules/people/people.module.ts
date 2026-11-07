import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { ParentsController } from './parents.controller';
import { ParentsService } from './parents.service';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [StudentsController, StaffController, ParentsController],
  providers: [StudentsService, StaffService, ParentsService, TenantGuard],
  exports: [StudentsService, StaffService, ParentsService],
})
export class PeopleModule {}
