import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { GrowthModule } from '../growth/growth.module';
import { EntitlementsService } from './entitlements.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [PaymentsModule, GrowthModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, EntitlementsService],
  exports: [SubscriptionsService, EntitlementsService],
})
export class SubscriptionsModule {}
