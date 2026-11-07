import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

/**
 * Dedicated worker process: loads AppModule as an application context
 * (no HTTP listener). BullMQ workers + cron run in-process when Redis is configured.
 *
 * Prefer REMINDERS_CRON_ENABLED=true on the worker and false on the API
 * when both run with QUEUE_ENABLED=true.
 */
async function bootstrap() {
  const logger = new Logger('Worker');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  app.enableShutdownHooks();
  logger.log(
    `Worker running (queues=${process.env.QUEUE_ENABLED ?? 'auto'}, redis=${Boolean(process.env.REDIS_URL)})`,
  );
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
