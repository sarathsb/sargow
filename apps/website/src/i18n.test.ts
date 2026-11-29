import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isMessageKey, messages } from './i18n';

const pages = ['../index.html', '../sslc/index.html', '../psc/index.html'].map((p) => ({
  file: p,
  html: readFileSync(new URL(p, import.meta.url), 'utf8'),
}));

describe('site copy', () => {
  it.each(pages)('has every key used in $file', ({ html }) => {
    const used = [...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((key) => !isMessageKey(key))).toEqual([]);
  });

  it.each(['sslc', 'psc'])('has page meta for %s', (page) => {
    for (const name of ['title', 'description', 'ogTitle', 'ogDescription']) {
      expect(isMessageKey(`${page}.meta.${name}`)).toBe(true);
    }
  });

  it('has a Malayalam string for every English one', () => {
    const missing = Object.entries(messages.ml).filter(([, text]) => !text.trim());
    expect(missing).toEqual([]);
    expect(Object.keys(messages.ml).sort()).toEqual(Object.keys(messages.en).sort());
  });

  it('has an error message for every failure reason the client can return', () => {
    for (const reason of ['not_configured', 'invalid', 'rate_limited', 'network', 'server']) {
      expect(isMessageKey(`err.${reason}`)).toBe(true);
    }
  });
});
