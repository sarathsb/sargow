import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  allowFcmStub,
  allowPaymentStub,
  assertSafeRuntimeConfig,
  isProductionNode,
} from './production-config';

describe('production-config', () => {
  it('never allows payment/FCM/OTP stubs in production', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      ALLOW_PAYMENT_STUB: 'true',
      ALLOW_FCM_STUB: 'true',
    });
    expect(isProductionNode(config)).toBe(true);
    expect(allowPaymentStub(config)).toBe(false);
    expect(allowFcmStub(config)).toBe(false);
  });

  describe('payment stub', () => {
    const local = 'postgresql://u:p@localhost:5432/db';
    const allowed = (env: Record<string, string>) =>
      allowPaymentStub(
        new ConfigService({
          NODE_ENV: 'development',
          DATABASE_URL: local,
          ...env,
        }),
      );
    const saved = { ...process.env };
    beforeEach(() => {
      for (const k of [
        'NODE_ENV',
        'DATABASE_URL',
        'ALLOW_PAYMENT_STUB',
        'RENDER',
      ])
        delete process.env[k];
    });
    afterAll(() => Object.assign(process.env, saved));

    it('is off unless asked for', () => {
      expect(allowed({})).toBe(false);
    });
    it('can be turned on against a local database', () => {
      expect(allowed({ ALLOW_PAYMENT_STUB: 'true' })).toBe(true);
    });
    it('stays off on a hosted platform or with a remote database', () => {
      expect(allowed({ ALLOW_PAYMENT_STUB: 'true', RENDER: 'true' })).toBe(
        false,
      );
      expect(
        allowed({
          ALLOW_PAYMENT_STUB: 'true',
          DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db',
        }),
      ).toBe(false);
      expect(allowed({ ALLOW_PAYMENT_STUB: 'true', DATABASE_URL: '' })).toBe(
        false,
      );
    });
  });

  it('fails production startup on short JWT secrets', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'short',
      JWT_REFRESH_SECRET: 'short',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/32 characters/);
  });

  it('fails production startup on placeholder JWT secrets', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change',
      JWT_REFRESH_SECRET: 'change-me-change-me-change-me-change',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/placeholder/);
  });

  it('fails production startup when Razorpay secrets missing', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      REDIS_URL: 'redis://localhost:6379',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/RAZORPAY_KEY/);
  });

  it('fails production startup when Redis missing and queues not opted out', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_live_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      CORS_ORIGINS: 'https://admin.example.org',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/REDIS_URL/);
  });

  it('fails production startup without FCM config when ALLOW_FCM_STUB=false', () => {
    const base = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_live_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      CORS_ORIGINS: 'https://admin.example.org',
      REDIS_URL: 'redis://localhost:6379',
    };
    expect(() =>
      assertSafeRuntimeConfig(
        new ConfigService({ ...base, ALLOW_FCM_STUB: 'false' }),
      ),
    ).toThrow(/FCM_PROJECT_ID/);
    expect(() =>
      assertSafeRuntimeConfig(
        new ConfigService({
          ...base,
          ALLOW_FCM_STUB: 'false',
          FCM_PROJECT_ID: 'p',
          FCM_SERVICE_ACCOUNT_JSON: '{}',
        }),
      ),
    ).not.toThrow();
  });

  describe('FCM in production', () => {
    const prodBase = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_live_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      CORS_ORIGINS: 'https://admin.example.org',
      REDIS_URL: 'redis://localhost:6379',
    };
    const check = (env: Record<string, string>) => () =>
      assertSafeRuntimeConfig(new ConfigService({ ...prodBase, ...env }));

    afterEach(() => jest.restoreAllMocks());

    it('fails boot when FCM config is missing and the stub is not opted in', () => {
      expect(check({})).toThrow(/FCM_PROJECT_ID/);
      expect(check({ FCM_PROJECT_ID: 'p' })).toThrow(
        /FCM_SERVICE_ACCOUNT_JSON/,
      );
    });

    it('boots with a loud warning when ALLOW_FCM_STUB=true is set explicitly', () => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      expect(check({ ALLOW_FCM_STUB: 'true' })).not.toThrow();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('ALLOW_FCM_STUB=true'),
      );
    });

    it('boots with a valid service account', () => {
      expect(
        check({
          FCM_PROJECT_ID: 'p',
          FCM_SERVICE_ACCOUNT_JSON: '{"project_id":"p"}',
        }),
      ).not.toThrow();
    });

    it('fails boot on malformed service-account JSON without echoing it', () => {
      const secret = '{"private_key":"SUPER-SECRET-KEY';
      let message = '';
      try {
        check({ FCM_PROJECT_ID: 'p', FCM_SERVICE_ACCOUNT_JSON: secret })();
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toMatch(/FCM_SERVICE_ACCOUNT_JSON/);
      expect(message).not.toContain('SUPER-SECRET-KEY');
      expect(
        check({ FCM_PROJECT_ID: 'p', FCM_SERVICE_ACCOUNT_JSON: '"x"' }),
      ).toThrow(/FCM_SERVICE_ACCOUNT_JSON/);
    });

    it('keeps the stub allowed outside production', () => {
      expect(() =>
        assertSafeRuntimeConfig(
          new ConfigService({
            NODE_ENV: 'development',
            JWT_ACCESS_SECRET: 'a'.repeat(32),
            JWT_REFRESH_SECRET: 'b'.repeat(32),
            DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
          }),
        ),
      ).not.toThrow();
    });
  });

  it('allows development with placeholder secrets', () => {
    const config = new ConfigService({
      NODE_ENV: 'development',
      JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change',
      JWT_REFRESH_SECRET: 'change-me-change-me-change-me-change',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    });
    expect(() => assertSafeRuntimeConfig(config)).not.toThrow();
  });

  describe('CORS_ORIGINS in production', () => {
    const base = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_test_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      REDIS_URL: 'redis://localhost:6379',
      FCM_PROJECT_ID: 'p',
      FCM_SERVICE_ACCOUNT_JSON: '{}',
    };
    const check = (extra: Record<string, string>) => () =>
      assertSafeRuntimeConfig(new ConfigService({ ...base, ...extra }));

    it('fails when CORS_ORIGINS is missing', () => {
      expect(check({})).toThrow(/CORS_ORIGINS/);
    });
    it('fails on a wildcard origin', () => {
      expect(check({ CORS_ORIGINS: '*' })).toThrow(/explicit origins/);
    });
    it('passes with explicit origins', () => {
      expect(check({ CORS_ORIGINS: 'https://a.example.org' })).not.toThrow();
    });
  });

  it('fails production when STORAGE_DRIVER=s3 without credentials', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_test_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      CORS_ORIGINS: 'https://admin.example.org',
      REDIS_URL: 'redis://localhost:6379',
      FCM_PROJECT_ID: 'p',
      FCM_SERVICE_ACCOUNT_JSON: '{}',
      STORAGE_DRIVER: 's3',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/STORAGE_DRIVER=s3/);
  });

  it.each(['PASTE_ENDPOINT', 'http://files.example.com', 'files.example.com'])(
    'fails production when S3_ENDPOINT is %s',
    (endpoint) => {
      const config = new ConfigService({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'a'.repeat(32),
        JWT_REFRESH_SECRET: 'b'.repeat(32),
        DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
        RAZORPAY_KEY_ID: 'rzp_test_x',
        RAZORPAY_KEY_SECRET: 'secret',
        RAZORPAY_WEBHOOK_SECRET: 'whsec',
        LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
        CORS_ORIGINS: 'https://admin.example.org',
        REDIS_URL: 'redis://localhost:6379',
        FCM_PROJECT_ID: 'p',
        FCM_SERVICE_ACCOUNT_JSON: '{}',
        STORAGE_DRIVER: 's3',
        S3_ENDPOINT: endpoint,
        S3_BUCKET: 'files',
        S3_ACCESS_KEY_ID: 'id',
        S3_SECRET_ACCESS_KEY: 'key',
      });
      expect(() => assertSafeRuntimeConfig(config)).toThrow(/S3_ENDPOINT/);
    },
  );

  it('accepts an https S3_ENDPOINT', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      RAZORPAY_KEY_ID: 'rzp_test_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      LIVE_VIDEO_BASE_URL: 'https://meet.example.org',
      CORS_ORIGINS: 'https://admin.example.org',
      REDIS_URL: 'redis://localhost:6379',
      FCM_PROJECT_ID: 'p',
      FCM_SERVICE_ACCOUNT_JSON: '{}',
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      S3_BUCKET: 'files',
      S3_ACCESS_KEY_ID: 'id',
      S3_SECRET_ACCESS_KEY: 'key',
    });
    expect(() => assertSafeRuntimeConfig(config)).not.toThrow();
  });

  describe('live classes switched off', () => {
    const env = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db?connection_limit=5',
      RAZORPAY_KEY_ID: 'rzp_live_x',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      CORS_ORIGINS: 'https://admin.example.org',
      QUEUE_ENABLED: 'false',
      FCM_PROJECT_ID: 'p',
      FCM_SERVICE_ACCOUNT_JSON: '{}',
    };
    const check = (extra: Record<string, string>) => () =>
      assertSafeRuntimeConfig(new ConfigService({ ...env, ...extra }));

    it('boots in production without LIVE_VIDEO_BASE_URL when LIVE_CLASSES_ENABLED=false', () => {
      expect(check({ LIVE_CLASSES_ENABLED: 'false' })).not.toThrow();
    });
    it('still requires LIVE_VIDEO_BASE_URL when the flag is unset', () => {
      expect(check({})).toThrow(/LIVE_VIDEO_BASE_URL/);
    });
  });
});
