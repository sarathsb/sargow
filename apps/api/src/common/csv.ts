/**
 * One RFC 4180 CSV line (with CRLF). Text cells that start with = + - @ get a
 * leading apostrophe so spreadsheets don't run them as formulas.
 */
export function toCsvLine(
  cells: Array<string | number | null | undefined>,
): string {
  return (
    cells
      .map((cell) => {
        let s = cell === null || cell === undefined ? '' : String(cell);
        if (typeof cell === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      })
      .join(',') + '\r\n'
  );
}
