import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';

export type WaitlistRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: string;
  interest: string | null;
  language: string;
  utmSource: string | null;
  utmCampaign: string | null;
  signupCount: number;
  contactedAt: string | null;
  createdAt: string;
};

export type WaitlistSummary = {
  total: number;
  last7Days: number;
  contacted: number;
};

// Waitlist sign-ups are platform-level (no institute), so no organisation header is sent.
const opts = { skipOrgHeader: true } as const;

export function useWaitlist(params: ListParams) {
  const query = toApiQuery(params);
  return useQuery({
    queryKey: ['admin', 'waitlist', query],
    queryFn: () => api<Paged<WaitlistRow>>(`/admin/waitlist${toQuery(query)}`, {}, opts),
    placeholderData: keepPreviousData,
  });
}

export function useWaitlistSummary() {
  return useQuery({
    queryKey: ['admin', 'waitlist', 'summary'],
    queryFn: () => api<WaitlistSummary>('/admin/waitlist/summary', {}, opts),
    staleTime: 60_000,
  });
}

export function useSetContacted() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, contacted }: { id: string; contacted: boolean }) =>
      api<WaitlistRow>(
        `/admin/waitlist/${id}`,
        { method: 'PATCH', body: JSON.stringify({ contacted }) },
        opts,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin', 'waitlist'] }),
  });
}
