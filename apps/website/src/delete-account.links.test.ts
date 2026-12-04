import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('account deletion is reachable by navigation', () => {
  it.each(['index.html', 'sslc/index.html', 'psc/index.html'])('%s footer links to it', (file) => {
    const html = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    expect(html.slice(html.indexOf('<footer'))).toContain('href="/delete-account/"');
  });
});
