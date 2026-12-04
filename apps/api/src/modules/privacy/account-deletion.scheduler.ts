import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AccountDeletionService } from './account-deletion.service';

@Injectable()
export class AccountDeletionScheduler {
  private readonly logger = new Logger(AccountDeletionScheduler.name);

  constructor(private readonly deletion: AccountDeletionService) {}

  @Cron('0 2 * * *', { timeZone: 'Asia/Kolkata' })
  async removeDue() {
    if (process.env.ACCOUNT_DELETION_CRON_ENABLED === 'false') return;
    const { removed } = await this.deletion.purgeDue();
    if (removed) this.logger.log(`Accounts removed=${removed}`);
  }
}
