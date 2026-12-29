import type { ContentStatus, Prisma } from '@prisma/client';

/** The content types the admin console manages through one workflow. */
export const CONTENT_KINDS = [
  'materials',
  'blogs',
  'feed',
  'quizzes',
  'mocks',
  'courses',
] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

type Def = {
  table: string;
  entityType: string;
  auditPrefix: string;
  /** Platform permissions for reading, editing and publishing this type. */
  perms: { read: string; update: string; publish: string };
  /** Column the list's `type` filter matches, if any. */
  typeField?: 'kind' | 'quizType';
  hasLocale: boolean;
  hasExam: boolean;
  hasSlug: boolean;
  /** Always-on filter (e.g. platform quizzes only, not institute ones). */
  baseWhere?: Record<string, unknown>;
  /** Fields a version restore copies back from an audit snapshot. */
  restorable: string[];
  sortable: readonly string[];
};

export const CONTENT: Record<ContentKind, Def> = {
  materials: {
    table: 'study_materials',
    entityType: 'StudyMaterial',
    auditPrefix: 'STUDY_MATERIAL',
    perms: {
      read: 'content.read',
      update: 'content.update',
      publish: 'content.publish',
    },
    typeField: 'kind',
    hasLocale: true,
    hasExam: true,
    hasSlug: true,
    restorable: [
      'title',
      'description',
      'slug',
      'isPremium',
      'difficulty',
      'locale',
      'examId',
      'subjectId',
      'topicId',
      'paperType',
      'paperYear',
      'durationSec',
      'interactiveUrl',
      'conceptMap',
    ],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
  },
  blogs: {
    table: 'blogs',
    entityType: 'Blog',
    auditPrefix: 'BLOG',
    perms: {
      read: 'content.read',
      update: 'content.update',
      publish: 'content.publish',
    },
    hasLocale: true,
    hasExam: true,
    hasSlug: true,
    restorable: [
      'title',
      'excerpt',
      'body',
      'slug',
      'featuredImage',
      'seoTitle',
      'seoDescription',
      'canonicalUrl',
      'locale',
      'examId',
      'categoryId',
    ],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
  },
  feed: {
    table: 'feed_items',
    entityType: 'FeedItem',
    auditPrefix: 'FEED_ITEM',
    perms: {
      read: 'content.read',
      update: 'content.update',
      publish: 'content.publish',
    },
    typeField: 'kind',
    hasLocale: false,
    hasExam: false,
    hasSlug: false,
    restorable: [
      'title',
      'summary',
      'category',
      'sourceName',
      'sourceUrl',
      'isHighlight',
    ],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt'],
  },
  quizzes: {
    table: 'quizzes',
    entityType: 'Quiz',
    auditPrefix: 'QUIZ',
    perms: {
      read: 'question.read',
      update: 'quiz.create',
      publish: 'quiz.publish',
    },
    typeField: 'quizType',
    hasLocale: false,
    hasExam: true,
    hasSlug: true,
    baseWhere: { organizationId: null },
    restorable: [
      'title',
      'description',
      'slug',
      'examId',
      'subjectId',
      'topicId',
      'quizType',
      'isDaily',
      'dailyDate',
      'isPremium',
      'durationSec',
      'negativeMark',
      'maxAttempts',
      'opensAt',
      'closesAt',
    ],
    sortable: [
      'sortOrder',
      'updatedAt',
      'createdAt',
      'publishedAt',
      'scheduledAt',
      'slug',
    ],
  },
  mocks: {
    table: 'mock_tests',
    entityType: 'MockTest',
    auditPrefix: 'MOCK_TEST',
    perms: {
      read: 'question.read',
      update: 'quiz.create',
      publish: 'quiz.publish',
    },
    hasLocale: false,
    hasExam: true,
    hasSlug: true,
    restorable: [
      'title',
      'description',
      'slug',
      'examId',
      'isPremium',
      'durationSec',
      'negativeMark',
      'maxAttempts',
      'opensAt',
      'closesAt',
    ],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
  },
  courses: {
    table: 'catalog_courses',
    entityType: 'CatalogCourse',
    auditPrefix: 'CATALOG_COURSE',
    perms: {
      read: 'content.read',
      update: 'catalogCourse.manage',
      publish: 'catalogCourse.manage',
    },
    hasLocale: false,
    hasExam: true,
    hasSlug: true,
    restorable: [
      'title',
      'description',
      'slug',
      'examId',
      'level',
      'coverUrl',
      'priceInPaise',
      'includedInPlanIds',
    ],
    sortable: ['updatedAt', 'createdAt', 'publishedAt', 'scheduledAt', 'slug'],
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
  findFirst(args: {
    where: Record<string, unknown>;
    select?: Record<string, unknown>;
  }): Promise<ContentRow | null>;
  findMany(args: Record<string, unknown>): Promise<ContentRow[]>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  updateMany(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<Prisma.BatchPayload>;
  update(args: {
    where: { id: string };
    data: Record<string, unknown>;
  }): Promise<ContentRow>;
};
