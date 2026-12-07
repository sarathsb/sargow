export type LocalizedText = {
  en: string;
  ml?: string;
  hi?: string;
};

export type QuestionStatus =
  | 'DRAFT'
  | 'REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'RETIRED';

export type QuestionOption = {
  id?: string;
  key: string;
  text: LocalizedText;
  isCorrect: boolean;
  sortOrder?: number;
};

export type AnswerSpec =
  | { value: number; tolerance?: number; unit?: string }
  | { accepted: string[] }
  | { model: LocalizedText; points: LocalizedText[] };

export type Question = {
  id: string;
  /** List only. */
  openReportCount?: number;
  examId: string;
  subjectId?: string | null;
  topicId?: string | null;
  type: string;
  difficulty: string;
  status: QuestionStatus;
  locale: string;
  stem: LocalizedText;
  explanation?: LocalizedText | null;
  year?: number | null;
  source?: string | null;
  paperCode?: string | null;
  paperQuestionNo?: number | null;
  examDate?: string | null;
  keyStatus?: 'PROVISIONAL' | 'FINAL' | null;
  paperUrl?: string | null;
  keyUrl?: string | null;
  isPremium: boolean;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  options: QuestionOption[];
  /** Key for NUMERIC / FILL_BLANK questions (admin only; never sent to learners). */
  answerSpec?: AnswerSpec | null;
  tags?: Array<{ tag: { id: string; slug: string; name: LocalizedText } }>;
  exam?: { id: string; slug: string; code: string; name: LocalizedText };
  subject?: { id: string; slug: string; name: LocalizedText } | null;
  topic?: { id: string; slug: string; name: LocalizedText } | null;
  createdBy?: { id: string; displayName?: string | null; email?: string | null } | null;
  reviewedBy?: { id: string; displayName?: string | null; email?: string | null } | null;
};

export type PageMeta = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type TaxonomyItem = {
  id: string;
  slug: string;
  code?: string;
  name: LocalizedText;
  status?: string;
};

export function labelOf(value?: LocalizedText | null, fallback = '—') {
  if (!value) return fallback;
  return value.en || value.ml || fallback;
}
