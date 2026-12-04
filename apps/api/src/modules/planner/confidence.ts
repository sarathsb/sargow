export const MIN_ATTEMPTS_FOR_SUGGESTION = 15;

export type ConfidenceSuggestion = {
  subjectId: string;
  current: number;
  suggested: number;
  /** Percent correct over the learner's attempts in this subject. */
  accuracy: number;
  attempted: number;
};

/** 1 to 5 from percent correct: under 20 is 1, 20 to 39 is 2, ... 80 and over is 5. */
export function confidenceFromAccuracy(
  correct: number,
  attempted: number,
): number {
  if (attempted <= 0) return 3;
  return Math.min(5, 1 + Math.floor((correct / attempted) * 5));
}

/**
 * Where quiz results disagree with the learner's own rating. A suggestion only: the learner decides.
 * Needs enough attempts to mean something.
 */
export function suggestConfidence(
  subjects: { subjectId: string; confidence: number }[],
  results: Map<string, { attempted: number; correct: number }>,
): ConfidenceSuggestion[] {
  const out: ConfidenceSuggestion[] = [];
  for (const s of subjects) {
    const r = results.get(s.subjectId);
    if (!r || r.attempted < MIN_ATTEMPTS_FOR_SUGGESTION) continue;
    const suggested = confidenceFromAccuracy(r.correct, r.attempted);
    if (suggested === s.confidence) continue;
    out.push({
      subjectId: s.subjectId,
      current: s.confidence,
      suggested,
      accuracy: Math.round((r.correct / r.attempted) * 100),
      attempted: r.attempted,
    });
  }
  return out;
}
