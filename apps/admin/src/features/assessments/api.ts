import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, toQuery, type Paged } from '@/lib/api';
import type { ContentItem, Localized } from '../content-admin/api';

export type AssessmentKind = 'quizzes' | 'mocks';
export type PickQuestion = {
  id: string;
  stem: Localized;
  type: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  status: string;
  year: number | null;
  source: string | null;
  topic: { id: string; name: Localized } | null;
  subject: { id: string; name: Localized } | null;
};
export type Item = { marks: number; question: PickQuestion };
export type Section = { id?: string; title: Localized; durationSec: number | null; questions: Item[] };
export type Rule = { subjectId?: string; topicId?: string; difficulty?: 'EASY' | 'MEDIUM' | 'HARD'; paperCode?: string; count: number };

export type Assessment = ContentItem & {
  slug: string;
  description: Localized | null;
  examId: string | null;
  subjectId?: string | null;
  topicId?: string | null;
  quizType?: string;
  isDaily?: boolean;
  dailyDate?: string | null;
  isPremium: boolean;
  durationSec: number | null;
  totalMarks: number;
  negativeMark: string | number | null;
  maxAttempts: number | null;
  opensAt: string | null;
  closesAt: string | null;
  buildRules: Rule[] | null;
  paperType?: string | null;
  paperYear?: number | null;
  attempts: number;
  sections: Section[];
  unsectioned: Item[];
};

const opts = { skipOrgHeader: true } as const;
const json = (method: string, body?: unknown) => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const assessmentKey = (kind: AssessmentKind, id: string) => ['admin', 'assessments', kind, id] as const;

export function useAssessment(kind: AssessmentKind, id: string | undefined) {
  return useQuery({
    queryKey: assessmentKey(kind, id ?? 'new'),
    queryFn: () => api<Assessment>(`/admin/assessments/${kind}/${id}`, {}, opts),
    enabled: Boolean(id),
  });
}

export function useSaveAssessment(kind: AssessmentKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; body: Record<string, unknown> }) =>
      api<{ id: string }>(v.id ? `/admin/assessments/${kind}/${v.id}` : `/admin/assessments/${kind}`, json(v.id ? 'PATCH' : 'POST', v.body), opts),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'assessments', kind] });
      qc.invalidateQueries({ queryKey: ['admin', 'content', kind] });
    },
  });
}

export function useSaveItems(kind: AssessmentKind, id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sections: Section[]) =>
      api<Assessment>(
        `/admin/assessments/${kind}/${id}/items`,
        json('PUT', {
          sections: sections.map((s) => ({
            title: s.title,
            durationSec: s.durationSec,
            questions: s.questions.map((q) => ({ questionId: q.question.id, marks: q.marks })),
          })),
        }),
        opts,
      ),
    onSuccess: (data) => {
      qc.setQueryData(assessmentKey(kind, id), data);
      const n = data.sections.reduce((t, x) => t + x.questions.length, 0) + data.unsectioned.length;
      toast.success(`${n} question${n === 1 ? '' : 's'} saved to this ${kind === 'mocks' ? 'mock test' : 'quiz'}`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save questions'),
  });
}

export function usePicker(kind: AssessmentKind, id: string, q: Record<string, string | number | undefined>, enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'assessments', kind, id, 'picker', q],
    queryFn: () => api<Paged<PickQuestion>>(`/admin/assessments/${kind}/${id}/questions${toQuery(q)}`, {}, opts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function generate(kind: AssessmentKind, id: string, rules: Rule[], excludeIds: string[]) {
  return api<{ groups: Array<{ rule: number; requested: number; questions: PickQuestion[] }>; shortfall: number }>(
    `/admin/assessments/${kind}/${id}/generate`,
    json('POST', { rules, excludeIds }),
    opts,
  );
}

export function duplicateAssessment(kind: AssessmentKind, id: string) {
  return api<{ id: string }>(`/admin/assessments/${kind}/${id}/duplicate`, json('POST'), opts);
}

export type Results = {
  summary: { attempts: number; learners: number; inProgress: number; avgScore: number | null; avgAccuracy: number | null; avgDurationSec: number | null };
  distribution: Array<{ from: number; to: number; count: number }>;
  items: Array<{
    id: string;
    score: number | null;
    maxScore: number | null;
    accuracy: number | null;
    durationSec: number | null;
    submittedAt: string;
    status: string;
    user: { id: string; displayName: string | null; email: string | null };
  }>;
  meta: { total: number; page: number; limit: number; totalPages: number };
};

export function useResults(kind: AssessmentKind, id: string, page: number, enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'assessments', kind, id, 'results', page],
    queryFn: () => api<Results>(`/admin/assessments/${kind}/${id}/results?page=${page}&limit=20`, {}, opts),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export type Analytics = {
  attempts: number;
  questions: Array<{
    questionId: string;
    stem: Localized;
    answered: number;
    skipped: number;
    correctRate: number | null;
    avgTimeSec: number | null;
    discrimination: number | null;
    options: Array<{ key: string; isCorrect: boolean; picked: number }>;
  }>;
};

export function useAnalytics(kind: AssessmentKind, id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'assessments', kind, id, 'analytics'],
    queryFn: () => api<Analytics>(`/admin/assessments/${kind}/${id}/analytics`, {}, opts),
    enabled,
  });
}
