import { buildPlanCalendar, escapeText, fold } from './plan-calendar';

const NOW = new Date('2027-01-05T05:00:00.000Z');

describe('plan calendar', () => {
  it('writes one event per item and an all-day event per exam, with CRLF endings', () => {
    const ics = buildPlanCalendar(
      [
        {
          id: 'abc',
          title: 'Study: Physics · Optics, part 1',
          start: new Date('2027-01-06T00:30:00.000Z'),
          durationMin: 90,
        },
      ],
      [{ date: '2027-03-09', title: 'Exam: Physics' }],
      NOW,
    );
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('UID:abc@sargow.in');
    expect(ics).toContain('DTSTART:20270106T003000Z');
    expect(ics).toContain('DTEND:20270106T020000Z');
    expect(ics).toContain('SUMMARY:Study: Physics · Optics\\, part 1');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270309');
    expect(ics).toContain('DTEND;VALUE=DATE:20270310');
    expect(ics.split('\r\n').every((l) => !l.includes('\n'))).toBe(true);
  });

  it('escapes text', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('folds long lines at 75 octets without splitting a character', () => {
    const long = 'SUMMARY:' + 'ഭ'.repeat(60);
    const folded = fold(long);
    const lines = folded.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(lines.slice(1).every((l) => l.startsWith(' '))).toBe(true);
    expect(lines.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(long);
  });
});
