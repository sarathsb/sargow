import { Module } from '@nestjs/common';
import { ExamsModule } from '../exams/exams.module';
import { PaymentsModule } from '../payments/payments.module';
import { AdminLiveController } from './admin-live.controller';
import {
  LiveClassesController,
  TeacherStudioController,
} from './live-classes.controller';
import { LiveClassesService } from './live-classes.service';
import { LiveVideoService } from './live-support';
import { TeachersService } from './teachers.service';

/** Online classes and the teacher marketplace (FR-LIV, FR-TCH). */
@Module({
  imports: [ExamsModule, PaymentsModule],
  controllers: [
    LiveClassesController,
    TeacherStudioController,
    AdminLiveController,
  ],
  providers: [TeachersService, LiveClassesService, LiveVideoService],
})
export class LiveClassesModule {}
