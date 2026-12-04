import { Module } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { DoubtService } from './doubt.service';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';

@Module({
  imports: [SubscriptionsModule],
  controllers: [SearchController],
  providers: [SearchService, DoubtService],
  exports: [SearchService],
})
export class SearchModule {}
