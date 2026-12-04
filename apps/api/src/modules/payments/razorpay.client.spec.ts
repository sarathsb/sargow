import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { RazorpayClient } from './razorpay.client';

describe('RazorpayClient', () => {
  describe('dev stub mode', () => {
    const client = new RazorpayClient(
      new ConfigService({
        NODE_ENV: 'development',
        ALLOW_PAYMENT_STUB: 'true',
        DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
      }),
    );

    it('creates stub orders without keys', async () => {
      const order = await client.createOrder({
        amountInPaise: 10000,
        currency: 'INR',
        receipt: 'fee-test',
      });
      expect(order.stub).toBe(true);
      expect(order.id).toMatch(/^order_stub_/);
      expect(order.amount).toBe(10000);
    });

    it('accepts only stub_ payment signatures', () => {
      expect(
        client.verifyPaymentSignature({
          orderId: 'order_1',
          paymentId: 'pay_1',
          signature: 'stub_ok',
        }),
      ).toBe(true);
      expect(
        client.verifyPaymentSignature({
          orderId: 'order_1',
          paymentId: 'pay_1',
          signature: 'bad',
        }),
      ).toBe(false);
    });

    it('rejects missing webhook signature even in stub mode', () => {
      expect(client.verifyWebhookSignature('{}', undefined)).toBe(false);
      expect(client.verifyWebhookSignature('{}', 'stub_event')).toBe(true);
    });
  });

  describe('production fail-closed', () => {
    const client = new RazorpayClient(
      new ConfigService({
        NODE_ENV: 'production',
        ALLOW_PAYMENT_STUB: 'true',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
      }),
    );

    it('refuses stub orders', async () => {
      await expect(
        client.createOrder({
          amountInPaise: 100,
          currency: 'INR',
          receipt: 'x',
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('refuses payment verification without secrets', () => {
      expect(() =>
        client.verifyPaymentSignature({
          orderId: 'o',
          paymentId: 'p',
          signature: 'stub_ok',
        }),
      ).toThrow(ServiceUnavailableException);
    });

    it('rejects all webhooks without webhook secret', () => {
      expect(client.verifyWebhookSignature('{}', 'stub_x')).toBe(false);
      expect(client.verifyWebhookSignature('{}', undefined)).toBe(false);
    });
  });

  describe('signed webhook', () => {
    const secret = 'whsec_test_123';
    const client = new RazorpayClient(
      new ConfigService({
        NODE_ENV: 'production',
        RAZORPAY_KEY_ID: 'rzp_live_x',
        RAZORPAY_KEY_SECRET: 'keysecret',
        RAZORPAY_WEBHOOK_SECRET: secret,
      }),
    );

    it('accepts valid HMAC over raw body', () => {
      const raw = '{"event":"payment.captured","id":"evt_1"}';
      const sig = createHmac('sha256', secret).update(raw).digest('hex');
      expect(client.verifyWebhookSignature(raw, sig)).toBe(true);
    });

    it('rejects invalid signature', () => {
      expect(client.verifyWebhookSignature('{"a":1}', 'deadbeef')).toBe(false);
    });

    it('rejects modified payload', () => {
      const raw = '{"event":"payment.captured","id":"evt_1"}';
      const sig = createHmac('sha256', secret).update(raw).digest('hex');
      expect(
        client.verifyWebhookSignature(
          '{"event":"payment.captured","id":"evt_2"}',
          sig,
        ),
      ).toBe(false);
    });
  });
});
