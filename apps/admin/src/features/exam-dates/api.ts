import { api } from '@/lib/api';

export type Notice = {
  id: string;
  examId: string | null;
  kind: 'APPLY_LAST' | 'EXAM' | 'RESULT' | 'SCHOLARSHIP' | 'FEE_LAST';
  title: { en?: string; ml?: string };
  date: string;
  sourceUrl: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  exam: { id: string; name: { en?: string; ml?: string } } | null;
};
export type NoticeInput = Pick<Notice, 'examId' | 'kind' | 'date' | 'sourceUrl'> & {
  title: { en: string; ml: string };
  published: boolean;
};

// Platform-wide content, so no organisation header is sent.
const opts = { skipOrgHeader: true } as const;

export const listNotices = () => api<Notice[]>('/admin/exam-notices', {}, opts);

export function saveNotice(id: string | null, input: NoticeInput) {
  const ml = input.title.ml.trim();
  const body = { ...input, title: { en: input.title.en.trim(), ...(ml ? { ml } : {}) } };
  return api<Notice>(id ? `/admin/exam-notices/${id}` : '/admin/exam-notices', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }, opts);
}

export const deleteNotice = (id: string) => api(`/admin/exam-notices/${id}`, { method: 'DELETE' }, opts);
