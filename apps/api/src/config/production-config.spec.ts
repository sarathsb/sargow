import { ConfigService } from '@nestjs/config';
import {
  allowFcmStub,
  allowOtpDebug,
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
      ALLOW_OTP_DEBUG: 'true',
    });
    expect(isProductionNode(config)).toBe(true);
    expect(allowPaymentStub(config)).toBe(false);
    expect(allowFcmStub(config)).toBe(false);
    expect(allowOtpDebug(config)).toBe(false);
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

  it('allows development with placeholder secrets', () => {
    const config = new ConfigService({
      NODE_ENV: 'development',
      JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change',
      JWT_REFRESH_SECRET: 'change-me-change-me-change-me-change',
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    });
    expect(() => assertSafeRuntimeConfig(config)).not.toThrow();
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
      REDIS_URL: 'redis://localhost:6379',
      STORAGE_DRIVER: 's3',
    });
    expect(() => assertSafeRuntimeConfig(config)).toThrow(/STORAGE_DRIVER=s3/);
  });
});
