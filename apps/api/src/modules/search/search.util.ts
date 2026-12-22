import { SEARCH_CONTENT_TYPES, SearchContentType } from './search.types';

export function parseSearchTypes(raw?: string): SearchContentType[] {
  if (!raw?.trim()) {
    return [...SEARCH_CONTENT_TYPES];
  }
  const allowed = new Set<string>(SEARCH_CONTENT_TYPES);
  const parsed = raw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter((t) => allowed.has(t)) as SearchContentType[];
  return parsed.length ? parsed : [...SEARCH_CONTENT_TYPES];
}

/** Case-insensitive match on slug and common localized JSON title/name keys. */
type SlugOrJsonOrClause = {
  slug?: { contains: string; mode: 'insensitive' };
  title?: { path: string[]; string_contains: string };
  name?: { path: string[]; string_contains: string };
};

export function slugOrLocalizedJsonFilter(
  jsonField: 'title' | 'name',
  q: string,
): SlugOrJsonOrClause[] {
  const slugFilter: SlugOrJsonOrClause = {
    slug: { contains: q, mode: 'insensitive' },
  };
  // Prisma's JSON string_contains is case-sensitive, so try the usual casings.
  const titleCase = q.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  const sentence = q.charAt(0).toUpperCase() + q.slice(1);
  const variants = [
    ...new Set([q, q.toLowerCase(), q.toUpperCase(), titleCase, sentence]),
  ];
  const jsonPaths = variants.flatMap((v) => [
    { path: ['en'], string_contains: v },
    { path: ['ml'], string_contains: v },
    { path: ['hi'], string_contains: v },
  ]);
  return [
    slugFilter,
    ...jsonPaths.map((stem) => ({
      [jsonField]: stem,
    })),
  ];
}

export function pickLocalizedLabel(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const map = value as Record<string, unknown>;
    for (const key of ['en', 'ml', 'hi']) {
      const v = map[key];
      if (typeof v === 'string' && v.trim()) return v;
    }
    for (const v of Object.values(map)) {
      if (typeof v === 'string' && v.trim()) return v;
    }
  }
  return fallback;
}

export function searchHref(
  type: SearchContentType,
  id: string,
  slug: string,
): string {
  switch (type) {
    case 'quiz':
      return `/quiz/${id}`;
    case 'mock':
      return `/mock-test/${id}`;
    case 'material':
      return `/materials/${id}`;
    case 'blog':
      return `/blogs/${slug}`;
    case 'exam':
      return `/study?exam=${slug}`;
    default:
      return '/';
  }
}
