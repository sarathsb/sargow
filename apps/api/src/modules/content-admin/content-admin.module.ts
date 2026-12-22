import { Injectable, Logger, Module } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.module';
import { questionTextHash } from '../questions/question-duplicates';
import { StorageModule } from '../storage/storage.module';
import { ContentAdminController } from './content-admin.controller';
import { ContentAdminService } from './content-admin.service';
import { MediaLibraryService } from './media-library.service';
import { TranslationService } from './translation.service';

/** Every minute: publish scheduled content; backfill question text hashes for duplicate checks. */
@Injectable()
export class ContentScheduler {
  private readonly logger = new Logger(ContentScheduler.name);
  private running = false;

  constructor(
    private readonly content: ContentAdminService,
    private readonly prisma: PrismaService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    if (process.env.CONTENT_CRON_ENABLED === 'false' || this.running) return;
    this.running = true;
    try {
      const { published } = await this.content.publishDue();
      if (published)
        this.logger.log(`Published ${published} scheduled item(s)`);
      await this.backfillQuestionHashes();
    } catch (err) {
      this.logger.error('Content scheduler failed', err as Error);
    } finally {
      this.running = false;
    }
  }

  async backfillQuestionHashes(batch = 500) {
    const rows = await this.prisma.question.findMany({
      where: { textHash: null, deletedAt: null },
      select: { id: true, stem: true },
      take: batch,
    });
    for (const r of rows) {
      await this.prisma.question.update({
        where: { id: r.id },
        data: { textHash: questionTextHash(r.stem) ?? '' },
      });
    }
    return rows.length;
  }
}

@Module({
  imports: [StorageModule],
  controllers: [ContentAdminController],
  providers: [
    ContentAdminService,
    MediaLibraryService,
    ContentScheduler,
    TranslationService,
  ],
})
export class ContentAdminModule {}
