import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type ChecklistText = { en: string; ml: string };
export type ChecklistSection = { title: ChecklistText; items: ChecklistText[] };
export type ExamChecklist = { sections: ChecklistSection[] | null; updatedAt: string | null };

// Platform-wide content, so no organisation header is sent.
const opts = { skipOrgHeader: true } as const;
const key = ['admin', 'exam-checklist'];

export function useExamChecklist() {
  return useQuery({ queryKey: key, queryFn: () => api<ExamChecklist>('/admin/exam-checklist', {}, opts) });
}

/** Saves the list; `null` goes back to the app's built-in one. */
export function useSaveExamChecklist() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (sections: ChecklistSection[] | null) =>
      api<ExamChecklist>(
        '/admin/exam-checklist',
        sections ? { method: 'PUT', body: JSON.stringify({ sections }) } : { method: 'DELETE' },
        opts,
      ),
    onSuccess: (data) => client.setQueryData(key, data),
  });
}
