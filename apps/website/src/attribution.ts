/**
 * Where a visitor came from (Instagram reel, Facebook ad, WhatsApp share...). Only campaign
 * labels and the referring site's host are kept: no click IDs (fbclid/gclid), no full referrer URL.
 */
export type Attribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrerHost?: string;
  landingPath: string;
};

const STORAGE_KEY = 'sargow.attribution';

const clean = (value: string | null): string | undefined => {
  const v = value?.trim().toLowerCase().slice(0, 80);
  return v && /^[\w.\-+ ]+$/.test(v) ? v : undefined;
};

/** Instagram and Facebook in-app browsers send these referrers even without UTM tags. */
const SOURCE_BY_HOST: Record<string, string> = {
  'l.instagram.com': 'instagram',
  'instagram.com': 'instagram',
  'www.instagram.com': 'instagram',
  'l.facebook.com': 'facebook',
  'lm.facebook.com': 'facebook',
  'm.facebook.com': 'facebook',
  'www.facebook.com': 'facebook',
  'facebook.com': 'facebook',
  't.co': 'twitter',
  'www.youtube.com': 'youtube',
  'youtube.com': 'youtube',
};

export const readAttribution = (search: string, referrer: string, pathname: string, ownHost: string): Attribution => {
  const params = new URLSearchParams(search);
  let referrerHost: string | undefined;
  try {
    const host = referrer ? new URL(referrer).hostname.toLowerCase() : '';
    if (host && host !== ownHost) referrerHost = host;
  } catch {
    referrerHost = undefined;
  }
  const utmSource = clean(params.get('utm_source')) ?? (referrerHost ? SOURCE_BY_HOST[referrerHost] : undefined);
  return {
    utmSource,
    utmMedium: clean(params.get('utm_medium')),
    utmCampaign: clean(params.get('utm_campaign')),
    utmContent: clean(params.get('utm_content')),
    referrerHost,
    landingPath: pathname.slice(0, 120) || '/',
  };
};

/** First touch wins for this browser tab session, so in-page navigation doesn't erase the campaign. */
export const firstTouchAttribution = (): Attribution => {
  const current = readAttribution(location.search, document.referrer, location.pathname, location.hostname);
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored) as Attribution;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage blocked (private mode, in-app browser settings): use this page's values.
  }
  return current;
};
