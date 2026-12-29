import { describe, expect, it } from 'vitest';
import { materialSchema, type MaterialValues } from './materialSchema';

const empty = { en: '', ml: '', hi: '' };
function values(over: Partial<MaterialValues>): MaterialValues {
  return {
    slug: 'force-notes',
    kind: 'PDF',
    locale: 'en',
    title: { ...empty, en: 'Force' },
    description: empty,
    body: empty,
    tax: { examId: 'e', subjectId: 's', topicId: 't' },
    isPremium: false,
    durationMin: '',
    interactiveUrl: '',
    conceptMapText: '',
    mediaId: 'm1',
    paperType: 'PREVIOUS',
    paperYear: '',
    ...over,
  };
}
const issues = (v: MaterialValues) => {
  const r = materialSchema.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('materialSchema', () => {
  it('accepts a complete PDF', () => {
    expect(issues(values({}))).toEqual([]);
  });
  it('needs a slug, an English title and a chapter', () => {
    const out = issues(values({ slug: 'Bad Slug', title: empty, tax: { examId: '', subjectId: '', topicId: '' } }));
    expect(out).toEqual(expect.arrayContaining(['Lowercase words joined by dashes', 'English title is required', 'Choose a chapter']));
  });
  it('files a question paper by exam and year, without a subject or chapter', () => {
    const tax = { examId: 'e', subjectId: '', topicId: '' };
    expect(issues(values({ kind: 'QUESTION_PAPER', tax, paperYear: '2025' }))).toEqual([]);
    expect(issues(values({ kind: 'QUESTION_PAPER', tax: { ...tax, examId: '' }, paperYear: '25' }))).toEqual([
      'Choose the class or exam',
      'Add the year, e.g. 2025',
    ]);
    expect(issues(values({ kind: 'QUESTION_PAPER', tax, paperYear: '2025', mediaId: '' }))).toHaveLength(1);
  });
  it('needs an uploaded file for file kinds', () => {
    expect(issues(values({ kind: 'VIDEO', mediaId: '' }))).toHaveLength(1);
  });
  it('needs note text in any language for a note', () => {
    expect(issues(values({ kind: 'NOTE', mediaId: '' }))).toEqual(['Write the note']);
    expect(issues(values({ kind: 'NOTE', mediaId: '', body: { ...empty, hi: '<p>नोट</p>' } }))).toEqual([]);
  });
  it('needs an https link for interactive activities', () => {
    expect(issues(values({ kind: 'INTERACTIVE', mediaId: '', interactiveUrl: 'http://x.test' }))).toEqual(['Link must start with https://']);
  });
  it('takes a concept map as JSON or as an image', () => {
    expect(issues(values({ kind: 'CONCEPT_MAP', mediaId: '', conceptMapText: '{"nodes":[{"id":"a","label":"A"}],"edges":[]}' }))).toEqual([]);
    expect(issues(values({ kind: 'CONCEPT_MAP', mediaId: '' }))).toHaveLength(1);
  });
});
