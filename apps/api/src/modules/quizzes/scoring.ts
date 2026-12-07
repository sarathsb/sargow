import { Prisma } from '@prisma/client';
import { checkTyped, typedAnswerOf, type AnswerSpec } from './typed-answers';

export type ScoredAnswerInput = {
  questionId: string;
  selectedKeys: string[];
  markedForReview?: boolean;
  marks: number;
  correctKeys: string[];
  validOptionKeys: string[];
  /**
   * Set for typed questions: `selectedKeys[0]` is the typed text, marked by
   * this spec. Null (a broken key) marks the answer wrong.
   */
  typed?: { spec: AnswerSpec | null };
};

export type ScoredAnswerRow = {
  questionId: string;
  selectedKeys: string[];
  isCorrect: boolean | null;
  marksAwarded: Prisma.Decimal;
  markedForReview: boolean;
  answeredAt: Date | null;
};

export type ScoreResult = {
  score: Prisma.Decimal;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  accuracy: Prisma.Decimal;
  rows: ScoredAnswerRow[];
};

/** Authoritative scoring (options and typed answers) used by quiz + mock engines. */
export function scoreAttemptAnswers(params: {
  answers: ScoredAnswerInput[];
  negativeMark: number | Prisma.Decimal | null | undefined;
}): ScoreResult {
  let score = new Prisma.Decimal(0);
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  const negative = new Prisma.Decimal(params.negativeMark ?? 0);
  const rows: ScoredAnswerRow[] = [];

  for (const a of params.answers) {
    const markedForReview = Boolean(a.markedForReview);
    let selectedKeys: string[];
    if (a.typed) {
      const text = typedAnswerOf(a.selectedKeys);
      selectedKeys = text ? [text] : [];
    } else {
      const valid = new Set(a.validOptionKeys);
      selectedKeys = [...new Set(a.selectedKeys.filter((k) => valid.has(k)))];
    }

    if (!selectedKeys.length) {
      skippedCount += 1;
      rows.push({
        questionId: a.questionId,
        selectedKeys: [],
        isCorrect: null,
        marksAwarded: new Prisma.Decimal(0),
        markedForReview,
        answeredAt: null,
      });
      continue;
    }

    const correctSorted = [...a.correctKeys].sort();
    const selectedSorted = [...selectedKeys].sort();
    const isCorrect = a.typed
      ? a.typed.spec != null && checkTyped(a.typed.spec, selectedKeys[0])
      : correctSorted.length === selectedSorted.length &&
        correctSorted.every((k, i) => k === selectedSorted[i]);

    let marksAwarded = new Prisma.Decimal(0);
    if (isCorrect) {
      correctCount += 1;
      marksAwarded = new Prisma.Decimal(a.marks);
      score = score.add(marksAwarded);
    } else {
      wrongCount += 1;
      if (negative.greaterThan(0)) {
        marksAwarded = negative.negated();
        score = score.sub(negative);
      }
    }

    rows.push({
      questionId: a.questionId,
      selectedKeys,
      isCorrect,
      marksAwarded,
      markedForReview,
      answeredAt: new Date(),
    });
  }

  if (score.lessThan(0)) score = new Prisma.Decimal(0);
  const attempted = correctCount + wrongCount;
  const accuracy =
    attempted === 0
      ? new Prisma.Decimal(0)
      : new Prisma.Decimal((correctCount / attempted) * 100).toDecimalPlaces(2);

  return { score, correctCount, wrongCount, skippedCount, accuracy, rows };
}

export function isAttemptExpired(startedAt: Date, durationSec?: number | null) {
  if (!durationSec || durationSec <= 0) return false;
  return Date.now() >= startedAt.getTime() + durationSec * 1000;
}

/**
 * The app submits when its countdown reaches zero, so that request lands just
 * after the deadline. Within this window the answers it carries still count.
 */
export const SUBMIT_GRACE_MS = 15_000;

export function isWithinSubmitGrace(
  startedAt: Date,
  durationSec?: number | null,
  now = Date.now(),
) {
  if (!durationSec || durationSec <= 0) return true;
  return now <= startedAt.getTime() + durationSec * 1000 + SUBMIT_GRACE_MS;
}

export function attemptEndsAt(
  startedAt: Date,
  durationSec?: number | null,
): string | null {
  if (!durationSec || durationSec <= 0) return null;
  return new Date(startedAt.getTime() + durationSec * 1000).toISOString();
}
