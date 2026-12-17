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
    expect(slugFor('a'.repeat(60), 3, 20)).toHaveLength(20);
    expect(slugFor('a'.repeat(60), 3, 20).endsWith('-4')).toBe(true);
  });
});
