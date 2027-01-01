import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const PLACEHOLDER_SECRET_FRAGMENTS = [
  'change-me',
  'changeme',
  'secret-min-32',
  'your-secret',
];

export function isProductionNode(config: ConfigService) {
  return (config.get<string>('NODE_ENV') ?? 'development') === 'production';
}

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'postgres'];

/**
 * A developer machine or test run: not production, not Render, and a database on
 * this machine or its compose network. Anything else is treated as deployed, so
 * stubs stay off whatever the other settings say.
 */
export function isIsolatedLocal(config: ConfigService) {
  if (isProductionNode(config) || config.get<string>('RENDER')) return false;
  try {
    return LOCAL_DB_HOSTS.includes(
      new URL(config.get<string>('DATABASE_URL') ?? '').hostname,
    );
  } catch {
    return false;
  }
}

export function allowPaymentStub(config: ConfigService) {
  return (
    isIsolatedLocal(config) &&
    config.get<string>('ALLOW_PAYMENT_STUB') === 'true'
  );
}

export function allowFcmStub(config: ConfigService) {
  if (isProductionNode(config)) return false;
  return config.get<string>('ALLOW_FCM_STUB', 'true') !== 'false';
}

function looksLikePlaceholder(value: string) {
  const lower = value.toLowerCase();
  return PLACEHOLDER_SECRET_FRAGMENTS.some((f) => lower.includes(f));
}

/**
 * Production push: both FCM settings are required unless ALLOW_FCM_STUB=true is
 * set explicitly (then push reports failure and only in-app rows are written).
 * The service account must parse; its content is never logged.
 */
function assertFcmConfig(config: ConfigService, logger: Logger) {
  const projectId = config.get<string>('FCM_PROJECT_ID');
  const account = config.get<string>('FCM_SERVICE_ACCOUNT_JSON');
  if (!projectId || !account) {
    if (config.get<string>('ALLOW_FCM_STUB') !== 'true') {
      throw new Error(
        'Production requires FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_JSON (or ALLOW_FCM_STUB=true to run without push)',
      );
    }
    logger.warn(
      'ALLOW_FCM_STUB=true in production: FCM_PROJECT_ID / FCM_SERVICE_ACCOUNT_JSON missing, NO PUSH WILL BE DELIVERED (in-app notifications still work)',
    );
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(account);
  } catch {
    throw new Error('FCM_SERVICE_ACCOUNT_JSON is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('FCM_SERVICE_ACCOUNT_JSON must be a JSON object');
  }
}

/**
 * Fail-closed production startup checks.
 * Development remains usable without payment/FCM credentials.
 */
export function assertSafeRuntimeConfig(config: ConfigService) {
  const logger = new Logger('RuntimeConfig');
  const access = config.getOrThrow<string>('JWT_ACCESS_SECRET');
  const refresh = config.getOrThrow<string>('JWT_REFRESH_SECRET');
  const databaseUrl = config.getOrThrow<string>('DATABASE_URL');

  if (
    !databaseUrl.startsWith('postgresql://') &&
    !databaseUrl.startsWith('postgres://')
  ) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection string');
  }

  if (isProductionNode(config)) {
    if (access.length < 32 || refresh.length < 32) {
      throw new Error('Production JWT secrets must be at least 32 characters');
    }
    if (looksLikePlaceholder(access) || looksLikePlaceholder(refresh)) {
      throw new Error('Production JWT secrets must not use placeholder values');
    }
    if (!config.get('RAZORPAY_KEY_ID') || !config.get('RAZORPAY_KEY_SECRET')) {
      throw new Error(
        'Production requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET',
      );
    }
    if (
      config.get<string>('LIVE_CLASSES_ENABLED') !== 'false' &&
      !config.get('LIVE_VIDEO_BASE_URL')
    ) {
      throw new Error(
        'Production requires LIVE_VIDEO_BASE_URL (your self-hosted Jitsi server for online classes)',
      );
    }
    if (!config.get('RAZORPAY_WEBHOOK_SECRET')) {
      throw new Error('Production requires RAZORPAY_WEBHOOK_SECRET');
    }
    const queueFlag = config.get<string>('QUEUE_ENABLED', 'auto');
    if (queueFlag !== 'false' && !config.get('REDIS_URL')) {
      throw new Error(
        'Production requires REDIS_URL (or set QUEUE_ENABLED=false)',
      );
    }
    assertFcmConfig(config, logger);
    const origins = (config.get<string>('CORS_ORIGINS') ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (origins.length === 0) {
      throw new Error(
        'Production requires CORS_ORIGINS (comma-separated admin/web origins)',
      );
    }
    if (origins.includes('*')) {
      throw new Error('CORS_ORIGINS must list explicit origins, not "*"');
    }
    if (!/[?&]connection_limit=\d+/.test(databaseUrl)) {
      logger.warn(
        'DATABASE_URL has no connection_limit: Prisma sizes its pool from the host CPU count. Add ?connection_limit=5 (per process) so instances x pool stays under the database max_connections',
      );
    }
    const storageDriver = (
      config.get<string>('STORAGE_DRIVER') ?? 'local'
    ).toLowerCase();
    if (storageDriver === 's3') {
      const bucket =
        config.get<string>('S3_BUCKET') ?? config.get<string>('STORAGE_BUCKET');
      const access =
        config.get<string>('S3_ACCESS_KEY_ID') ??
        config.get<string>('AWS_ACCESS_KEY_ID');
      const secret =
        config.get<string>('S3_SECRET_ACCESS_KEY') ??
        config.get<string>('AWS_SECRET_ACCESS_KEY');
      const endpoint =
        config.get<string>('S3_ENDPOINT') ??
        config.get<string>('STORAGE_S3_ENDPOINT');
      if (!bucket || !access || !secret || !endpoint) {
        throw new Error(
          'Production STORAGE_DRIVER=s3 requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY',
        );
      }
      if (!/^https:\/\/[^/\s]+\.[^/\s]+/.test(endpoint)) {
        throw new Error(
          'Production S3_ENDPOINT must be a full https:// address (Cloudflare R2: https://<account id>.r2.cloudflarestorage.com)',
        );
      }
    }
  } else {
    if (looksLikePlaceholder(access) || looksLikePlaceholder(refresh)) {
      logger.warn(
        'Using placeholder JWT secrets — OK for local development only',
      );
    }
  }
}
