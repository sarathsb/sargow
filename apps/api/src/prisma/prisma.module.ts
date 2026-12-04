import {
  Global,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { connectWithRetry } from './connect-retry';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await connectWithRetry(() => this.$connect(), {
      attempts: Number(process.env.DB_CONNECT_ATTEMPTS ?? 8),
      onRetry: (attempt, delay) =>
        this.logger.warn(
          `Database not reachable (attempt ${attempt}); retrying in ${delay}ms`,
        ),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
