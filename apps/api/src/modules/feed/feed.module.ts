import { Module } from '@nestjs/common';
import { AdminFeedController, FeedController } from './feed.controller';
import { FeedService } from './feed.service';

@Module({
  controllers: [FeedController, AdminFeedController],
  providers: [FeedService],
})
export class FeedModule {}
