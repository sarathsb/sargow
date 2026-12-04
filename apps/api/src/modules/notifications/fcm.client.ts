import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleAuth } from 'google-auth-library';
import { allowFcmStub } from '../../config/production-config';

export type FcmSendResult = {
  successCount: number;
  failureCount: number;
  stub: boolean;
  configured: boolean;
  delivered: boolean;
  /** Tokens FCM reported as unregistered/invalid; callers should deactivate them. */
  invalidTokens: string[];
};

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TOKEN_EXPIRY_MARGIN_MS = 60_000;
const SEND_CONCURRENCY = 10;

type FcmErrorBody = {
  error?: {
    status?: string;
    details?: Array<{ errorCode?: string }>;
  };
};

@Injectable()
export class FcmClient {
  private readonly logger = new Logger(FcmClient.name);
  private readonly projectId: string;
  private readonly serviceAccountJson: string;
  private auth?: GoogleAuth;
  private cachedToken?: { value: string; expiresAt: number };

  constructor(private readonly config: ConfigService) {
    this.projectId = this.config.get<string>('FCM_PROJECT_ID') ?? '';
    this.serviceAccountJson =
      this.config.get<string>('FCM_SERVICE_ACCOUNT_JSON') ?? '';
  }

  isConfigured() {
    return Boolean(this.projectId && this.serviceAccountJson);
  }

  /** OAuth2 access token for FCM, cached until 60 s before expiry. */
  async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (
      this.cachedToken &&
      this.cachedToken.expiresAt - TOKEN_EXPIRY_MARGIN_MS > now
    ) {
      return this.cachedToken.value;
    }
    this.auth ??= new GoogleAuth({
      credentials: JSON.parse(this.serviceAccountJson) as Record<
        string,
        string
      >,
      scopes: [FCM_SCOPE],
    });
    const client = await this.auth.getClient();
    const { token, res } = await client.getAccessToken();
    if (!token) throw new Error('FCM access token unavailable');
    const expiry = (res?.data as { expiry_date?: number } | undefined)
      ?.expiry_date;
    this.cachedToken = {
      value: token,
      expiresAt: expiry ?? now + 55 * 60_000,
    };
    return token;
  }

  async sendToTokens(params: {
    tokens: string[];
    title: string;
    body: string;
    data?: Record<string, string>;
  }): Promise<FcmSendResult> {
    const tokens = [...new Set(params.tokens.filter(Boolean))];
    const base = {
      stub: false,
      configured: this.isConfigured(),
      delivered: false,
      invalidTokens: [] as string[],
    };
    if (!tokens.length) {
      return { ...base, successCount: 0, failureCount: 0 };
    }

    if (!this.isConfigured()) {
      if (allowFcmStub(this.config)) {
        this.logger.warn(
          `FCM not configured; stub mode acknowledged ${tokens.length} token(s) without delivery`,
        );
        return {
          ...base,
          successCount: 0,
          failureCount: tokens.length,
          stub: true,
        };
      }
      this.logger.error(
        `FCM not configured; push delivery failed for ${tokens.length} token(s)`,
      );
      return { ...base, successCount: 0, failureCount: tokens.length };
    }

    let accessToken: string;
    try {
      accessToken = await this.getAccessToken();
    } catch (err) {
      this.logger.error(
        `FCM auth failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return { ...base, successCount: 0, failureCount: tokens.length };
    }

    const url = `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`;
    const sendOne = async (token: string): Promise<'ok' | 'invalid'> => {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: params.title, body: params.body },
            data: params.data,
          },
        }),
      });
      if (res.ok) return 'ok';
      if (await this.isUnregistered(res)) return 'invalid';
      throw new Error(`FCM ${res.status}`);
    };

    let successCount = 0;
    let failureCount = 0;
    const invalidTokens: string[] = [];
    // Bounded fan-out: at most SEND_CONCURRENCY requests in flight.
    for (let i = 0; i < tokens.length; i += SEND_CONCURRENCY) {
      const chunk = tokens.slice(i, i + SEND_CONCURRENCY);
      const results = await Promise.allSettled(chunk.map(sendOne));
      results.forEach((r, j) => {
        if (r.status === 'fulfilled' && r.value === 'ok') {
          successCount += 1;
          return;
        }
        failureCount += 1;
        if (r.status === 'fulfilled') invalidTokens.push(chunk[j]);
      });
    }
    return {
      ...base,
      configured: true,
      successCount,
      failureCount,
      delivered: successCount > 0,
      invalidTokens,
    };
  }

  private async isUnregistered(res: Response) {
    if (res.status !== 404) return false;
    try {
      const body = (await res.json()) as FcmErrorBody;
      return (
        body.error?.details?.some((d) => d.errorCode === 'UNREGISTERED') ===
        true
      );
    } catch {
      return false;
    }
  }
}
