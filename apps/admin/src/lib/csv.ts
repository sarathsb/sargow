/**
 * Small RFC 4180 CSV reader for the question import (no dependency).
 * Handles a UTF-8 BOM, \r\n / \n / \r line ends, quoted cells with commas,
 * doubled quotes ("") and line breaks.
 */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell);
      table.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    table.push(row);
  }
  return table;
}

/** First row is the header (trimmed, lower-cased). Fully empty lines are dropped. */
export function csvToRows(table: string[][]): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const [head = [], ...body] = table;
  const headers = head.map((h) => h.trim().toLowerCase());
  const rows = body
    .filter((cells) => cells.some((c) => c.trim() !== ''))
    .map((cells) =>
      Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()])),
    );
  return { headers, rows };
}
