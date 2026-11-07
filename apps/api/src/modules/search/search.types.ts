export const SEARCH_CONTENT_TYPES = [
  'quiz',
  'mock',
  'material',
  'blog',
  'exam',
] as const;

export type SearchContentType = (typeof SEARCH_CONTENT_TYPES)[number];

export type SearchResultItem = {
  id: string;
  title: string;
  type: SearchContentType;
  slug: string;
  href: string;
};
