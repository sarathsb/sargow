/** Days until a card returns after the 1st, 2nd, 3rd and later "got it". */
export const CARD_DAYS = [1, 3, 7, 30] as const;

const addDays = (day: Date, n: number) =>
  new Date(day.getTime() + n * 86_400_000);

/**
 * `today` is the IST study day. "Got it" only moves a card on when it is new or
 * due, so going through a pile twice in a day does not push it away.
 */
export function nextReview(
  current: { stage: number; dueOn: Date } | null,
  known: boolean,
  today: Date,
) {
  if (!known) return { stage: 0, dueOn: addDays(today, 1) };
  if (current && current.dueOn.getTime() > today.getTime()) {
    return { stage: current.stage, dueOn: current.dueOn };
  }
  const stage = current?.stage ?? 0;
  return {
    stage: Math.min(stage + 1, CARD_DAYS.length),
    dueOn: addDays(today, CARD_DAYS[Math.min(stage, CARD_DAYS.length - 1)]),
  };
}
