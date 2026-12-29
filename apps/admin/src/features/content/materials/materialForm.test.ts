import { describe, expect, it } from 'vitest';
import { acceptFor, MATERIAL_KINDS, parseConceptMapJson } from './materialForm';

describe('acceptFor', () => {
  it('gives the file types each kind takes', () => {
    expect(acceptFor('PDF')).toBe('application/pdf');
    expect(acceptFor('TOPIC_REVIEW')).toBe('application/pdf');
    expect(acceptFor('QUESTION_PAPER')).toBe('application/pdf');
    expect(acceptFor('IMAGE')).toBe('image/png,image/jpeg,image/webp');
    expect(acceptFor('CONCEPT_MAP')).toBe('image/png,image/jpeg,image/webp');
    expect(acceptFor('VIDEO')).toBe('video/mp4');
    expect(acceptFor('NOTE')).toBe('');
    expect(acceptFor('INTERACTIVE')).toBe('');
  });
  it('covers every kind', () => {
    expect(MATERIAL_KINDS).toHaveLength(9);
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
