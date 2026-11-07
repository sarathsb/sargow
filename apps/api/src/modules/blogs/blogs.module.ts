import { Module } from '@nestjs/common';
import { AdminBlogsController } from './admin-blogs.controller';
import { BlogEngagementService } from './blog-engagement.service';
import { BlogsController } from './blogs.controller';
import { BlogsService } from './blogs.service';

@Module({
  controllers: [BlogsController, AdminBlogsController],
  providers: [BlogsService, BlogEngagementService],
  exports: [BlogsService],
})
export class BlogsModule {}
