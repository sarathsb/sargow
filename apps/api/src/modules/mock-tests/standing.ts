/**
 * Where a score stands among learners' best scores for the same paper.
 * Percentile is the share of the others who scored lower.
 */
export function standingOf(score: number, bests: number[]) {
  if (bests.length < 2) return null;
  const higher = bests.filter((b) => b > score).length;
  const lower = bests.filter((b) => b < score).length;
  return {
    rank: higher + 1,
    total: bests.length,
    percentile: Math.round((lower / (bests.length - 1)) * 1000) / 10,
  };
}
