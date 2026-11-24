import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PLAY_STORE_URL,
  codeFromPath,
  codeFromSearch,
  formatCode,
  normalizeInviteCode,
  renderJoin,
  resolveLang,
} from './join';

describe('codeFromPath', () => {
  it('accepts a valid code and upper-cases it', () => {
    expect(codeFromPath('/join/ABCD2345')).toBe('ABCD2345');
    expect(codeFromPath('/join/abcd2345')).toBe('ABCD2345');
  });
  it('accepts a trailing slash', () => {
    expect(codeFromPath('/join/ABCD2345/')).toBe('ABCD2345');
  });
  it('rejects wrong length, letters outside the alphabet and extra segments', () => {
    expect(codeFromPath('/join/ABC')).toBeNull();
    expect(codeFromPath('/join/ABCD234O')).toBeNull(); // O is not in the alphabet
    expect(codeFromPath('/join/ABCD2340')).toBeNull(); // 0 is not either
    expect(codeFromPath('/join/ABCD23456')).toBeNull();
    expect(codeFromPath('/join/ABCD2345/extra')).toBeNull();
    expect(codeFromPath('/other/ABCD2345')).toBeNull();
    expect(codeFromPath('/join/')).toBeNull();
    expect(codeFromPath('')).toBeNull();
  });
});

describe('codeFromSearch', () => {
  it('reads ?c= and normalises', () => {
    expect(codeFromSearch('?c=abcd2345')).toBe('ABCD2345');
    expect(codeFromSearch('?x=1&c=ABCD2345')).toBe('ABCD2345');
  });
  it('rejects junk, encoded slashes and empty values', () => {
    expect(codeFromSearch('?c=a%2Fb')).toBeNull();
    expect(codeFromSearch('?c=ABCD234O')).toBeNull();
    expect(codeFromSearch('?c=')).toBeNull();
    expect(codeFromSearch('')).toBeNull();
    expect(codeFromSearch('?c=%E0%A4%A')).toBeNull();
  });
});

describe('normalizeInviteCode', () => {
  it('trims, upper-cases and validates', () => {
    expect(normalizeInviteCode(' abcd2345 ')).toBe('ABCD2345');
    expect(normalizeInviteCode('ABCD 2345')).toBeNull();
    expect(normalizeInviteCode('')).toBeNull();
  });
});

describe('formatCode', () => {
  it('groups as 4 + 4', () => {
    expect(formatCode('ABCD2345')).toBe('ABCD 2345');
  });
});

describe('resolveLang', () => {
  it('?lang=ml wins, then navigator language, default en', () => {
    expect(resolveLang('?lang=ml', 'en-IN')).toBe('ml');
    expect(resolveLang('', 'ml-IN')).toBe('ml');
    expect(resolveLang('?lang=en', 'ml-IN')).toBe('en');
    expect(resolveLang('', 'en-US')).toBe('en');
    expect(resolveLang('', undefined)).toBe('en');
  });
});

describe('renderJoin', () => {
  it('shows the grouped code, steps and play link for a valid code', () => {
    const v = renderJoin('ABCD2345', 'en');
    expect(v.invalid).toBe(false);
    expect(v.code).toBe('ABCD 2345');
    expect(v.heading).toBe('Join your child on Sargow');
    expect(v.steps).toHaveLength(3);
    expect(v.steps[2]).toContain('Me → Family → Enter a code');
    expect(v.expiry).toBe('This invite works for 7 days');
    expect(v.playUrl).toBe(PLAY_STORE_URL);
    expect(v.beta).toContain('Beta families');
  });
  it('shows a calm state and no code when the code is missing or invalid', () => {
    const v = renderJoin(null, 'en');
    expect(v.invalid).toBe(true);
    expect(v.code).toBeNull();
    expect(v.notice).toBe('This link looks incomplete. Ask your child to share the invite again.');
  });
  it('renders Malayalam for every string', () => {
    const v = renderJoin('ABCD2345', 'ml');
    const en = renderJoin('ABCD2345', 'en');
    expect(v.heading).not.toBe(en.heading);
    expect(v.heading).toMatch(/[ഀ-ൿ]/);
    for (const s of [...v.steps, v.expiry, v.beta, v.copy, v.playLabel, v.noticeInvalid]) {
      expect(s).toMatch(/[ഀ-ൿ]/);
    }
  });
});

describe('static files', () => {
  const root = new URL('../', import.meta.url);
  const read = (p: string) => readFileSync(new URL(p, root), 'utf8');

  it('join page is noindex, has no inline script and is not in the sitemap or robots', () => {
    const html = read('join/index.html');
    expect(html).toContain('<meta name="robots" content="noindex,nofollow"');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(read('public/sitemap.xml')).not.toContain('/join');
    expect(read('public/robots.txt')).not.toContain('/join');
  });

  it('redirects /join/<code> (with or without a trailing slash) to /join/?c=<code>, never the bare /join/', () => {
    const rules = read('public/_redirects')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    expect(rules).toContain('/join/:code  /join/?c=:code  302');
    expect(rules).toContain('/join/:code/  /join/?c=:code  302');
    // ':placeholder' matches one non-empty segment
    const matches = (pattern: string, path: string) =>
      new RegExp('^' + pattern.replace(/:[a-z]+/g, '[^/]+') + '$').test(path);
    const froms = rules.map((r) => r.split(/\s+/)[0]);
    expect(froms.some((f) => matches(f, '/join/'))).toBe(false);
    expect(froms.some((f) => matches(f, '/join/ABCD2345'))).toBe(true);
    expect(froms.some((f) => matches(f, '/join/ABCD2345/'))).toBe(true);
  });

  it('the page and join.ts share one Play Store URL', () => {
    expect(read('join/index.html')).toContain(`href="${PLAY_STORE_URL}"`);
  });

  it('assetlinks.json names the app package and a placeholder fingerprint', () => {
    expect(existsSync(new URL('public/.well-known/assetlinks.json', root))).toBe(true);
    const links = JSON.parse(read('public/.well-known/assetlinks.json'));
    expect(links[0].relation).toEqual(['delegate_permission/common.handle_all_urls']);
    expect(links[0].target.namespace).toBe('android_app');
    expect(links[0].target.package_name).toBe('com.sargow.app');
    expect(links[0].target.sha256_cert_fingerprints).toEqual(['REPLACE_WITH_RELEASE_SHA256']);
  });

  it('serves assetlinks.json as JSON', () => {
    expect(read('public/_headers')).toMatch(/\/\.well-known\/assetlinks\.json\n\s+Content-Type: application\/json/);
  });
});
