import { Prisma, QuestionType } from '@prisma/client';
import { CONTENT_LOCALES } from '../../common/localized';

/**
 * Written questions (FR-ASM-06): the learner writes an answer, then compares
 * it with a model answer and ticks the marking points they covered. The key
 * lives in `Question.answerSpec` and is shown only after the learner has
 * written something.
 */
export type Localized = Partial<
  Record<(typeof CONTENT_LOCALES)[number], string>
> & {
  en: string;
};

export type WrittenSpec = {
  kind: 'written';
  model: Localized;
  points: Localized[];
};

export const WRITTEN_TYPES: readonly QuestionType[] = [
  QuestionType.SHORT_ANSWER,
  QuestionType.LONG_ANSWER,
];

/** Prisma filter for questions that can go into a quiz or test. */
export const QUIZZABLE: Prisma.QuestionWhereInput = {
  type: { notIn: [QuestionType.SHORT_ANSWER, QuestionType.LONG_ANSWER] },
};

export const MAX_POINTS = 10;
export const MAX_MODEL_LENGTH = 5000;
export const MAX_POINT_LENGTH = 300;

/** Longest answer a learner may write, by type. */
export function maxAnswerLength(type: QuestionType | string): number {
  return type === QuestionType.SHORT_ANSWER ? 1000 : 5000;
}

export function isWrittenType(type: QuestionType | string): boolean {
  return (WRITTEN_TYPES as readonly string[]).includes(type);
}

function localized(raw: unknown, max: number): Localized | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(CONTENT_LOCALES as readonly string[]).includes(k)) return null;
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (t.length > max) return null;
    if (t) out[k] = t;
  }
  return out.en ? (out as Localized) : null;
}

/** Reads a stored or submitted spec; null when it isn't usable. */
export function parseWrittenSpec(raw: unknown): WrittenSpec | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const model = localized(r.model, MAX_MODEL_LENGTH);
  if (!model || !Array.isArray(r.points)) return null;
  if (!r.points.length || r.points.length > MAX_POINTS) return null;
  const points = r.points.map((p) => localized(p, MAX_POINT_LENGTH));
  if (points.some((p) => !p)) return null;
  return { kind: 'written', model, points: points as Localized[] };
}

export function writtenSpecErrors(raw: unknown): string[] {
  return parseWrittenSpec(raw)
    ? []
    : [
        `Written questions need answerSpec { model: { en }, points: [1 to ${MAX_POINTS} marking points, each { en } up to ${MAX_POINT_LENGTH} characters] }; the model answer is up to ${MAX_MODEL_LENGTH} characters`,
      ];
}

/** Ticked point indexes, deduplicated, sorted and in range; null if any is out of range. */
export function cleanPointsHit(hit: number[], total: number): number[] | null {
  const unique = [...new Set(hit)].sort((a, b) => a - b);
  return unique.every((i) => Number.isInteger(i) && i >= 0 && i < total)
    ? unique
    : null;
}
