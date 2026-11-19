import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';

export type AuditLogRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor: { id: string; displayName: string | null; email: string | null } | null;
  organization: { id: string; name: string; code: string } | null;
};

const opts = { skipOrgHeader: true } as const;

export function useAuditLogs(params: ListParams) {
  const query = toApiQuery(params);
  return useQuery({
    queryKey: ['admin', 'audit-logs', query],
    queryFn: () => api<Paged<AuditLogRow>>(`/admin/audit-logs${toQuery(query)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
}

export function useAuditFacets() {
  return useQuery({
    queryKey: ['admin', 'audit-logs', 'facets'],
    queryFn: () => api<{ actions: string[]; entityTypes: string[] }>('/admin/audit-logs/facets', {}, opts),
    staleTime: 5 * 60_000,
  });
}
