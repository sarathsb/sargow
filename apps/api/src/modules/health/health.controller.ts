import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { isProductionNode } from '../../config/production-config';
import { PrismaService } from '../../prisma/prisma.module';
import { QueueService } from '../queue/queue.service';
import { RazorpayClient } from '../payments/razorpay.client';
import { FcmClient } from '../notifications/fcm.client';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly razorpay: RazorpayClient,
    private readonly fcm: FcmClient,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  live() {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  async ready() {
    let database = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = true;
    } catch {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        checks: { database: false },
      });
    }

    const redis = await this.queue.pingRedis();
    const queueFlag = this.config.get<string>('QUEUE_ENABLED', 'auto');
    const queuesRequired =
      queueFlag === 'true' ||
      (isProductionNode(this.config) && queueFlag !== 'false');
    const redisOk = redis.enabled && redis.ok;
    const redisCheck = redis.enabled
      ? redis.ok
      : queuesRequired
        ? false
        : 'optional_disabled';

    const checks = {
      database,
      redis: redisCheck,
      paymentsConfigured: this.razorpay.isConfigured(),
      fcmConfigured: this.fcm.isConfigured(),
      queuesEnabled: this.queue.isEnabled(),
      queuesRequired,
    };

    if (queuesRequired && !redisOk) {
      throw new HttpException(
        { status: 'not_ready', checks },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    return {
      status: 'ready',
      checks,
    };
  }
}
