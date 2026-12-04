import { Injectable, Module } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { CampaignSender } from './campaign-sender';
import {
  EngageAdminController,
  EngageLearnerController,
} from './engage.controller';
import { EngageService } from './engage.service';
import { MailService } from './mail.service';

/** Every minute: start due scheduled campaigns, resume paused ones. `CAMPAIGN_CRON_ENABLED=false` turns it off. */
@Injectable()
export class CampaignScheduler {
  constructor(private readonly sender: CampaignSender) {}

  @Cron(CronExpression.EVERY_MINUTE)
  tick() {
    return this.sender.tick();
  }
}

@Module({
  imports: [NotificationsModule, SubscriptionsModule],
  controllers: [EngageAdminController, EngageLearnerController],
  providers: [EngageService, CampaignSender, CampaignScheduler, MailService],
  exports: [MailService],
})
export class EngageModule {}
