import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AdminStudyMaterialsController } from './admin-study-materials.controller';
import { MaterialAccessService } from './material-access.service';
import { StudyMaterialsController } from './study-materials.controller';
import { StudyMaterialsService } from './study-materials.service';

@Module({
  imports: [SubscriptionsModule, StorageModule],
  controllers: [StudyMaterialsController, AdminStudyMaterialsController],
  providers: [StudyMaterialsService, MaterialAccessService],
  exports: [StudyMaterialsService],
})
export class StudyMaterialsModule {}
