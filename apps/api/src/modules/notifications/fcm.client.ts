import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { allowFcmStub } from '../../config/production-config';

export type FcmSendResult = {
  successCount: number;
  failureCount: number;
  stub: boolean;
  configured: boolean;
  delivered: boolean;
};

@Injectable()
export class FcmClient {
  private readonly logger = new Logger(FcmClient.name);
  private readonly serverKey: string;

  constructor(private readonly config: ConfigService) {
    this.serverKey = this.config.get<string>('FCM_SERVER_KEY') ?? '';
  }

  isConfigured() {
    return Boolean(this.serverKey);
  }

  async sendToTokens(params: {
    tokens: string[];
    title: string;
    body: string;
    data?: Record<string, string>;
  }): Promise<FcmSendResult> {
    const tokens = [...new Set(params.tokens.filter(Boolean))];
    if (!tokens.length) {
      return {
        successCount: 0,
        failureCount: 0,
        stub: false,
        configured: this.isConfigured(),
        delivered: false,
      };
    }

    if (!this.isConfigured()) {
      if (allowFcmStub(this.config)) {
        this.logger.warn(
          `FCM key missing; stub mode acknowledged ${tokens.length} token(s) without delivery`,
        );
        return {
          successCount: 0,
          failureCount: tokens.length,
          stub: true,
          configured: false,
          delivered: false,
        };
      }
      this.logger.error(
        `FCM not configured; push delivery failed for ${tokens.length} token(s)`,
      );
      return {
        successCount: 0,
        failureCount: tokens.length,
        stub: false,
        configured: false,
        delivered: false,
      };
    }

    // Legacy HTTP API; production can swap to FCM HTTP v1 later.
    let successCount = 0;
    let failureCount = 0;
    for (const token of tokens) {
      try {
        const res = await fetch('https://fcm.googleapis.com/fcm/send', {
          method: 'POST',
          headers: {
            Authorization: `key=${this.serverKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            to: token,
            notification: {
              title: params.title,
              body: params.body,
            },
            data: params.data,
          }),
        });
        if (res.ok) successCount += 1;
        else failureCount += 1;
      } catch {
        failureCount += 1;
      }
    }
    return {
      successCount,
      failureCount,
      stub: false,
      configured: true,
      delivered: successCount > 0,
    };
  }
}
