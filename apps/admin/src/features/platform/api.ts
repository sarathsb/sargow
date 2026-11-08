import { api } from '../../lib/api';

export type InstituteRow = {
  id: string;
  name: string;
  code: string;
  status: string;
  contactEmail?: string | null;
  phone?: string | null;
  students: number;
  staff: number;
  batches: number;
  branches: number;
  openLeads: number;
  feesCollectedInPaise: number;
  feesPendingInPaise: number;
};

export type InstituteOverview = {
  totals: {
    institutes: number;
    students: number;
    staff: number;
    batches: number;
    openLeads: number;
    feesCollectedInPaise: number;
    feesPendingInPaise: number;
  };
  institutes: InstituteRow[];
};

type InstituteRef = { id: string; name: string; code: string };

export type AllStudentRow = {
  id: string;
  admissionNumber?: string | null;
  status: string;
  organization: InstituteRef;
  branch?: { name: string } | null;
  user: {
    displayName?: string | null;
    email?: string | null;
    phone?: string | null;
  };
};

export type AllLeadRow = {
  id: string;
  studentName: string;
  parentName?: string | null;
  phone: string;
  courseInterest?: string | null;
  source: string;
  status: string;
  organization: InstituteRef;
};

type Page<T> = { items: T[]; meta: { total: number } };

function query(params: Record<string, string | number>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== '') search.set(key, String(value));
  }
  return search.toString();
}

const platform = { skipOrgHeader: true };

export const institutes = {
  overview: () =>
    api<InstituteOverview>('/admin/institutes/overview', {}, platform),
  students: (params: { search: string; organizationId: string; page: number }) =>
    api<Page<AllStudentRow>>(
      `/admin/institutes/students?${query({ ...params, limit: 50 })}`,
      {},
      platform,
    ),
  leads: (params: { search: string; organizationId: string; page: number }) =>
    api<Page<AllLeadRow>>(
      `/admin/institutes/leads?${query({ ...params, limit: 50 })}`,
      {},
      platform,
    ),
};

export function rupees(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN')}`;
}
