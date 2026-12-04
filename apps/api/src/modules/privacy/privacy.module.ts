import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import {
  AccountDeletionController,
  PublicAccountDeletionController,
} from './account-deletion.controller';
import { AccountDeletionScheduler } from './account-deletion.scheduler';
import { AccountDeletionService } from './account-deletion.service';
import { PrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';

@Module({
  imports: [AuthModule, SubscriptionsModule],
  controllers: [
    PrivacyController,
    AccountDeletionController,
    PublicAccountDeletionController,
  ],
  providers: [PrivacyService, AccountDeletionService, AccountDeletionScheduler],
})
export class PrivacyModule {}
