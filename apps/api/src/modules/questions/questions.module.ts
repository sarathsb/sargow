import { Module } from '@nestjs/common';
import { AdminQuestionsController } from './admin-questions.controller';
import { AdminTaxonomyController } from './admin-taxonomy.controller';
import { PyqController } from './pyq.controller';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { QuestionsService } from './questions.service';

@Module({
  imports: [SubscriptionsModule],
  controllers: [
    AdminQuestionsController,
    AdminTaxonomyController,
    PyqController,
  ],
  providers: [QuestionsService],
  exports: [QuestionsService],
})
export class QuestionsModule {}
