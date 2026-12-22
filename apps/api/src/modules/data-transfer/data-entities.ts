import { PrismaService } from '../../prisma/prisma.module';

export type Cell = string | number | boolean | null | undefined;
export type CsvRow = Record<string, string>;

export type ImportContext = {
  prisma: PrismaService;
  actorId: string;
  create: {
    material: (dto: object, actorId: string) => Promise<unknown>;
    blog: (dto: object, actorId: string) => Promise<unknown>;
    feed: (dto: object, actorId: string) => Promise<unknown>;
    coupon: (dto: object, actorId: string) => Promise<unknown>;
  };
};

export type EntityDef = {
  key: string;
  label: string;
  help: string;
  /** Permission needed to export (and see the template). */
  readPermission: string;
  /** Present when rows can be imported. */
  importPermission?: string;
  /** Header cells. Export and template both use them, in this order. */
  columns: string[];
  /** One example row for the template. */
  sample: string[];
  /** All rows, in batches, as cells in `columns` order. */
  rows: (prisma: PrismaService) => AsyncGenerator<Cell[]>;
  /** Turns one CSV row into a record (throws an Error with a plain-language reason). */
  importRow?: (row: CsvRow, ctx: ImportContext) => Promise<void>;
};

const BATCH = 200;

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : '');
export const loc = (v: unknown, k: 'en' | 'ml' | 'hi') =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? String((v as Record<string, unknown>)[k] ?? '')
    : '';

/** Pages through a table by id so very large tables never load at once. */
export async function* paged<T extends { id: string }>(
  fetch: (cursor: string | undefined, take: number) => Promise<T[]>,
): AsyncGenerator<T> {
  let cursor: string | undefined;
  for (;;) {
    const batch = await fetch(cursor, BATCH);
    for (const row of batch) yield row;
    if (batch.length < BATCH) return;
    cursor = batch[batch.length - 1].id;
  }
}

/** Language cells of a row into a localized object, leaving out empty ones. */
export function localized(
  row: CsvRow,
  base: string,
): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const l of ['en', 'ml', 'hi']) {
    const v = row[`${base}_${l}`]?.trim();
    if (v) out[l] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

export const yes = (v: string | undefined) =>
  /^(1|true|yes|y)$/i.test((v ?? '').trim());

/** The ids behind exam, subject and chapter slugs; throws a readable error for an unknown one. */
export async function resolveTaxonomy(
  prisma: PrismaService,
  row: CsvRow,
): Promise<{ examId?: string; subjectId?: string; topicId?: string }> {
  const examSlug = row.exam_slug?.trim();
  const subjectSlug = row.subject_slug?.trim();
  const chapterSlug = row.chapter_slug?.trim();
  if (!examSlug) {
    if (subjectSlug || chapterSlug)
      throw new Error('exam_slug is needed with subject_slug or chapter_slug');
    return {};
  }
  const exam = await prisma.exam.findFirst({
    where: { slug: examSlug, deletedAt: null },
    select: { id: true },
  });
  if (!exam) throw new Error(`No class or exam with slug "${examSlug}"`);
  if (!subjectSlug) {
    if (chapterSlug) throw new Error('subject_slug is needed with chapter_slug');
    return { examId: exam.id };
  }
  const subject = await prisma.subject.findFirst({
    where: { examId: exam.id, slug: subjectSlug, deletedAt: null },
    select: { id: true },
  });
  if (!subject)
    throw new Error(`No subject "${subjectSlug}" in "${examSlug}"`);
  if (!chapterSlug) return { examId: exam.id, subjectId: subject.id };
  const topic = await prisma.topic.findFirst({
    where: { subjectId: subject.id, slug: chapterSlug, deletedAt: null },
    select: { id: true },
  });
  if (!topic)
    throw new Error(`No chapter "${chapterSlug}" in subject "${subjectSlug}"`);
  return { examId: exam.id, subjectId: subject.id, topicId: topic.id };
}
