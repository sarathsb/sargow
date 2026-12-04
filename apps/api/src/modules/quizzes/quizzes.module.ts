import { Module } from '@nestjs/common';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { QuizzesController } from './quizzes.controller';
import { QuizzesService } from './quizzes.service';
import { MistakesController } from './mistakes.controller';
import { MistakesService } from './mistakes.service';
import { DailyRankingService } from './daily-ranking.service';
import { DailyQuizService } from './daily-quiz.service';
import { GuestQuizController } from './guest-quiz.controller';
import { GuestQuizService } from './guest-quiz.service';

@Module({
  imports: [SubscriptionsModule, LeaderboardsModule],
  controllers: [QuizzesController, MistakesController, GuestQuizController],
  providers: [
    QuizzesService,
    MistakesService,
    DailyQuizService,
    DailyRankingService,
    GuestQuizService,
  ],
  exports: [QuizzesService],
})
export class QuizzesModule {}
