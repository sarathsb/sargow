import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

export type Tab = 'CLASSES' | 'EXAMS';

export const GROUP_COLORS = ['blue', 'teal', 'orange', 'navy', 'purple'] as const;

export type Group = {
  code: string;
  name: { en: string; ml?: string };
  caption: string;
  color: (typeof GROUP_COLORS)[number];
  tab: Tab;
  sortOrder: number;
  isActive: boolean;
  isSystem: boolean;
};

export const GROUPS_KEY = ['admin', 'taxonomy', 'groups'];

export const useGroups = () =>
  useQuery({ queryKey: GROUPS_KEY, queryFn: () => api<Group[]>('/admin/taxonomy/groups') });

/** The classes or exams shown on one tab. One with no known group shows under Classes, so it can be fixed. */
export function examsForTab<T extends { level?: string | null }>(exams: T[], groups: Group[], tab: Tab): T[] {
  const tabs = new Map(groups.map((g) => [g.code, g.tab]));
  return exams.filter((e) => (tabs.get(e.level ?? '') ?? 'CLASSES') === tab);
}
