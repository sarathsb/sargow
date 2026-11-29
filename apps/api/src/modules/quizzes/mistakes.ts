import { Prisma } from '@prisma/client';

/** Days until a card returns after its 1st, 2nd and 3rd right answer. */
export const REVIEW_DAYS = [1, 7, 30] as const;

export type CardState = { stage: number; dueOn: Date; resolved: boolean };

const addDays = (day: Date, n: number) =>
  new Date(day.getTime() + n * 24 * 60 * 60 * 1000);

export const sameKeys = (a: string[], b: string[]) =>
  a.length === b.length &&
  new Set(a).size === a.length &&
  a.every((key) => b.includes(key));

/**
 * Next state of a card. `today` is the IST study day. A right answer only
 * counts when the card is due, so tapping three times does not clear it.
 */
export function nextCardState(
  card: { stage: number; dueOn: Date },
  correct: boolean,
  today: Date,
): CardState {
  if (!correct) {
    return { stage: 0, dueOn: addDays(today, 1), resolved: false };
  }
  if (card.dueOn.getTime() > today.getTime()) {
    return { stage: card.stage, dueOn: card.dueOn, resolved: false };
  }
  if (card.stage >= REVIEW_DAYS.length) {
    return { stage: card.stage, dueOn: card.dueOn, resolved: true };
  }
  return {
    stage: card.stage + 1,
    dueOn: addDays(today, REVIEW_DAYS[card.stage]),
    resolved: false,
  };
}

/** Puts every wrongly answered question (back) in the book, due today. */
export async function recordMistakes(
  tx: Prisma.TransactionClient,
  userId: string,
  questionIds: string[],
  today: Date,
) {
  for (const questionId of questionIds) {
    await tx.mistakeCard.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId, dueOn: today },
      update: { stage: 0, dueOn: today, resolvedAt: null },
    });
  }
}
