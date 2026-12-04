/**
 * Minimal one-page A4 PDF writer for payment receipts (no dependency).
 * Uses the built-in Helvetica fonts, so text is limited to Latin-1:
 * other characters are replaced, which is why callers pass English text.
 */
export type ReceiptLine = {
  text: string;
  size?: number;
  bold?: boolean;
  gap?: number;
  right?: string;
};

const latin1 = (s: string) =>
  s
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
const esc = (s: string) => latin1(s).replace(/([\\()])/g, '\\$1');
/** Rough Helvetica width (pt) used to right-align amounts. */
const width = (s: string, size: number, bold?: boolean) =>
  latin1(s).length * size * (bold ? 0.58 : 0.52);

export function receiptPdf(lines: ReceiptLine[]): Buffer {
  const pageW = 595;
  const left = 56;
  const right = pageW - 56;
  let y = 790;
  const ops: string[] = [];
  for (const l of lines) {
    const size = l.size ?? 11;
    y -= l.gap ?? size + 7;
    const font = l.bold ? 'F2' : 'F1';
    if (l.text)
      ops.push(`BT /${font} ${size} Tf ${left} ${y} Td (${esc(l.text)}) Tj ET`);
    if (l.right)
      ops.push(
        `BT /${font} ${size} Tf ${(right - width(l.right, size, l.bold)).toFixed(1)} ${y} Td (${esc(l.right)}) Tj ET`,
      );
    if (l.text === '' && !l.right)
      ops.push(
        `0.85 G ${left} ${y + size / 2} m ${right} ${y + size / 2} l S 0 G`,
      );
  }
  const content = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets
    .map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)
    .join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** SGW-RCPT-2026-000123 */
export function formatReceiptNumber(year: number, seq: number | bigint) {
  return `SGW-RCPT-${year}-${String(seq).padStart(6, '0')}`;
}
