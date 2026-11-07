import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { BatchesController } from './batches.controller';
import { BatchesService } from './batches.service';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [CoursesController, BatchesController],
  providers: [CoursesService, BatchesService, TenantGuard],
  exports: [CoursesService, BatchesService],
})
export class AcademicModule {}
