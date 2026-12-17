export type Kind = 'exams' | 'subjects' | 'topics';

export type Node = {
  id: string;
  name: unknown;
  status: string;
  level?: string | null;
  _count?: { questions?: number; subjects?: number; topics?: number; studyMaterials?: number };
};

export const WHAT: Record<Kind, { one: string }> = {
  exams: { one: 'class or exam' },
  subjects: { one: 'subject' },
  topics: { one: 'chapter' },
};
