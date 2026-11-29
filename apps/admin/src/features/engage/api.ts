import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';
import type { Localized } from '../content-admin/api';

const opts = { skipOrgHeader: true } as const;
const json = (method: string, body?: unknown) => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong');

export const CHANNELS = [
  { value: 'PUSH', label: 'Push' },
  { value: 'IN_APP', label: 'In-app' },
  { value: 'EMAIL', label: 'Email' },
] as const;
export type Channel = (typeof CHANNELS)[number]['value'];

export const LEVELS = ['KG', 'LP', 'UP', 'HS', 'HSS', 'VHSE', 'UG', 'PG', 'COMPETITIVE', 'SKILL'] as const;

export type SegmentRules = {
  levels?: string[];
  examIds?: string[];
  plan?: 'FREE' | 'PREMIUM';
  language?: 'en' | 'ml' | 'hi';
  activeWithinDays?: number;
  inactiveForDays?: number;
  ageGroup?: 'MINOR' | 'ADULT';
};
export type Segment = { id: string; name: string; rules: SegmentRules; createdAt: string };
export type Template = { id: string; name: string; title: Localized; body: Localized; linkUrl: string | null };
export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELLED';
export type Campaign = {
  id: string;
  name: string;
  status: CampaignStatus;
  channels: Channel[];
  segmentId: string | null;
  templateId: string | null;
  segment: { id: string; name: string } | null;
  content: { title: Localized; body: Localized } | null;
  linkUrl: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  reachCount: number;
  openCount: number;
  lastError: string | null;
  createdAt: string;
};
export type CampaignStats = {
  status: CampaignStatus;
  lastError: string | null;
  channels: Array<{ channel: Channel; sent: number; failed: number; skipped: number; opened: number; clicked: number }>;
  failures: Array<{ reason: string; count: number }>;
};
export type AdPlacement = {
  id: string;
  key: string;
  name: string;
  screen: string;
  format: 'BANNER' | 'NATIVE' | 'INTERSTITIAL' | 'REWARDED';
  androidUnitId: string;
  iosUnitId: string | null;
  dailyCap: number | null;
  minIntervalSec: number | null;
  isEnabled: boolean;
};
export type Banner = {
  id: string;
  title: Localized;
  imageUrl: string;
  linkUrl: string | null;
  examId: string | null;
  isActive: boolean;
  sortOrder: number;
  startsAt: string | null;
  endsAt: string | null;
};
export type Affiliate = {
  id: string;
  name: string;
  url: string;
  partner: string | null;
  commissionPct: string;
  isActive: boolean;
  clickCount: number;
  conversionCount: number;
};
export type AffiliateClicks = {
  affiliate: { id: string; name: string; partner: string | null; totalClicks: number; conversions: number };
  total: number;
  days: Array<{ day: string; clicks: number; users: number }>;
};

const keys = {
  segments: ['admin', 'segments'],
  templates: ['admin', 'templates'],
  campaigns: ['admin', 'campaigns'],
  placements: ['admin', 'ad-placements'],
  banners: ['admin', 'banners'],
  affiliates: ['admin', 'affiliates'],
};

export const useSegments = () => useQuery({ queryKey: keys.segments, queryFn: () => api<Segment[]>('/admin/segments', {}, opts) });
export const useTemplates = () => useQuery({ queryKey: keys.templates, queryFn: () => api<Template[]>('/admin/notification-templates', {}, opts) });
export const usePlacements = () => useQuery({ queryKey: keys.placements, queryFn: () => api<AdPlacement[]>('/admin/ad-placements', {}, opts) });
export const useBanners = () => useQuery({ queryKey: keys.banners, queryFn: () => api<Banner[]>('/admin/banners', {}, opts) });
export const useAffiliates = () => useQuery({ queryKey: keys.affiliates, queryFn: () => api<Affiliate[]>('/admin/affiliates', {}, opts) });

