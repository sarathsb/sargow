import { validateImportRows } from './questions.import';

const row = (extra: Record<string, string>) => ({
  stem_en: 'Q?',
  option_a_en: 'a',
  option_b_en: 'b',
  option_c_en: 'c',
  option_d_en: 'd',
  correct: 'A',
  ...extra,
});
const run = (extra: Record<string, string>) =>
  validateImportRows(
    [row(extra)],
    { subjects: new Map() },
    new Date('2026-12-04'),
  )[0];

describe('past paper provenance on import', () => {
  it('keeps paper code, number, date, key status and https links', () => {
    const result = run({
      paper_code: '122/2024',
      question_no: '90',
      exam_date: '2024-09-07',
      key_status: 'final',
      paper_url: 'https://keralapsc.gov.in/p.pdf',
      key_url: 'https://keralapsc.gov.in/k.pdf',
    });
    expect(result).toMatchObject({
      ok: true,
      value: {
        paperCode: '122/2024',
        paperQuestionNo: 90,
        keyStatus: 'FINAL',
        paperUrl: 'https://keralapsc.gov.in/p.pdf',
        keyUrl: 'https://keralapsc.gov.in/k.pdf',
      },
    });
    expect(
      (result as { value: { examDate: Date } }).value.examDate.toISOString(),
    ).toBe('2024-09-07T00:00:00.000Z');
  });

  it.each([
    [{ question_no: '0' }, 'question_no'],
    [{ exam_date: '07-09-2024' }, 'exam_date'],
    [{ exam_date: '2024-02-31' }, 'exam_date'],
    [{ key_status: 'maybe' }, 'key_status'],
    [{ paper_url: 'javascript:alert(1)' }, 'paper_url'],
    [{ key_url: 'http://x.test/k' }, 'key_url'],
  ])('rejects %j', (extra, column) => {
    const result = run(extra);
    expect(result.ok).toBe(false);
    expect((result as { errors: string[] }).errors.join(' ')).toContain(column);
  });
});
