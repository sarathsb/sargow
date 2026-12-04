const MAX_TERMS = 8;

/** English words that say nothing about the subject of a doubt. */
const FILLER = new Set(
  (
    'the and for are was were what why how when where which who whom is am be ' +
    'does did can could would should will shall this that these those there ' +
    'their them they its his her our your you with from into about between ' +
    'explain define describe tell give please help doubt question answer ' +
    'mean meaning called have has had not but any all some one two of it me my'
  ).split(' '),
);

/** The words of a typed doubt that are worth searching for. */
export function doubtTerms(q: string): string[] {
  // Marks are part of Malayalam words, so they stay with the letters.
  const words = q
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .split(/[^\p{L}\p{M}\p{N}‌‍]+/u);
  const kept = words.filter((w) => w.length >= 3 && !FILLER.has(w));
  return [...new Set(kept)].slice(0, MAX_TERMS);
}

/** `%term%` for ILIKE, with the learner's own wildcards escaped. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, '\\$&')}%`;
}
