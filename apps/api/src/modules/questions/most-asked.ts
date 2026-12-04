/** Chapters by how often past papers asked about them. Pure: no I/O. */
export type PastQuestion = {
  topicId: string;
  topicName: unknown;
  subjectName: unknown;
  year: number;
};

export function mostAsked(rows: PastQuestion[], limit = 30) {
  const byTopic = new Map<
    string,
    { first: PastQuestion; count: number; years: Set<number> }
  >();
  for (const r of rows) {
    const t = byTopic.get(r.topicId) ?? {
      first: r,
      count: 0,
      years: new Set<number>(),
    };
    t.count += 1;
    t.years.add(r.year);
    byTopic.set(r.topicId, t);
  }
  return [...byTopic.values()]
    .map((t) => ({
      topicId: t.first.topicId,
      name: t.first.topicName,
      subjectName: t.first.subjectName,
      count: t.count,
      years: [...t.years].sort((a, b) => b - a),
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.years.length - a.years.length ||
        a.topicId.localeCompare(b.topicId),
    )
    .slice(0, limit);
}
