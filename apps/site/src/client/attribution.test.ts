import { describe, expect, it } from 'vitest';
import { readAttribution } from './attribution';

describe('readAttribution', () => {
  it('keeps UTM labels and the referrer host only', () => {
    const a = readAttribution(
      '?utm_source=Instagram&utm_medium=reel&utm_campaign=launch_teaser&fbclid=abc123',
      'https://l.instagram.com/?u=https%3A%2F%2Fsargow.in&e=secret',
      '/',
      'sargow.in',
    );
    expect(a).toEqual({
      utmSource: 'instagram',
      utmMedium: 'reel',
      utmCampaign: 'launch_teaser',
      utmContent: undefined,
      referrerHost: 'l.instagram.com',
      landingPath: '/',
    });
    expect(JSON.stringify(a)).not.toContain('abc123');
  });

  it('infers the source from Instagram / Facebook in-app referrers', () => {
    expect(readAttribution('', 'https://lm.facebook.com/l.php', '/', 'sargow.in').utmSource).toBe('facebook');
  });

  it('ignores its own host and junk values', () => {
    const a = readAttribution('?utm_source=<script>', 'https://sargow.in/#join', '/', 'sargow.in');
    expect(a.utmSource).toBeUndefined();
    expect(a.referrerHost).toBeUndefined();
  });
});
