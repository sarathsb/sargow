import { api } from '../../lib/api';

export type Organization = {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  contactEmail?: string | null;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  status: string;
  timezone: string;
  defaultLanguage: string;
  membershipRole?: string;
  _count?: {
    memberships: number;
    branches: number;
    academicYears: number;
  };
};

export type Branch = {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  contactEmail?: string | null;
  phone?: string | null;
  status: string;
};

export type AcademicYear = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
};

export function listMyOrganizations() {
  return api<Organization[]>('/organizations/mine', {}, { skipOrgHeader: true });
}

export function getOrganization(id: string) {
  return api<Organization>(`/organizations/${id}`, {}, { organizationId: id });
}

export function createOrganization(payload: {
  name: string;
  code: string;
  description?: string;
  contactEmail?: string;
}) {
  return api<Organization>(
    '/organizations',
    { method: 'POST', body: JSON.stringify(payload) },
    { skipOrgHeader: true },
  );
}

export function updateOrganization(
  id: string,
  payload: Partial<Organization>,
) {
  return api<Organization>(
    `/organizations/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    { organizationId: id },
  );
}

export function listBranches(orgId: string) {
  return api<Branch[]>(`/organizations/${orgId}/branches`, {}, { organizationId: orgId });
}

export function createBranch(
  orgId: string,
  payload: { name: string; code: string; address?: string },
) {
  return api<Branch>(
    `/organizations/${orgId}/branches`,
    { method: 'POST', body: JSON.stringify(payload) },
    { organizationId: orgId },
  );
}

export function listAcademicYears(orgId: string) {
  return api<AcademicYear[]>(
    `/organizations/${orgId}/academic-years`,
    {},
    { organizationId: orgId },
  );
}

export function createAcademicYear(
  orgId: string,
  payload: {
    name: string;
    startDate: string;
    endDate: string;
    isCurrent?: boolean;
    status?: string;
  },
) {
  return api<AcademicYear>(
    `/organizations/${orgId}/academic-years`,
    { method: 'POST', body: JSON.stringify(payload) },
    { organizationId: orgId },
  );
}
