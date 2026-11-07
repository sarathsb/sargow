import { Module } from '@nestjs/common';
import { QuizzesModule } from '../quizzes/quizzes.module';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';

@Module({
  imports: [QuizzesModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
