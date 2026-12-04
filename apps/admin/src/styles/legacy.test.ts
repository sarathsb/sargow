// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./legacy.css', import.meta.url), 'utf8');
const blockAfter = (selector: string) => {
  const start = css.indexOf(selector);
  return start < 0 ? '' : css.slice(start, css.indexOf('\n}', start));
};
const names = (block: string, value = '') =>
  [...block.matchAll(new RegExp(`(--[\\w-]+):\\s*${value}`, 'g'))].map((m) => m[1]);

describe('legacy dark theme', () => {
  it('every legacy colour variable has a dark value', () => {
    const light = names(blockAfter('\n& {'), '(?=#|rgb|linear-gradient|0 )');
    const dark = new Set(names(blockAfter('[data-theme="dark"] .legacy {')));
    expect(light.length).toBeGreaterThan(20);
    expect(light.filter((name) => !dark.has(name))).toEqual([]);
  });
});
