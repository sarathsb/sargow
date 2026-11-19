import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';
import type { Localized } from '../content-admin/api';

const opts = { skipOrgHeader: true } as const;
const json = (method: string, body?: unknown) => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const FEATURES = [
  { key: 'premiumQuizzes', label: 'Premium quizzes' },
  { key: 'premiumMaterials', label: 'Premium notes and PDFs' },
  { key: 'advancedMocks', label: 'Full mock tests' },
  { key: 'analytics', label: 'Detailed progress reports' },
  { key: 'adFree', label: 'No ads' },
] as const;

export type Plan = {
  id: string;
  code: string;
  name: Localized;
  description: Localized | null;
  priceInPaise: number;
  currency: string;
  interval: 'month' | 'quarter' | 'year';
  durationDays: number;
  features: Record<string, boolean>;
  allowAutopay: boolean;
  razorpayPlanId: string | null;
  isActive: boolean;
  sortOrder: number;
  activeSubscribers: number;
  _count: { subscriptions: number };
};

export function usePlans() {
  return useQuery({ queryKey: ['admin', 'plans'], queryFn: () => api<Plan[]>('/admin/plans', {}, opts) });
}

export function usePlanMutations() {
  const qc = useQueryClient();
  const done = (msg: string) => () => {
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ['admin', 'plans'] });
  };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong');
  return {
    save: useMutation({
      mutationFn: (v: { id?: string; body: Record<string, unknown> }) =>
        api<Plan>(v.id ? `/admin/plans/${v.id}` : '/admin/plans', json(v.id ? 'PATCH' : 'POST', v.body), opts),
      onSuccess: done('Plan saved'),
      onError: fail,
    }),
    sync: useMutation({
      mutationFn: (id: string) => api<Plan>(`/admin/plans/${id}/sync-razorpay`, json('POST'), opts),
      onSuccess: done('Synced to Razorpay; auto-pay is ready'),
      onError: fail,
    }),
  };
}

export type PaymentRow = {
  id: string;
  purpose: 'SUBSCRIPTION' | 'LIVE_CLASS' | 'INSTITUTE_FEE';
  status: 'CREATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  amountInPaise: number;
  method: string | null;
  providerPaymentId: string | null;
  receiptNumber: string | null;
  paidAt: string | null;
  createdAt: string;
  planCode: string | null;
  refundedInPaise: number;
  user: { id: string; displayName: string | null; email: string | null };
};

export function usePayments(params: ListParams) {
  const q = toApiQuery(params);
  return useQuery({
    queryKey: ['admin', 'payments', q],
    queryFn: () => api<Paged<PaymentRow> & { totals: { successInPaise: number } }>(`/admin/payments${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
}

export type PaymentDetail = PaymentRow & {
  currency: string;
  providerOrderId: string | null;
  metadata: Record<string, unknown> | null;
  refundableInPaise: number;
  subscription: { id: string; status: string; mode: string; endsAt: string; plan: { code: string; name: Localized } } | null;
  transactions: Array<{ id: string; eventType: string; createdAt: string }>;
  platformRefunds: Array<{ id: string; amountInPaise: number; reason: string; status: string; revokedAccess: boolean; createdAt: string; createdBy: { displayName: string | null; email: string | null } | null }>;
  couponRedemption: { coupon: { code: string } } | null;
};

export function usePayment(id: string | null) {
  return useQuery({ queryKey: ['admin', 'payments', 'one', id], queryFn: () => api<PaymentDetail>(`/admin/payments/${id}`, {}, opts), enabled: Boolean(id) });
}

export function useRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; amountInPaise: number; reason: string; revokeAccess: boolean }) =>
      api(`/admin/payments/${v.id}/refund`, json('POST', { amountInPaise: v.amountInPaise, reason: v.reason, revokeAccess: v.revokeAccess }), opts),
    onSuccess: () => {
      toast.success('Refund started. Razorpay usually settles it in 5–7 working days.');
      qc.invalidateQueries({ queryKey: ['admin', 'payments'] });
      qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Refund failed'),
  });
}

export type SubscriptionRow = {
  id: string;
  status: 'PENDING' | 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
  mode: 'ONE_TIME' | 'AUTOPAY';
  startsAt: string;
  endsAt: string;
  autoRenew: boolean;
  cancelledAt: string | null;
  user: { id: string; displayName: string | null; email: string | null };
  plan: { id: string; code: string; name: Localized; priceInPaise: number };
  _count: { payments: number };
};

export function useSubscriptions(params: ListParams) {
  const q = toApiQuery(params);
  return useQuery({
    queryKey: ['admin', 'subscriptions', q],
    queryFn: () => api<Paged<SubscriptionRow>>(`/admin/subscriptions${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
}

export function useSubscriptionActions() {
  const qc = useQueryClient();
  const ok = (msg: string) => () => {
    toast.success(msg);
    qc.invalidateQueries({ queryKey: ['admin', 'subscriptions'] });
  };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong');
  return {
    cancel: useMutation({
      mutationFn: (v: { id: string; atPeriodEnd: boolean; reason: string }) => api(`/admin/subscriptions/${v.id}/cancel`, json('POST', { atPeriodEnd: v.atPeriodEnd, reason: v.reason }), opts),
      onSuccess: ok('Subscription cancelled'),
      onError: fail,
    }),
    extend: useMutation({
      mutationFn: (v: { id: string; days: number; reason: string }) => api(`/admin/subscriptions/${v.id}/extend`, json('POST', { days: v.days, reason: v.reason }), opts),
      onSuccess: ok('Days added'),
      onError: fail,
    }),
  };
}

export type Coupon = {
  id: string;
  code: string;
  description: string | null;
  discountType: string;
  discountValue: string | number;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
};

export function useCoupons() {
  return useQuery({ queryKey: ['admin', 'coupons'], queryFn: () => api<Coupon[]>('/admin/coupons', {}, opts) });
}

export function useSaveCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; body: Record<string, unknown> }) => api<Coupon>(v.id ? `/admin/coupons/${v.id}` : '/admin/coupons', json(v.id ? 'PATCH' : 'POST', v.body), opts),
    onSuccess: () => {
      toast.success('Coupon saved');
      qc.invalidateQueries({ queryKey: ['admin', 'coupons'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
}
