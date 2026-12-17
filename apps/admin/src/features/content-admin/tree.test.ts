import { describe, expect, it } from 'vitest';
import { slugFor } from './tree';

describe('slugFor', () => {
  it('makes a web name from the English name', () => {
    expect(slugFor('MA English!', 0)).toBe('ma-english');
  });

  it('numbers a retry after a clash', () => {
    expect(slugFor('Poetry', 1)).toBe('poetry-2');
  });

  it('still makes one for a name with no English letters', () => {
    expect(slugFor('കവിത', 0)).toMatch(/^item-[a-z0-9]+$/);
  });

  it('stays within the length the server takes as a code', () => {
    expect(slugFor('a'.repeat(60), 2, 20)).toHaveLength(20);
    expect(slugFor('a'.repeat(60), 2, 20).endsWith('-3')).toBe(true);
    expect(slugFor('a'.repeat(60), 6, 20)).toHaveLength(20);
  });
});

describe('slugFor after several clashes', () => {
  it('stops counting and goes random, so names with no English letters never run out', () => {
    const tries = new Set(Array.from({ length: 40 }, () => slugFor('pg', 5)));
    expect(tries.size).toBeGreaterThan(30);
    expect(slugFor('pg', 5)).toMatch(/^pg-[a-z0-9]{4}$/);
  });
});
