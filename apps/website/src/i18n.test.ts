import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isMessageKey, messages } from './i18n';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('site copy', () => {
  it('has every key used in index.html', () => {
    const used = [...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((key) => !isMessageKey(key))).toEqual([]);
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
