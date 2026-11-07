import { api, getActiveOrganizationId } from '../../lib/api';

export type Localized = Record<string, string> | string;

export const EDUCATION_LEVELS = [
  ['KG', 'Kindergarten'],
  ['LP', 'Lower Primary'],
  ['UP', 'Upper Primary'],
  ['HS', 'High School'],
  ['HSS', 'Higher Secondary'],
  ['VHSE', 'Vocational HS'],
  ['UG', 'Undergraduate'],
  ['PG', 'Postgraduate'],
  ['COMPETITIVE', 'Competitive exams'],
  ['SKILL', 'Skills & languages'],
] as const;

export type TaxonomyExam = {
  id: string;
  slug: string;
  code: string;
  name: Localized;
  level: string | null;
  status: string;
  _count?: { subjects: number; questions: number };
};
export type TaxonomyNode = {
  id: string;
  name: Localized;
  status: string;
  _count?: { topics?: number; questions: number };
};

const json = (method: string, body?: unknown) => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const taxonomy = {
  exams: () => api<TaxonomyExam[]>('/admin/taxonomy/exams'),
  subjects: (examId: string) =>
    api<TaxonomyNode[]>(`/admin/taxonomy/subjects?examId=${examId}`),
  topics: (subjectId: string) =>
    api<TaxonomyNode[]>(`/admin/taxonomy/topics?subjectId=${subjectId}`),
  createExam: (body: {
    slug: string;
    code: string;
    level: string;
    name: Record<string, string>;
  }) => api<TaxonomyExam>('/admin/taxonomy/exams', json('POST', body)),
  createSubject: (body: {
    examId: string;
    slug: string;
    name: Record<string, string>;
  }) => api<TaxonomyNode>('/admin/taxonomy/subjects', json('POST', body)),
  createTopic: (body: {
    subjectId: string;
    slug: string;
    name: Record<string, string>;
  }) => api<TaxonomyNode>('/admin/taxonomy/topics', json('POST', body)),
  setStatus: (kind: 'exams' | 'subjects' | 'topics', id: string, status: string) =>
    api(`/admin/taxonomy/${kind}/${id}`, json('PATCH', { status })),
};

export type FeedItem = {
  id: string;
  kind: 'NEWS' | 'CURRENT_AFFAIRS' | 'GK';
  category: string;
  title: Localized;
  summary?: Localized | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  isHighlight: boolean;
  status: string;
  publishedAt?: string | null;
};

export const feed = {
  list: (kind: string) =>
    api<{ items: FeedItem[] }>(`/admin/feed?kind=${kind}&limit=50`),
  create: (body: Record<string, unknown>) =>
    api<FeedItem>('/admin/feed', json('POST', body)),
  publish: (id: string) => api(`/admin/feed/${id}/publish`, json('POST')),
  archive: (id: string) => api(`/admin/feed/${id}/archive`, json('POST')),
};

export type BlogComment = {
  id: string;
  body: string;
  status: 'VISIBLE' | 'HIDDEN';
  createdAt: string;
  user: { id: string; displayName?: string | null };
  blog: { id: string; slug: string; title: Localized };
};

export const comments = {
  list: (status: string) =>
    api<BlogComment[]>(`/admin/blogs/comments?status=${status}`),
  moderate: (id: string, status: string) =>
    api(`/admin/blogs/comments/${id}`, json('PATCH', { status })),
};

export type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'FOLLOW_UP'
  | 'DEMO_CLASS'
  | 'ADMITTED'
  | 'LOST';

export type Lead = {
  id: string;
  studentName: string;
  parentName?: string | null;
  phone: string;
  email?: string | null;
  courseInterest?: string | null;
  source: string;
  status: LeadStatus;
  nextFollowUpAt?: string | null;
  createdAt: string;
};
export type LeadActivity = {
  id: string;
  type: string;
  body: string;
  createdAt: string;
};

function leadsPath(suffix = '') {
  const orgId = getActiveOrganizationId();
  if (!orgId) throw new Error('Select an institute first');
  return `/organizations/${orgId}/leads${suffix}`;
}

export const leads = {
  list: () => api<Lead[]>(leadsPath()),
  get: (id: string) =>
    api<Lead & { activities: LeadActivity[] }>(leadsPath(`/${id}`)),
  create: (body: Record<string, unknown>) =>
    api<Lead>(leadsPath(), json('POST', body)),
  update: (id: string, body: Record<string, unknown>) =>
    api<Lead>(leadsPath(`/${id}`), json('PATCH', body)),
  addActivity: (id: string, type: string, body: string) =>
    api(leadsPath(`/${id}/activities`), json('POST', { type, body })),
  admit: (id: string, email?: string) =>
    api<Lead>(leadsPath(`/${id}/admit`), json('POST', email ? { email } : {})),
};

export function text(value: Localized | null | undefined) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value.en ?? Object.values(value)[0] ?? '';
}

export function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
