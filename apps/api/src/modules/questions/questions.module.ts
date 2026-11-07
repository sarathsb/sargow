import { Module } from '@nestjs/common';
import { AdminQuestionsController } from './admin-questions.controller';
import { AdminTaxonomyController } from './admin-taxonomy.controller';
import { QuestionsService } from './questions.service';

@Module({
  controllers: [AdminQuestionsController, AdminTaxonomyController],
  providers: [QuestionsService],
  exports: [QuestionsService],
})
export class QuestionsModule {}
