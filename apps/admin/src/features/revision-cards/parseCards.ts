import type { NewCard } from './api';

/**
 * One card per line: `question | answer`, then optionally
 * `| Malayalam question | Malayalam answer`. With marks, a leading number: `3 | question | answer`.
 * Tabs work too, so rows paste straight from a spreadsheet.
 */
export function parseCards(text: string, withMarks: boolean): { cards: NewCard[]; badLines: number[] } {
  const cards: NewCard[] = [];
  const badLines: number[] = [];
  text.split('\n').forEach((line, index) => {
    if (!line.trim()) return;
    const parts = line.split(line.includes('\t') ? '\t' : '|').map((p) => p.trim());
    const marks = withMarks && /^\d+$/.test(parts[0] ?? '') ? Number(parts.shift()) : undefined;
    const [front, back, frontMl, backMl] = parts;
    if (!front || !back || (marks !== undefined && (marks < 1 || marks > 20))) {
      badLines.push(index + 1);
      return;
    }
    cards.push({
      front: { en: front, ...(frontMl ? { ml: frontMl } : {}) },
      back: { en: back, ...(backMl ? { ml: backMl } : {}) },
      ...(marks ? { marks } : {}),
    });
  });
  return { cards, badLines };
}
