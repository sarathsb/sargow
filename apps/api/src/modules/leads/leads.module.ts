import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PeopleModule } from '../people/people.module';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';

@Module({
  imports: [OrganizationsModule, PeopleModule],
  controllers: [LeadsController],
  providers: [LeadsService, TenantGuard],
})
export class LeadsModule {}
