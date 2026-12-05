import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';

/**
 * Dedicated worker process: loads AppModule as an application context
 * (no HTTP listener). BullMQ workers + cron run in-process when Redis is configured.
 *
 * Prefer REMINDERS_CRON_ENABLED=true on the worker and false on the API
 * when both run with QUEUE_ENABLED=true.
 * DAILY_LOOP_CRON_ENABLED=false turns off the 21:00 IST parent cards and the
 * 00:10 IST day close on this process (same single-runner advice as above).
 */
async function bootstrap() {
  const logger = new Logger('Worker');
  const app = await NestFactory.createApplicationContext(AppModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(PinoLogger));
  app.enableShutdownHooks();
  logger.log(
    `Worker running (queues=${process.env.QUEUE_ENABLED ?? 'auto'}, redis=${Boolean(process.env.REDIS_URL)})`,
  );
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
