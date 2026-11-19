import { Module } from '@nestjs/common';
import { LeaderboardsModule } from '../leaderboards/leaderboards.module';
import { AssessmentResultsService } from './assessment-results.service';
import { AssessmentsController } from './assessments.controller';
import { AssessmentsService } from './assessments.service';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';

/** Admin: quiz/mock builder, results, analytics, leaderboards and learner courses. */
@Module({
  imports: [LeaderboardsModule],
  controllers: [AssessmentsController, CoursesController],
  providers: [AssessmentsService, AssessmentResultsService, CoursesService],
})
export class AssessmentsModule {}