/** Live audience size for a set of rules. */
export function useSegmentPreview(rules: SegmentRules) {
  return useQuery({
    queryKey: ['admin', 'segment-preview', rules],
    queryFn: () => api<{ count: number; sample: Array<{ id: string; displayName: string | null; email: string | null }> }>('/admin/segments/preview', json('POST', { rules }), opts),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useCampaigns(params: ListParams) {
  const q = toApiQuery(params);
  return useQuery({
    queryKey: [...keys.campaigns, q],
    queryFn: () => api<Paged<Campaign>>(`/admin/campaigns${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.items.some((c) => c.status === 'SENDING') ? 5_000 : false),
  });
}

export function useCampaign(id: string | undefined) {
  return useQuery({ queryKey: [...keys.campaigns, 'one', id], queryFn: () => api<Campaign>(`/admin/campaigns/${id}`, {}, opts), enabled: Boolean(id) });
}

export function useCampaignStats(id: string | undefined, live: boolean) {
  return useQuery({
    queryKey: [...keys.campaigns, 'stats', id],
    queryFn: () => api<CampaignStats>(`/admin/campaigns/${id}/stats`, {}, opts),
    enabled: Boolean(id),
    refetchInterval: live ? 5_000 : false,
  });
}

export function useAffiliateClicks(id: string | null, from: string, to: string) {
  return useQuery({
    queryKey: [...keys.affiliates, 'clicks', id, from, to],
    queryFn: () => api<AffiliateClicks>(`/admin/affiliates/${id}/clicks${toQuery({ from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined, to: to ? new Date(`${to}T23:59:59`).toISOString() : undefined })}`, {}, opts),
    enabled: Boolean(id),
  });
}

/** Create / update / delete for a simple resource, with toasts and list refresh. */
function useCrud<T>(path: string, key: string[], noun: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  return {
    save: useMutation({
      mutationFn: (v: { id?: string; body: unknown; method?: 'PUT' | 'PATCH' }) => api<T>(v.id ? `${path}/${v.id}` : path, json(v.id ? (v.method ?? 'PUT') : 'POST', v.body), opts),
      onSuccess: () => {
        toast.success(`${noun} saved`);
        refresh();
      },
      onError: fail,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api(`${path}/${id}`, json('DELETE'), opts),
      onSuccess: () => {
        toast.success(`${noun} deleted`);
        refresh();
      },
      onError: fail,
    }),
  };
}

export const useSegmentCrud = () => useCrud<Segment>('/admin/segments', keys.segments, 'Segment');
export const useTemplateCrud = () => useCrud<Template>('/admin/notification-templates', keys.templates, 'Template');
export const usePlacementCrud = () => useCrud<AdPlacement>('/admin/ad-placements', keys.placements, 'Placement');
export const useBannerCrud = () => useCrud<Banner>('/admin/banners', keys.banners, 'Banner');
export const useAffiliateCrud = () => useCrud<Affiliate>('/admin/affiliates', keys.affiliates, 'Affiliate link');

export function useCampaignActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: keys.campaigns });
  return {
    save: useMutation({
      mutationFn: (v: { id?: string; body: unknown }) => api<Campaign>(v.id ? `/admin/campaigns/${v.id}` : '/admin/campaigns', json(v.id ? 'PUT' : 'POST', v.body), opts),
      onSuccess: refresh,
      onError: fail,
    }),
    schedule: useMutation({
      mutationFn: (v: { id: string; scheduledAt?: string }) => api<Campaign>(`/admin/campaigns/${v.id}/schedule`, json('POST', v.scheduledAt ? { scheduledAt: v.scheduledAt } : {}), opts),
      onSuccess: (c) => {
        toast.success(c.status === 'SCHEDULED' ? 'Campaign scheduled' : 'Sending started');
        refresh();
      },
      onError: fail,
    }),
    cancel: useMutation({
      mutationFn: (id: string) => api(`/admin/campaigns/${id}/cancel`, json('POST'), opts),
      onSuccess: () => {
        toast.success('Campaign cancelled');
        refresh();
      },
      onError: fail,
    }),
  };
}

/** One-line summary of segment rules for lists. */
export function describeRules(r: SegmentRules | null | undefined) {
  if (!r) return 'Everyone';
  const parts: string[] = [];
  if (r.levels?.length) parts.push(r.levels.join(', '));
  if (r.examIds?.length) parts.push(`${r.examIds.length} exam${r.examIds.length > 1 ? 's' : ''}`);
  if (r.plan) parts.push(r.plan === 'PREMIUM' ? 'Premium' : 'Free');
  if (r.language) parts.push({ en: 'English', ml: 'Malayalam', hi: 'Hindi' }[r.language]);
  if (r.activeWithinDays) parts.push(`active in ${r.activeWithinDays}d`);
  if (r.inactiveForDays) parts.push(`inactive ${r.inactiveForDays}d+`);
  if (r.ageGroup) parts.push(r.ageGroup === 'MINOR' ? 'under 18' : '18+');
  return parts.length ? parts.join(' · ') : 'Everyone';
}
