/** Subject-wise result of a paper. Pure: no I/O. */
export type BreakdownRow = {
  subjectId: string | null;
  subjectName: unknown;
  selected: number;
  isCorrect: boolean | null;
  marksAwarded: unknown;
  marks: number;
};

export function subjectBreakdown(rows: BreakdownRow[]) {
  const out = new Map<
    string | null,
    {
      subjectId: string | null;
      name: unknown;
      correct: number;
      wrong: number;
      skipped: number;
      score: number;
      maxScore: number;
    }
  >();
  for (const r of rows) {
    const s = out.get(r.subjectId) ?? {
      subjectId: r.subjectId,
      name: r.subjectName,
      correct: 0,
      wrong: 0,
      skipped: 0,
      score: 0,
      maxScore: 0,
    };
    if (!r.selected) s.skipped += 1;
    else if (r.isCorrect) s.correct += 1;
    else s.wrong += 1;
    // Marks carry two decimals (negative marking), so keep sums at two.
    s.score = Math.round((s.score + Number(r.marksAwarded ?? 0)) * 100) / 100;
    s.maxScore += r.marks;
    out.set(r.subjectId, s);
  }
  return [...out.values()];
}
