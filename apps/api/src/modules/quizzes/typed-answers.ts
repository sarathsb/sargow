import { QuestionType } from '@prisma/client';

/**
 * Typed questions (FR-ASM-01): the learner types the answer instead of picking
 * an option. The key lives in `Question.answerSpec`, which is server-only.
 *
 * In every answer row and request, a typed answer travels in `selectedKeys` as
 * a single element holding the text the learner typed. That keeps the save,
 * lock and resume paths shared with option questions.
 */
export type NumericSpec = {
  kind: 'numeric';
  value: number;
  /** Allowed difference either way; 0 means exact. */
  tolerance: number;
  /** Shown with the answer in review, e.g. "cm". Not typed by the learner. */
  unit?: string;
};

export type TextSpec = {
  kind: 'text';
  /** Accepted answers in any language; matched after normalising. */
  accepted: string[];
};

export type AnswerSpec = NumericSpec | TextSpec;

export const TYPED_TYPES: readonly QuestionType[] = [
  QuestionType.NUMERIC,
  QuestionType.FILL_BLANK,
];

/** Longest typed answer kept; anything longer is cut. */
export const MAX_TYPED_LENGTH = 200;
const MAX_ACCEPTED = 10;

export function isTypedType(type: QuestionType | string): boolean {
  return (TYPED_TYPES as readonly string[]).includes(type);
}

/** Lower-case, NFC, single spaces, no surrounding punctuation. */
export function normalizeTyped(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[\s"'“”‘’.,;:!?()]+|[\s"'“”‘’.,;:!?()]+$/g, '');
}

/** Accepts "12", "-3.5", "1,250", ".5"; anything else is not a number. */
export function parseTypedNumber(text: string): number | null {
  const cleaned = text.trim().replace(/,/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** The learner's typed answer from `selectedKeys`, trimmed and capped. */
export function typedAnswerOf(selectedKeys: string[] | undefined): string {
  return (selectedKeys?.[0] ?? '').trim().slice(0, MAX_TYPED_LENGTH);
}

export function checkTyped(spec: AnswerSpec, input: string): boolean {
  if (spec.kind === 'numeric') {
    const n = parseTypedNumber(input);
    if (n == null) return false;
    // Small epsilon so 0.1 + 0.2 style float noise never fails a right answer.
    return Math.abs(n - spec.value) <= spec.tolerance + 1e-9;
  }
  const typed = normalizeTyped(input);
  return typed.length > 0 && spec.accepted.some((a) => normalizeTyped(a) === typed);
}

/** What review shows as the right answer. */
export function displayAnswer(spec: AnswerSpec): string {
  if (spec.kind === 'numeric') {
    const base = `${spec.value}${spec.unit ? ` ${spec.unit}` : ''}`;
    return spec.tolerance > 0 ? `${base} (± ${spec.tolerance})` : base;
  }
  return spec.accepted[0] ?? '';
}

/**
 * Reads a stored or submitted spec. Returns null when it doesn't fit the type,
 * so a broken key marks nothing correct rather than everything.
 */
export function parseAnswerSpec(
  type: QuestionType | string,
  raw: unknown,
): AnswerSpec | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (type === QuestionType.NUMERIC) {
    const value = Number(r.value);
    const tolerance = r.tolerance == null ? 0 : Number(r.tolerance);
    if (!Number.isFinite(value) || !Number.isFinite(tolerance) || tolerance < 0)
      return null;
    const unit =
      typeof r.unit === 'string' && r.unit.trim() ? r.unit.trim() : undefined;
    return { kind: 'numeric', value, tolerance, ...(unit ? { unit } : {}) };
  }
  if (type === QuestionType.FILL_BLANK) {
    if (!Array.isArray(r.accepted)) return null;
    const accepted = r.accepted
      .filter((a): a is string => typeof a === 'string')
      .map((a) => a.trim())
      .filter((a) => normalizeTyped(a).length > 0);
    return accepted.length ? { kind: 'text', accepted } : null;
  }
  return null;
}

/** Problems with an admin-entered spec, empty when it is usable. */
export function answerSpecErrors(
  type: QuestionType | string,
  raw: unknown,
): string[] {
  if (!isTypedType(type)) return [];
  const spec = parseAnswerSpec(type, raw);
  if (!spec) {
    return [
      type === QuestionType.NUMERIC
        ? 'Numeric questions need answerSpec { value, tolerance (0 or more), unit? }'
        : 'Fill-in-the-blank questions need answerSpec { accepted: [at least one answer] }',
    ];
  }
  if (spec.kind === 'text' && spec.accepted.length > MAX_ACCEPTED)
    return [`At most ${MAX_ACCEPTED} accepted answers`];
  if (spec.kind === 'text' && spec.accepted.some((a) => a.length > MAX_TYPED_LENGTH))
    return [`Accepted answers are at most ${MAX_TYPED_LENGTH} characters`];
  return [];
}

/** The scoring input's `typed` field for a question, or undefined for option questions. */
export function typedOf(question: {
  type: QuestionType | string;
  answerSpec?: unknown;
}): { spec: AnswerSpec | null } | undefined {
  if (!isTypedType(question.type)) return undefined;
  return { spec: parseAnswerSpec(question.type, question.answerSpec) };
}

/** `{ correctAnswer }` for a typed question's review, `{}` for option questions. */
export function correctAnswerOf(question: {
  type: QuestionType | string;
  answerSpec?: unknown;
}): { correctAnswer?: string } {
  const spec = typedOf(question)?.spec;
  return spec ? { correctAnswer: displayAnswer(spec) } : {};
}
