import { api } from '../../lib/api';

export type FeePlan = {
  id: string;
  code: string;
  name: string;
  totalAmountInPaise: number;
  installmentCount: number;
  currency: string;
  isActive: boolean;
};

export type FeeInstallment = {
  id: string;
  sequence: number;
  label?: string | null;
  dueDate: string;
  amountInPaise: number;
  paidAmountInPaise: number;
  status: string;
};

export type FeeAssignment = {
  id: string;
  status: string;
  grossAmountInPaise: number;
  discountAmountInPaise: number;
  netAmountInPaise: number;
  paidAmountInPaise: number;
  currency: string;
  feePlan?: FeePlan;
  studentProfile?: {
    id: string;
    user: { email?: string | null; displayName?: string | null };
  };
  installments?: FeeInstallment[];
};

export type FeeReport = {
  totals: {
    assignedInPaise: number;
    collectedInPaise: number;
    pendingInPaise: number;
    overdueInPaise: number;
    todayCollectedInPaise: number;
    paymentCount: number;
  };
  overdueCount: number;
};

export type CheckoutPayload = {
  paymentId: string;
  amountInPaise: number;
  currency: string;
  providerOrderId: string | null;
  keyId: string;
  status: string;
};

export function listFeePlans(orgId: string) {
  return api<FeePlan[]>(`/organizations/${orgId}/fees/plans`);
}

export function createFeePlan(
  orgId: string,
  body: {
    code: string;
    name: string;
    totalAmountInPaise: number;
    installmentCount?: number;
    description?: string;
  },
) {
  return api<FeePlan>(`/organizations/${orgId}/fees/plans`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function listFeeAssignments(orgId: string, studentProfileId?: string) {
  const q = studentProfileId
    ? `?studentProfileId=${encodeURIComponent(studentProfileId)}`
    : '';
  return api<FeeAssignment[]>(`/organizations/${orgId}/fees/assignments${q}`);
}

export function assignFeePlan(
  orgId: string,
  body: {
    feePlanId: string;
    studentProfileId: string;
    discountAmountInPaise?: number;
    firstDueDate?: string;
  },
) {
  return api<FeeAssignment>(`/organizations/${orgId}/fees/assignments`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function recordManualPayment(
  orgId: string,
  installmentId: string,
  body: {
    amountInPaise: number;
    method: string;
    referenceNumber?: string;
    remarks?: string;
  },
) {
  return api(
    `/organizations/${orgId}/fees/installments/${installmentId}/manual-payments`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function createFeeCheckout(orgId: string, installmentId: string) {
  return api<CheckoutPayload>(
    `/organizations/${orgId}/fees/installments/${installmentId}/checkout`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export function feeReport(orgId: string) {
  return api<FeeReport>(`/organizations/${orgId}/fees/reports/summary`);
}

export type FeeReceipt = {
  id: string;
  receiptNumber: string;
  amountInPaise: number;
  method?: string | null;
  issuedAt: string;
};

export function listFeeReceipts(orgId: string) {
  return api<FeeReceipt[]>(`/organizations/${orgId}/fees/receipts`);
}

export function createFeeRefund(
  orgId: string,
  body: { paymentId: string; amountInPaise: number; reason?: string },
) {
  return api(`/organizations/${orgId}/fees/refunds`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function studentFeeLedger(orgId: string, studentProfileId: string) {
  return api(
    `/organizations/${orgId}/fees/students/${studentProfileId}/ledger`,
  );
}
