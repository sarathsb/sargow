import { api } from '../../lib/api';
import type {
  AnswerSpec,
  PageMeta,
  Question,
  TaxonomyItem,
} from './types';

export type QuestionListParams = {
  page?: number;
  limit?: number;
  search?: string;
  examId?: string;
  subjectId?: string;
  topicId?: string;
  difficulty?: string;
  status?: string;
  sort?: string;
  reported?: string;
  reportReason?: string;
};

export type QuestionPayload = {
  examId: string;
  subjectId?: string;
  topicId?: string;
  type?: string;
  difficulty?: string;
  locale?: string;
  stem: { en: string; ml?: string; hi?: string };
  explanation?: { en: string; ml?: string; hi?: string };
  year?: number;
  source?: string;
  /** Past-paper details; null clears a saved value. */
  paperCode?: string | null;
  paperQuestionNo?: number | null;
  examDate?: string | null;
  keyStatus?: string | null;
  paperUrl?: string | null;
  keyUrl?: string | null;
  isPremium?: boolean;
  options: Array<{
    key: string;
    text: { en: string; ml?: string; hi?: string };
    isCorrect: boolean;
    sortOrder?: number;
  }>;
  /** NUMERIC / FILL_BLANK only; options must then be empty. */
  answerSpec?: AnswerSpec;
  tags?: string[];
};

export function listQuestions(params: QuestionListParams) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  });
  const suffix = qs.toString() ? `?${qs}` : '';
  return api<{ items: Question[]; meta: PageMeta }>(`/admin/questions${suffix}`);
}

export function getQuestion(id: string) {
  return api<Question>(`/admin/questions/${id}`);
}

export function createQuestion(payload: QuestionPayload) {
  return api<Question>('/admin/questions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateQuestion(id: string, payload: Partial<QuestionPayload>) {
  return api<Question>(`/admin/questions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteQuestion(id: string) {
  return api<{ deleted: boolean; id: string }>(`/admin/questions/${id}`, {
    method: 'DELETE',
  });
}

export function transitionQuestion(
  id: string,
  action:
    | 'submit-for-review'
    | 'approve'
    | 'publish'
    | 'unpublish'
    | 'archive',
) {
  return api<Question>(`/admin/questions/${id}/${action}`, { method: 'POST' });
}

export type BulkPublishResult = {
  published: number;
  failed: Array<{ id: string; message: string }>;
};

export function bulkPublishQuestions(ids: string[]) {
  return api<BulkPublishResult>('/admin/questions/bulk-publish', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export type QuestionReport = {
  id: string;
  reason: string;
  details: string | null;
  createdAt: string;
};

export function listQuestionReports(id: string) {
  return api<QuestionReport[]>(`/admin/questions/${id}/reports`);
}

export function closeQuestionReports(id: string, status: 'RESOLVED' | 'REJECTED') {
  return api<{ closed: number }>(`/admin/questions/${id}/reports/close`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export function listExams() {
  return api<TaxonomyItem[]>('/admin/taxonomy/exams');
}

export function listSubjects(examId: string) {
  return api<TaxonomyItem[]>(`/admin/taxonomy/subjects?examId=${examId}`);
}

export function listTopics(subjectId: string) {
  return api<TaxonomyItem[]>(`/admin/taxonomy/topics?subjectId=${subjectId}`);
}

export type ImportReport = {
  total: number;
  valid: number;
  created: number;
  /** Rows not saved because they exactly match a bank question. */
  skipped?: number;
  errors: Array<{ row: number; errors: string[] }>;
  duplicates?: Array<{ row: number; kind: 'exact' | 'near' | 'in-file'; questionId?: string; similarity: number }>;
};

export type Duplicate = { id: string; status: string; stem: { en?: string }; kind: 'exact' | 'near'; similarity: number };

export function questionDuplicates(id: string) {
  return api<Duplicate[]>(`/admin/questions/${id}/duplicates`);
}

/** CSV rows (header -> cell). dryRun true checks only; false saves all rows as drafts or none. */
export function importQuestions(payload: {
  examId: string;
  dryRun: boolean;
  rows: Record<string, string>[];
}) {
  return api<ImportReport>('/admin/questions/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
