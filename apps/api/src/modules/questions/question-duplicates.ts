import { createHash } from 'node:crypto';

const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** English stem as plain lowercase words (tags, punctuation and extra spaces removed). */
export function normalizeStem(stem: unknown): string {
  const en =
    typeof stem === 'string'
      ? stem
      : stem && typeof stem === 'object'
        ? text((stem as Record<string, unknown>).en)
        : '';
  return en
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Same hash ⇒ same question text, ignoring case, punctuation and markup. */
export function questionTextHash(stem: unknown): string | null {
  const n = normalizeStem(stem);
  return n ? createHash('sha256').update(n).digest('hex') : null;
}

/** Word-set overlap (0–1). Catches near-duplicates like reworded or re-punctuated stems. */
export function similarity(a: string, b: string): number {
  const A = new Set(a.split(' ').filter(Boolean));
  const B = new Set(b.split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter += 1;
  return inter / (A.size + B.size - inter);
}

export const NEAR_DUPLICATE_THRESHOLD = 0.8;
