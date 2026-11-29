import { useRef, useState, type ReactNode } from 'react';
import type { LearnerApi } from './api';
import { rupees, useData } from './data';
import { ErrorState } from './ui';

export type CheckoutOrder = {
  paymentId: string; providerOrderId: string | null; keyId: string | null;
  amountInPaise: number; currency: string; stub?: boolean;
};
type Verification = { paymentId: string; providerPaymentId: string; providerSignature: string };
type ProviderResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type CheckoutOptions = {
  key: string; amount: number; currency: string; order_id: string; name: string; description: string;
  handler: (result: ProviderResult) => void; modal: { ondismiss: () => void };
};
type RazorpayWindow = Window & { Razorpay?: new (options: CheckoutOptions) => { open: () => void } };
let scriptLoad: Promise<NonNullable<RazorpayWindow['Razorpay']>> | undefined;

function loadCheckout() {
  const windowWithCheckout = window as RazorpayWindow;
  if (windowWithCheckout.Razorpay) return Promise.resolve(windowWithCheckout.Razorpay);
  scriptLoad ??= new Promise<NonNullable<RazorpayWindow['Razorpay']>>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    const fail = () => { script.remove(); reject(new Error('Could not load Razorpay Checkout. Try again.')); };
    script.onload = () => { if (windowWithCheckout.Razorpay) resolve(windowWithCheckout.Razorpay); else fail(); };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error: unknown) => { scriptLoad = undefined; throw error; });
  return scriptLoad;
}

async function checkout(order: CheckoutOrder, description: string): Promise<Verification | null> {
  if (order.stub === true || (!order.keyId && order.providerOrderId?.startsWith('order_stub_'))) {
    if (!window.confirm(`Complete a test payment of ${rupees(order.amountInPaise)}? No money will be charged.`)) return null;
    return { paymentId: order.paymentId, providerPaymentId: `pay_test_${crypto.randomUUID()}`, providerSignature: 'stub_web' };
  }
  if (!order.keyId || !order.providerOrderId) throw new Error('The server did not provide a checkout order.');
  const key = order.keyId;
  const orderId = order.providerOrderId;
  const Razorpay = await loadCheckout();
  return new Promise((resolve, reject) => {
    const payment = new Razorpay({
      key, amount: order.amountInPaise, currency: order.currency, order_id: orderId, name: 'Sargow', description,
      handler(result) {
        if (result.razorpay_order_id !== orderId || !result.razorpay_payment_id || !result.razorpay_signature) {
          reject(new Error('Razorpay did not return verification for this order. Check payment status before trying again.'));
          return;
        }
        resolve({ paymentId: order.paymentId, providerPaymentId: result.razorpay_payment_id, providerSignature: result.razorpay_signature });
      },
      modal: { ondismiss: () => resolve(null) },
    });
    payment.open();
  });
}

export function CheckoutButton({ children, description, order, onPaid }: {
  children: ReactNode; description: string;
  order: (api: LearnerApi) => Promise<CheckoutOrder>;
  onPaid: () => void | Promise<unknown>;
}) {
  const { api } = useData();
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pending = useRef<Verification | null>(null);
  const locked = useRef(false);

  async function pay() {
    if (locked.current || paid) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      pending.current ??= await checkout(await order(api), description);
      if (!pending.current) return;
      await api.request('/payments/verify', { method: 'POST', body: pending.current });
      pending.current = null;
      setPaid(true);
      await onPaid();
    } catch (cause) {
      setError(cause);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <div className="checkout-actions">
    <button type="button" className="button" disabled={busy || paid} onClick={() => { void pay(); }}>
      {busy ? 'Processing…' : paid ? 'Payment verified' : pending.current ? 'Retry payment verification' : children}
    </button>
    {Boolean(error) && <ErrorState error={error} />}
  </div>;
}
