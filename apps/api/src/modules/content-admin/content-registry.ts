import type { ContentStatus, Prisma } from '@prisma/client';

/** The content types the admin console manages through one workflow. */
export const CONTENT_KINDS = ['materials', 'blogs', 'feed'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

type Def = {
  table: 'study_materials' | 'blogs' | 'feed_items';
  entityType: 'StudyMaterial' | 'Blog' | 'FeedItem';
  auditPrefix: 'STUDY_MATERIAL' | 'BLOG' | 'FEED_ITEM';
  /** Fields a version restore copies back from an audit snapshot. */
  restorable: string[];
  sortable: readonly string[];
};

export const CONTENT: Record<ContentKind, Def> = {
  materials: {
    table: 'study_materials',
    entityType: 'StudyMaterial',
    auditPrefix: 'STUDY_MATERIAL',
    restorable: ['title', 'description', 'slug', 'isPremium', 'difficulty', 'locale', 'examId', 'subjectId', 'topicId', 'durationSec', 'interactiveUrl', 'conceptMap'],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
  },
  blogs: {
    table: 'blogs',
    entityType: 'Blog',
    auditPrefix: 'BLOG',
    restorable: ['title', 'excerpt', 'body', 'slug', 'featuredImage', 'seoTitle', 'seoDescription', 'canonicalUrl', 'locale', 'examId', 'categoryId'],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
  },
  feed: {
    table: 'feed_items',
    entityType: 'FeedItem',
    auditPrefix: 'FEED_ITEM',
    restorable: ['title', 'summary', 'category', 'sourceName', 'sourceUrl', 'isHighlight'],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt'],
  },
};

/** The minimal shape every managed content row shares. */
export type ContentRow = {
  id: string;
  status: ContentStatus;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  [k: string]: unknown;
};

/** Narrow Prisma delegate surface used generically across the three models. */
export type ContentDelegate = {
  findFirst(args: { where: Record<string, unknown>; select?: Record<string, unknown> }): Promise<ContentRow | null>;
  findMany(args: Record<string, unknown>): Promise<ContentRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<Prisma.BatchPayload>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<ContentRow>;
};
