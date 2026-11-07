import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { TimetableController } from './timetable.controller';
import { TimetableService } from './timetable.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [TimetableController],
  providers: [TimetableService, TenantGuard],
  exports: [TimetableService],
})
export class TimetableModule {}
