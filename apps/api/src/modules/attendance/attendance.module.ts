import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [AttendanceController],
  providers: [AttendanceService, TenantGuard],
  exports: [AttendanceService],
})
export class AttendanceModule {}
