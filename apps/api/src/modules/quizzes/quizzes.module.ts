import { Module } from '@nestjs/common';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { QuizzesController } from './quizzes.controller';
import { QuizzesService } from './quizzes.service';
import { MistakesController } from './mistakes.controller';
import { MistakesService } from './mistakes.service';

@Module({
  imports: [SubscriptionsModule, LeaderboardsModule],
  controllers: [QuizzesController, MistakesController],
  providers: [QuizzesService, MistakesService],
  exports: [QuizzesService],
})
export class QuizzesModule {}
