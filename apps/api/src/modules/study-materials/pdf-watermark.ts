import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

/** Premium PDFs larger than this are not stamped in memory; the request fails. */
export const MAX_WATERMARK_BYTES = 40 * 1024 * 1024;

/**
 * Text stamped on a premium PDF (FR-CNT-02): a short form of the learner's id
 * and the date, so a leaked copy can be traced. Never a name, email or phone:
 * many learners are children.
 */
export function watermarkLabel(userId: string, now: Date = new Date()): string {
  const shortId = userId.replace(/-/g, '').slice(0, 8).toUpperCase();
  return `Sargow · ${shortId} · ${now.toISOString().slice(0, 10)}`;
}

/** Draws [label] faintly across the middle and small along the foot of every page. */
export async function watermarkPdf(
  bytes: Uint8Array,
  label: string,
): Promise<Uint8Array> {
  // Encrypted files throw here; the caller refuses to serve them unstamped.
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // Helvetica (WinAnsi) has no middle dot in every viewer; use a plain separator.
  const text = label.replace(/·/g, '-');
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(14, Math.min(width, height) / 18);
    const textWidth = font.widthOfTextAtSize(text, size);
    // Centre the diagonal: rotate 45° about the text's start point.
    const offset = textWidth / (2 * Math.SQRT2);
    page.drawText(text, {
      x: width / 2 - offset,
      y: height / 2 - offset,
      size,
      font,
      color: rgb(0.5, 0.5, 0.5),
      opacity: 0.15,
      rotate: degrees(45),
    });
    page.drawText(text, {
      x: 24,
      y: 12,
      size: 7,
      font,
      color: rgb(0.4, 0.4, 0.4),
      opacity: 0.7,
    });
  }
  return doc.save();
}
