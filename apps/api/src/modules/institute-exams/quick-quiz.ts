export const QUICK_QUIZ_MIN_QUESTIONS = 5;
export const QUICK_QUIZ_DEFAULT_QUESTIONS = 10;
export const QUICK_QUIZ_RECENT_DAYS = 7;
export const QUICK_QUIZ_MAX_DUE_DAYS = 14;

function shuffle(items: string[], rng: () => number): string[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Picks n question ids, preferring ones the batch has not seen recently. */
export function pickQuestions(
  candidates: string[],
  recentlySeen: Set<string>,
  n: number,
  rng: () => number = Math.random,
): string[] {
  const unseen = shuffle(
    candidates.filter((id) => !recentlySeen.has(id)),
    rng,
  );
  if (unseen.length >= n) return unseen.slice(0, n);
  const seen = shuffle(
    candidates.filter((id) => recentlySeen.has(id)),
    rng,
  );
  return [...unseen, ...seen].slice(0, n);
}
