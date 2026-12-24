import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('account deletion and the privacy policy are reachable by navigation', () => {
  it.each(['index.html', 'sslc/index.html', 'psc/index.html'])('%s footer links to them', (file) => {
    const html = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    expect(html.slice(html.indexOf('<footer'))).toContain('href="/delete-account/"');
    expect(html.slice(html.indexOf('<footer'))).toContain('href="/privacy/"');
  });
});
