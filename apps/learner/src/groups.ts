import { useCopy, useResource } from './data';
import type { Localized } from './types';
import { titleCase } from './ui';

interface GroupRow {
  code?: string;
  level?: string;
  name?: Localized;
  caption?: string | null;
}

export interface EducationGroup {
  code: string;
  name: Localized;
  caption: string;
  hasContent: boolean;
}

/** Every active group in panel order. Without the full list, only groups with published content are known. */
export function mergeGroups(all: GroupRow[] | undefined, published: GroupRow[] | undefined): EducationGroup[] {
  const live = new Set(published?.map((row) => row.level ?? row.code));
  return (all?.length ? all : published ?? []).flatMap((row) => {
    const code = row.code ?? row.level;
    return code ? [{ code, name: row.name ?? titleCase(code), caption: row.caption ?? '', hasContent: !published || live.has(code) }] : [];
  });
}

/** Groups are managed in the admin panel, so nothing about them is listed in this app. */
export function useGroups() {
  const all = useResource<{ items: GroupRow[] }>('/exams/groups');
  const published = useResource<{ items: GroupRow[] }>('/exams/levels');
  const copy = useCopy();
  const groups = mergeGroups(all.data?.items, published.data?.items);
  return {
    groups,
    isPending: all.isPending || published.isPending,
    error: groups.length ? null : published.error ?? all.error,
    refetch: () => Promise.all([all.refetch(), published.refetch()]),
    label: (code?: string | null) => {
      const group = groups.find((row) => row.code === code);
      return group ? copy(group.name, titleCase(group.code)) : code ? titleCase(code) : '';
    },
  };
}
