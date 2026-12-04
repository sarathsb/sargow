/** iCalendar (RFC 5545) for a study plan. Pure: no I/O, no clock. */

export type CalendarItem = {
  id: string;
  title: string;
  start: Date;
  durationMin: number;
};

export type CalendarExam = {
  /** `YYYY-MM-DD` */
  date: string;
  title: string;
};

const CRLF = '\r\n';

const stamp = (d: Date): string =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

const dateOnly = (d: string): string => d.replace(/-/g, '');

const nextDay = (d: string): string =>
  new Date(Date.parse(`${d}T00:00:00.000Z`) + 86_400_000)
    .toISOString()
    .slice(0, 10);

export const escapeText = (s: string): string =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** Lines are at most 75 octets; a longer one continues on the next line after a space. */
export function fold(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    // Never cut inside a multi-byte character.
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    parts.push(bytes.subarray(start, end).toString('utf8'));
    start = end;
    limit = 74; // the leading space counts
  }
  return parts.join(CRLF + ' ');
}

export function buildPlanCalendar(
  items: CalendarItem[],
  exams: CalendarExam[],
  now: Date,
): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sargow//Study plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Sargow study plan',
  ];
  const dtstamp = stamp(now);
  for (const it of items) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${it.id}@sargow.in`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(it.start)}`,
      `DTEND:${stamp(new Date(it.start.getTime() + it.durationMin * 60_000))}`,
      `SUMMARY:${escapeText(it.title)}`,
      'END:VEVENT',
    );
  }
  exams.forEach((e, i) => {
    lines.push(
      'BEGIN:VEVENT',
      `UID:exam-${dateOnly(e.date)}-${i}@sargow.in`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${dateOnly(e.date)}`,
      `DTEND;VALUE=DATE:${dateOnly(nextDay(e.date))}`,
      `SUMMARY:${escapeText(e.title)}`,
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');
  return lines.map(fold).join(CRLF) + CRLF;
}
