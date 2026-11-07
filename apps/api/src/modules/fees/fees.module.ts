import { Module } from '@nestjs/common';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PaymentsModule } from '../payments/payments.module';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';

@Module({
  imports: [OrganizationsModule, PaymentsModule],
  controllers: [FeesController],
  providers: [FeesService, TenantGuard],
  exports: [FeesService],
})
export class FeesModule {}
