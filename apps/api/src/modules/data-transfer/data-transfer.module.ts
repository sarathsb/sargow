import { Module } from '@nestjs/common';
import { BlogsModule } from '../blogs/blogs.module';
import { FeedModule } from '../feed/feed.module';
import { GrowthModule } from '../growth/growth.module';
import { StudyMaterialsModule } from '../study-materials/study-materials.module';
import { DataTransferController } from './data-transfer.controller';
import { DataTransferService } from './data-transfer.service';

@Module({
  imports: [StudyMaterialsModule, BlogsModule, FeedModule, GrowthModule],
  controllers: [DataTransferController],
  providers: [DataTransferService],
})
export class DataTransferModule {}
