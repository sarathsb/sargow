import { Module } from '@nestjs/common';
import {
  AdminBillingController,
  ReceiptsController,
} from './admin-billing.controller';
import { BillingService } from './billing.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { RazorpayClient } from './razorpay.client';

@Module({
  controllers: [PaymentsController, AdminBillingController, ReceiptsController],
  providers: [RazorpayClient, PaymentsService, BillingService],
  exports: [PaymentsService, RazorpayClient, BillingService],
})
export class PaymentsModule {}
