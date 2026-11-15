import { describe, expect, it } from 'vitest';
import {
  acceptFor,
  emptyMaterialForm,
  formErrors,
  MATERIAL_KINDS,
  parseConceptMapJson,
  type MaterialFormState,
} from './materialForm';

function form(over: Partial<MaterialFormState>): MaterialFormState {
  return {
    ...emptyMaterialForm(),
    slug: 'force-notes',
    titleEn: 'Force',
    topicId: 't1',
    ...over,
  };
}

const pdf = { name: 'a.pdf', type: 'application/pdf' };
const mp4 = { name: 'a.mp4', type: 'video/mp4' };
const png = { name: 'a.png', type: 'image/png' };

describe('acceptFor', () => {
  it('gives the file types each kind takes', () => {
    expect(acceptFor('PDF')).toBe('application/pdf');
    expect(acceptFor('TOPIC_REVIEW')).toBe('application/pdf');
    expect(acceptFor('IMAGE')).toBe('image/png,image/jpeg,image/webp');
    expect(acceptFor('CONCEPT_MAP')).toBe('image/png,image/jpeg,image/webp');
    expect(acceptFor('VIDEO')).toBe('video/mp4');
    expect(acceptFor('NOTE')).toBe('');
    expect(acceptFor('INTERACTIVE')).toBe('');
  });
  it('covers every kind', () => {
    expect(MATERIAL_KINDS).toHaveLength(7);
  });
});

describe('formErrors', () => {
  it('needs slug, English title and a chapter', () => {
    const errors = formErrors(
      form({ kind: 'PDF', file: pdf, slug: '', titleEn: ' ', topicId: '' }),
    );
    expect(errors).toHaveLength(3);
  });
  it('accepts a complete PDF', () => {
    expect(formErrors(form({ kind: 'PDF', file: pdf }))).toEqual([]);
  });
  it('flags a missing or wrong video file', () => {
    expect(formErrors(form({ kind: 'VIDEO' }))).not.toEqual([]);
    expect(formErrors(form({ kind: 'VIDEO', file: pdf }))).not.toEqual([]);
    expect(formErrors(form({ kind: 'VIDEO', file: mp4 }))).toEqual([]);
  });
  it('accepts the file already saved when editing', () => {
    expect(
      formErrors(form({ kind: 'VIDEO', existingMime: 'video/mp4' })),
    ).toEqual([]);
  });
  it('flags a note with no text', () => {
    expect(formErrors(form({ kind: 'NOTE', bodyEn: ' ' }))).not.toEqual([]);
    expect(formErrors(form({ kind: 'NOTE', bodyMl: 'ബലം' }))).toEqual([]);
  });
  it('flags an interactive link that is not https', () => {
    expect(
      formErrors(
        form({ kind: 'INTERACTIVE', interactiveUrl: 'http://www.geogebra.org/m/x' }),
      ),
    ).not.toEqual([]);
    expect(
      formErrors(
        form({ kind: 'INTERACTIVE', interactiveUrl: 'https://www.geogebra.org/m/x' }),
      ),
    ).toEqual([]);
  });
  it('takes a concept map as JSON or as an image', () => {
    const json = '{"nodes":[{"id":"a","label":{"en":"A"}}],"edges":[]}';
    expect(formErrors(form({ kind: 'CONCEPT_MAP', conceptMapText: json }))).toEqual([]);
    expect(formErrors(form({ kind: 'CONCEPT_MAP', file: png }))).toEqual([]);
    expect(formErrors(form({ kind: 'CONCEPT_MAP' }))).not.toEqual([]);
    expect(
      formErrors(form({ kind: 'CONCEPT_MAP', conceptMapText: '{bad' })),
    ).not.toEqual([]);
  });
});

describe('parseConceptMapJson', () => {
  it('returns an error for bad JSON', () => {
    expect(parseConceptMapJson('{bad').error).toBeTruthy();
  });
  it('requires nodes and edges arrays', () => {
    expect(parseConceptMapJson('{"nodes":[]}').error).toBeTruthy();
  });
  it('returns the map when it parses', () => {
    const r = parseConceptMapJson('{"nodes":[{"id":"a"}],"edges":[]}');
    expect(r.error).toBeUndefined();
    expect(r.map).toEqual({ nodes: [{ id: 'a' }], edges: [] });
  });
});
