import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { toApiQuery, type ListParams } from '@/components/common/data-table/useListParams';
import { api, toQuery, type Paged } from '@/lib/api';

export type ContentKind = 'materials' | 'blogs' | 'feed' | 'quizzes' | 'mocks' | 'courses';
export type ContentStatus = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
export type WorkflowAction =
  | 'submit'
  | 'approve'
  | 'reject'
  | 'publish'
  | 'schedule'
  | 'unschedule'
  | 'unpublish'
  | 'archive'
  | 'restore';
export type Localized = Partial<Record<'en' | 'ml' | 'hi', string>>;

export type ContentItem = {
  id: string;
  status: ContentStatus;
  title: Localized;
  publishedAt: string | null;
  scheduledAt: string | null;
  updatedAt: string;
  actions: WorkflowAction[];
  [k: string]: unknown;
};

export type Version = {
  id: string;
  action: string;
  createdAt: string;
  actor: { displayName: string | null; email: string | null } | null;
  snapshot: Record<string, unknown>;
};

const opts = { skipOrgHeader: true } as const;
export const contentKeys = {
  all: (kind: ContentKind) => ['admin', 'content', kind] as const,
  item: (kind: ContentKind, id: string) => ['admin', 'content', kind, 'item', id] as const,
};

export function useContentList<T extends ContentItem>(kind: ContentKind, params: ListParams) {
  const q = toApiQuery(params);
  return useQuery({
    queryKey: [...contentKeys.all(kind), 'list', q],
    queryFn: () => api<Paged<T>>(`/admin/content/${kind}${toQuery(q)}`, {}, opts),
    placeholderData: keepPreviousData,
    // Scheduled items go live on their own; keep the status in step.
    refetchInterval: 30_000,
  });
}

export function useContentItem<T extends ContentItem>(kind: ContentKind, id: string | undefined) {
  return useQuery({
    queryKey: contentKeys.item(kind, id ?? 'new'),
    queryFn: () => api<T>(`/admin/content/${kind}/${id}`, {}, opts),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

const DONE: Record<WorkflowAction, string> = {
  submit: 'Sent for review',
  approve: 'Approved',
  reject: 'Sent back to draft',
  publish: 'Published',
  schedule: 'Scheduled',
  unschedule: 'Schedule removed',
  unpublish: 'Unpublished',
  archive: 'Archived',
  restore: 'Restored to draft',
};

export function useTransition(kind: ContentKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; action: WorkflowAction; note?: string; scheduledAt?: string }) =>
      api<ContentItem>(
        `/admin/content/${kind}/${v.id}/transition`,
        { method: 'POST', body: JSON.stringify({ action: v.action, note: v.note, scheduledAt: v.scheduledAt }) },
        opts,
      ),
    onSuccess: (_d, v) => {
      toast.success(DONE[v.action]);
      qc.invalidateQueries({ queryKey: contentKeys.all(kind) });
      // Builder and course pages keep their own copy of the item.
      qc.invalidateQueries({ queryKey: ['admin', 'assessments'] });
      qc.invalidateQueries({ queryKey: ['admin', 'courses'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not change the status'),
  });
}

export function useVersions(kind: ContentKind, id: string, enabled: boolean) {
  return useQuery({
    queryKey: [...contentKeys.item(kind, id), 'versions'],
    queryFn: () => api<Version[]>(`/admin/content/${kind}/${id}/versions`, {}, opts),
    enabled,
  });
}

export function useRestoreVersion(kind: ContentKind, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) =>
      api(`/admin/content/${kind}/${id}/versions/${versionId}/restore`, { method: 'POST' }, opts),
    onSuccess: () => {
      toast.success('Version restored');
      qc.invalidateQueries({ queryKey: contentKeys.all(kind) });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not restore'),
  });
}

/** Create or update through the content type's own admin endpoint. */
export function useSaveContent<Body>(base: string, kind: ContentKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; body: Body }) =>
      api<{ id: string }>(
        v.id ? `${base}/${v.id}` : base,
        { method: v.id ? 'PATCH' : 'POST', body: JSON.stringify(v.body) },
        opts,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: contentKeys.all(kind) }),
  });
}

/** Strips empty languages so the API stores only what was written. */
export function cleanLocalized(v: Localized): Localized {
  return Object.fromEntries(Object.entries(v).filter(([, t]) => t && t.trim())) as Localized;
}

export function useImportPib() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ added: number }>('/admin/feed/import-pib', { method: 'POST' }, opts),
    onSuccess: ({ added }) => {
      toast.success(added ? `${added} drafts added from PIB` : 'No new PIB releases');
      void client.invalidateQueries({ queryKey: contentKeys.all('feed') });
    },
    onError: (e) => toast.error(e.message),
  });
}

export type BlogLikes = { total: number; items: Array<{ userId: string; name: string; likedAt: string }> };

export function useBlogLikes(id: string | undefined) {
  return useQuery({
    queryKey: [...contentKeys.item('blogs', id ?? 'new'), 'likes'],
    queryFn: () => api<BlogLikes>(`/admin/content/blogs/${id}/likes`, {}, opts),
    enabled: Boolean(id),
  });
}

/** Saves the order of the quizzes on screen; the list refreshes with the saved order. */
export function useReorderQuizzes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api<{ ok: true }>('/admin/content/quizzes/order', { method: 'PUT', body: JSON.stringify({ ids }) }, opts),
    onSuccess: () => {
      toast.success('Order saved');
      void qc.invalidateQueries({ queryKey: contentKeys.all('quizzes') });
    },
  });
}

/** Deletes an archived item for good (the API refuses anything not archived or still in use). */
export function useDeletePermanently(kind: ContentKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ deleted: true }>(`/admin/content/${kind}/${id}/permanent`, { method: 'DELETE' }, opts),
    onSuccess: () => {
      toast.success('Deleted permanently');
      void qc.invalidateQueries({ queryKey: contentKeys.all(kind) });
      void qc.invalidateQueries({ queryKey: ['admin', 'assessments'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not delete'),
  });
}

/** English to Malayalam or Hindi, for staff to review (free MyMemory service behind the API). */
export async function translateText(text: string, to: 'ml' | 'hi') {
  const r = await api<{ text: string }>('/admin/translate', { method: 'POST', body: JSON.stringify({ text, to }) }, opts);
  return r.text;
}
