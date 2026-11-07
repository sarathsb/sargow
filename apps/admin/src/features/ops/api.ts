import { api, getActiveOrganizationId } from '../../lib/api';

function orgPath(suffix: string) {
  const orgId = getActiveOrganizationId();
  if (!orgId) throw new Error('Select an organization first');
  return `/organizations/${orgId}${suffix}`;
}

export type TimetableSlot = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  title: string;
  subject?: string | null;
  teacherName?: string | null;
  room?: string | null;
  batch?: { id: string; name: string; code: string } | null;
};

export type ParentLink = {
  id: string;
  relationship?: string | null;
  parentUser: { id: string; email?: string | null; displayName?: string | null };
  student: {
    id: string;
    user: { id: string; email?: string | null; displayName?: string | null };
  };
};

export type Localized = Record<string, string> | string;

export function localized(value: Localized | null | undefined, locale = 'en') {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[locale] ?? value.en ?? Object.values(value)[0] ?? '';
}

export async function listTimetable() {
  return api<TimetableSlot[]>(orgPath('/timetable'));
}

export async function createTimetableSlot(body: {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  title: string;
  subject?: string;
  teacherName?: string;
  room?: string;
  batchId?: string;
}) {
  return api<TimetableSlot>(orgPath('/timetable'), {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteTimetableSlot(slotId: string) {
  return api<{ id: string; deleted: boolean }>(orgPath(`/timetable/${slotId}`), {
    method: 'DELETE',
  });
}

export async function listParentLinks() {
  return api<ParentLink[]>(orgPath('/parents'));
}

export async function parentPortalSummary() {
  return api<{ linkedPairs: number; uniqueParents: number }>(
    orgPath('/parents/portal/summary'),
  );
}

export async function exportReport(type: 'students' | 'dashboard') {
  const orgId = getActiveOrganizationId();
  if (!orgId) throw new Error('Select an organization first');
  const token = localStorage.getItem('vm_access_token');
  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';
  const res = await fetch(
    `${base}/organizations/${orgId}/reports/export?type=${type}`,
    {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
        'X-Organization-Id': orgId,
      },
    },
  );
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${type}-${orgId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function adminListBlogs() {
  return api<{ items: Array<Record<string, unknown>> }>('/admin/blogs');
}

export async function createBlog(body: {
  slug: string;
  title: Record<string, string>;
  body: Record<string, string>;
  excerpt?: Record<string, string>;
  locale?: string;
}) {
  return api('/admin/blogs', { method: 'POST', body: JSON.stringify(body) });
}

export async function publishBlog(id: string) {
  return api(`/admin/blogs/${id}/publish`, { method: 'POST' });
}

export async function adminListMaterials() {
  return api<{ items: Array<Record<string, unknown>> }>('/admin/study-materials');
}

export async function createMaterial(body: {
  slug: string;
  title: Record<string, string>;
  materialType?: string;
  isPremium?: boolean;
  locale?: string;
}) {
  return api('/admin/study-materials', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function publishMaterial(id: string) {
  return api(`/admin/study-materials/${id}/publish`, { method: 'POST' });
}

export async function listLeaderboard(period: string) {
  return api<
    Array<{
      rank: number;
      score: string | number;
      user?: { displayName?: string | null } | null;
    }>
  >(`/leaderboard?period=${period}`);
}

export async function listTaxonomyExams() {
  return api<
    Array<{
      id: string;
      code: string;
      name: Localized;
      status: string;
      _count?: { subjects: number; questions: number };
    }>
  >('/admin/taxonomy/exams');
}

export async function listTaxonomySubjects(examId: string) {
  return api<
    Array<{
      id: string;
      name: Localized;
      status: string;
      _count?: { topics: number; questions: number };
    }>
  >(`/admin/taxonomy/subjects?examId=${examId}`);
}

export async function createTaxonomySubject(body: {
  examId: string;
  slug: string;
  name: Record<string, string>;
}) {
  return api('/admin/taxonomy/subjects', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function listCoupons() {
  return api<
    Array<{
      id: string;
      code: string;
      discountType: string;
      discountValue: string | number;
      usedCount: number;
      maxUses?: number | null;
      isActive: boolean;
    }>
  >('/admin/coupons');
}

export async function createCoupon(body: {
  code: string;
  discountType: string;
  discountValue: number;
  description?: string;
  maxUses?: number;
}) {
  return api('/admin/coupons', { method: 'POST', body: JSON.stringify(body) });
}

export async function listCampaigns() {
  return api<
    Array<{
      id: string;
      name: string;
      channel: string;
      status: string;
      reachCount: number;
      openCount: number;
      title: string;
    }>
  >('/admin/campaigns');
}

export async function createCampaign(body: {
  name: string;
  channel: string;
  title: string;
  body: string;
}) {
  return api<{ id: string }>('/admin/campaigns', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function sendCampaign(id: string) {
  return api(`/admin/campaigns/${id}/send`, { method: 'POST' });
}

export async function listFeatureFlags() {
  return api<
    Array<{ id: string; key: string; description?: string | null; enabled: boolean }>
  >('/admin/feature-flags');
}

export async function upsertFeatureFlag(body: {
  key: string;
  enabled: boolean;
  description?: string;
}) {
  return api('/admin/feature-flags', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function listSupportTickets() {
  return api<
    Array<{
      id: string;
      subject: string;
      priority: string;
      status: string;
      createdBy?: { displayName?: string | null } | null;
    }>
  >('/admin/support/tickets');
}

export async function listAuditLogs() {
  return api<
    Array<{
      id: string;
      action: string;
      entityType: string;
      createdAt: string;
      actor?: { displayName?: string | null; email?: string | null } | null;
    }>
  >('/admin/audit-logs?limit=40');
}

export async function analyticsSummary() {
  return api<{
    eventsLast7Days: number;
    attemptsLast7Days: number;
    activeSubscriptions: number;
    byDay: Array<{ day: string; count: number }>;
    topEvents: Array<{ eventName: string; count: number }>;
  }>('/admin/analytics/summary');
}

export async function subscriptionAnalytics() {
  return api<{
    activeSubscriptions: number;
    revenueInPaise: number;
    successfulPayments: number;
    byPlan: Array<{ plan: { code?: string; name?: Localized }; count: number }>;
  }>('/admin/subscriptions/analytics');
}

export async function listAffiliates() {
  return api<
    Array<{
      id: string;
      name: string;
      url: string;
      clickCount: number;
      conversionCount: number;
      commissionPct: string | number;
      isActive: boolean;
    }>
  >('/admin/affiliates');
}

export async function createAffiliate(body: {
  name: string;
  url: string;
  commissionPct?: number;
}) {
  return api('/admin/affiliates', { method: 'POST', body: JSON.stringify(body) });
}

export async function listBanners() {
  return api<
    Array<{
      id: string;
      title: Localized;
      imageUrl: string;
      isActive: boolean;
      linkUrl?: string | null;
    }>
  >('/admin/banners');
}

export async function createBanner(body: {
  title: Record<string, string>;
  imageUrl: string;
  linkUrl?: string;
}) {
  return api('/admin/banners', { method: 'POST', body: JSON.stringify(body) });
}

export async function listAdminReviews() {
  return api<
    Array<{
      id: string;
      entityType: string;
      rating: number;
      comment?: string | null;
      user?: { displayName?: string | null } | null;
    }>
  >('/admin/reviews');
}

export type AdminUserRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  roles: Array<{ code: string; name: string }>;
  isActive: boolean;
  isSuspended: boolean;
  createdAt: string;
  planName: string | null;
};

export type PageMeta = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export async function listAdminUsers(params?: { search?: string; page?: number }) {
  const q = new URLSearchParams();
  if (params?.search?.trim()) q.set('search', params.search.trim());
  if (params?.page) q.set('page', String(params.page));
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return api<{ items: AdminUserRow[]; meta: PageMeta }>(`/admin/users${suffix}`, {}, {
    skipOrgHeader: true,
  });
}

export async function patchAdminUserStatus(
  id: string,
  body: { isActive?: boolean; isSuspended?: boolean },
) {
  return api<AdminUserRow>(`/admin/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }, { skipOrgHeader: true });
}

export async function listAdminRoles() {
  return api<
    Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      permissions: Array<{ code: string; description: string | null }>;
    }>
  >('/admin/roles', {}, { skipOrgHeader: true });
}
