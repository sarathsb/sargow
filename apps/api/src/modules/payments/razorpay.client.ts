import {
  BadRequestException,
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

/** Razorpay turned the refund down, so no money moved. */
export class RefundRefusedException extends BadRequestException {}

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

  /** A real provider, or the local test stub. */
  canCharge() {
    return this.isConfigured() || allowPaymentStub(this.config);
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
    throw new ServiceUnavailableException('Payment provider is not configured');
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
   * Refunds a captured payment. Repeating a call with the same idempotencyKey
   * and body returns the first refund instead of making another one.
   * Throws RefundRefusedException when Razorpay said no (no money moved), and
   * ServiceUnavailableException when the outcome isn't known.
   */
  async createRefund(params: {
    providerPaymentId: string;
    amountInPaise: number;
    idempotencyKey: string;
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
    const unknown = () =>
      new ServiceUnavailableException(
        'Razorpay did not confirm the refund. Refund the same amount again to check it; the money will not be sent twice.',
      );
    let res: Response;
    try {
      res = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.providerPaymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
            'X-Refund-Idempotency': params.idempotencyKey,
          },
          body: JSON.stringify({
            amount: params.amountInPaise,
            notes: params.notes,
          }),
        },
      );
    } catch (e) {
      this.logger.error(`Razorpay refund got no answer: ${String(e)}`);
      throw unknown();
    }
    if (!res.ok) {
      this.logger.error(`Razorpay refund failed: ${res.status}`);
      // 409: the first request with this key is still running.
      if (res.status >= 500 || [408, 409, 429].includes(res.status))
        throw unknown();
      const body = (await res.json().catch(() => null)) as {
        error?: { description?: string };
      } | null;
      throw new RefundRefusedException(
        `Razorpay refused the refund: ${body?.error?.description ?? res.status}`,
      );
    }
    return (await res.json()) as { id: string; stub?: boolean };
  }

  private async call<T>(
    path: string,
    body: unknown,
    operation: string,
  ): Promise<T> {
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString(
      'base64',
    );
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      this.logger.error(`Razorpay ${operation} failed: ${res.status}`);
      throw new ServiceUnavailableException(
        `Payment provider ${operation} failed`,
      );
    }
    return (await res.json()) as T;
  }

  /** A Razorpay plan for auto-pay. Plans can't change there, so a new price makes a new plan. */
  async createPlan(params: {
    period: 'monthly' | 'yearly';
    interval: number;
    name: string;
    amountInPaise: number;
    currency: string;
    notes?: Record<string, string>;
  }) {
    if (!this.isConfigured()) {
      this.assertStubAllowed('createPlan');
      return {
        id: `plan_stub_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        stub: true as const,
      };
    }
    return this.call<{ id: string; stub?: boolean }>(
      '/plans',
      {
        period: params.period,
        interval: params.interval,
        item: {
          name: params.name.slice(0, 100),
          amount: params.amountInPaise,
          currency: params.currency,
        },
        notes: params.notes,
      },
      'plan',
    );
  }

  /** An auto-pay mandate; the learner authorises it in Razorpay Checkout with this id. */
  async createSubscription(params: {
    planId: string;
    totalCount: number;
    notes?: Record<string, string>;
  }) {
    if (!this.isConfigured()) {
      this.assertStubAllowed('createSubscription');
      return {
        id: `sub_stub_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        status: 'created',
        short_url: null as string | null,
        stub: true as const,
      };
    }
    return this.call<{
      id: string;
      status: string;
      short_url: string | null;
      stub?: boolean;
    }>(
      '/subscriptions',
      {
        plan_id: params.planId,
        total_count: params.totalCount,
        customer_notify: 1,
        notes: params.notes,
      },
      'subscription',
    );
  }

  /** Stops future charges. With atCycleEnd the learner keeps access until the paid period ends. */
  async cancelSubscription(
    providerSubscriptionId: string,
    atCycleEnd: boolean,
  ) {
    if (!this.isConfigured()) {
      this.assertStubAllowed('cancelSubscription');
      return {
        id: providerSubscriptionId,
        status: 'cancelled',
        stub: true as const,
      };
    }
    return this.call<{ id: string; status: string; stub?: boolean }>(
      `/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`,
      { cancel_at_cycle_end: atCycleEnd ? 1 : 0 },
      'cancel',
    );
  }

  /**
   * Razorpay webhook HMAC over the exact raw body string.
   * Never accept unsigned webhooks in production.
   */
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
