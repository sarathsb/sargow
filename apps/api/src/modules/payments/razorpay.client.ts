import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import {
  allowPaymentStub,
  isProductionNode,
} from '../../config/production-config';

export type RazorpayOrder = {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  stub?: boolean;
};

@Injectable()
export class RazorpayClient {
  private readonly logger = new Logger(RazorpayClient.name);
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(private readonly config: ConfigService) {
    this.keyId = this.config.get<string>('RAZORPAY_KEY_ID') ?? '';
    this.keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET') ?? '';
    this.webhookSecret =
      this.config.get<string>('RAZORPAY_WEBHOOK_SECRET') ?? '';
  }

  isConfigured() {
    return Boolean(this.keyId && this.keySecret);
  }

  isWebhookConfigured() {
    return Boolean(this.webhookSecret);
  }

  getKeyId() {
    if (!this.isConfigured()) {
      if (allowPaymentStub(this.config)) return 'rzp_test_stub';
      throw new ServiceUnavailableException(
        'Payment provider is not configured',
      );
    }
    return this.keyId;
  }

  private assertStubAllowed(operation: string) {
    if (allowPaymentStub(this.config)) {
      this.logger.warn(`Payment stub used for ${operation} (non-production)`);
      return;
    }
    throw new ServiceUnavailableException(
      'Payment provider is not configured',
    );
  }

  async createOrder(params: {
    amountInPaise: number;
    currency: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrder> {
    if (!this.isConfigured()) {
      this.assertStubAllowed('createOrder');
      const id = `order_stub_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
      return {
        id,
        amount: params.amountInPaise,
        currency: params.currency,
        receipt: params.receipt,
        status: 'created',
        stub: true,
      };
    }

    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
      'base64',
    );
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountInPaise,
        currency: params.currency,
        receipt: params.receipt.slice(0, 40),
        notes: params.notes,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      this.logger.error(`Razorpay order failed: ${res.status}`);
      throw new ServiceUnavailableException('Payment provider order failed');
    }
    return (await res.json()) as RazorpayOrder;
  }

  verifyPaymentSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }) {
    if (!this.keySecret) {
      if (!allowPaymentStub(this.config)) {
        throw new ServiceUnavailableException(
          'Payment provider is not configured',
        );
      }
      return params.signature.startsWith('stub_');
    }
    const body = `${params.orderId}|${params.paymentId}`;
    const expected = createHmac('sha256', this.keySecret)
      .update(body)
      .digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(params.signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /**
   * Razorpay webhook HMAC over the exact raw body string.
   * Never accept unsigned webhooks in production.
   */
  async createRefund(params: {
    providerPaymentId: string;
    amountInPaise: number;
    notes?: Record<string, string>;
  }) {
    if (!this.isConfigured()) {
      this.assertStubAllowed('createRefund');
      return {
        id: `rfnd_stub_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        stub: true as const,
      };
    }
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
      'base64',
    );
    const res = await fetch('https://api.razorpay.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        payment_id: params.providerPaymentId,
        amount: params.amountInPaise,
        notes: params.notes,
      }),
    });
    if (!res.ok) {
      this.logger.error(`Razorpay refund failed: ${res.status}`);
      throw new ServiceUnavailableException('Payment provider refund failed');
    }
    return (await res.json()) as { id: string; stub?: boolean };
  }

  verifyWebhookSignature(rawBody: string, signature: string | undefined) {
    if (!this.webhookSecret) {
      if (isProductionNode(this.config) || !allowPaymentStub(this.config)) {
        this.logger.error('Webhook rejected: RAZORPAY_WEBHOOK_SECRET not set');
        return false;
      }
      // Dev-only: require an explicit stub signature — never accept missing signature.
      return Boolean(signature?.startsWith('stub_'));
    }
    if (!signature) return false;
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
