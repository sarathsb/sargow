import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export type SortState = { field: string; dir: 'asc' | 'desc' } | null;

export type ListParams = {
  page: number;
  limit: number;
  sort: SortState;
  search: string;
  filters: Record<string, string>;
};

const RESERVED = new Set(['page', 'limit', 'sort', 'search']);
export const PAGE_SIZES = [10, 25, 50, 100] as const;

/**
 * Table state (page, size, sort, search, named filters) lives in the URL, so a
 * filtered view can be shared as a link and survives reloads.
 */
export function useListParams(defaults: { limit?: number; sort?: SortState } = {}) {
  const [sp, setSp] = useSearchParams();

  const params: ListParams = useMemo(() => {
    const rawSort = sp.get('sort');
    const [field, dir] = rawSort?.split(':') ?? [];
    const filters: Record<string, string> = {};
    sp.forEach((v, k) => {
      if (!RESERVED.has(k) && v) filters[k] = v;
    });
    const limit = Number(sp.get('limit'));
    return {
      page: Math.max(1, Number(sp.get('page')) || 1),
      limit: (PAGE_SIZES as readonly number[]).includes(limit) ? limit : (defaults.limit ?? 25),
      sort: field ? { field, dir: dir === 'asc' ? 'asc' : 'desc' } : (defaults.sort ?? null),
      search: sp.get('search') ?? '',
      filters,
    };
  }, [sp, defaults.limit, defaults.sort]);

  const update = useCallback(
    (patch: Record<string, string | number | null | undefined>, resetPage = true) => {
      setSp(
        () => {
          // Read the live URL: the router's 'prev' can be stale between quick updates.
          const next = new URLSearchParams(window.location.search);
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined || v === '') next.delete(k);
            else next.set(k, String(v));
          }
          if (resetPage && !('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  return {
    params,
    setPage: (page: number) => update({ page: page > 1 ? page : null }, false),
    setLimit: (limit: number) => update({ limit }),
    setSort: (sort: SortState) => update({ sort: sort ? `${sort.field}:${sort.dir}` : null }),
    setSearch: (search: string) => update({ search }),
    setFilter: (key: string, value: string | null) => update({ [key]: value }),
    clearFilters: () =>
      setSp(
        () => {
          const next = new URLSearchParams();
          const limit = new URLSearchParams(window.location.search).get('limit');
          if (limit) next.set('limit', limit);
          return next;
        },
        { replace: true },
      ),
  };
}

/** Converts list params to the API's query (docs/admin-redesign-plan.md §3.4). */
export function toApiQuery(p: ListParams): Record<string, string | number | undefined> {
  return {
    page: p.page,
    limit: p.limit,
    sort: p.sort ? `${p.sort.field}:${p.sort.dir}` : undefined,
    search: p.search || undefined,
    ...p.filters,
  };
}
