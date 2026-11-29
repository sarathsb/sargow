import type { Attribution } from './attribution';

/**
 * Anonymous visit and campaign events for the existing public `POST /api/v1/analytics/events`
 * endpoint. Off unless VITE_ANALYTICS_ENDPOINT is set; skipped when the browser asks not to be
 * tracked. Never carries names, phone numbers or emails. No cookies, no ad pixels (DPDP: many
 * visitors are under 18).
 */
type Properties = Record<string, string | number | boolean | undefined>;

const SESSION_KEY = 'sargow.sid';

const sessionId = (): string => {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return 'no-storage';
  }
};

const trackingRefused = (): boolean => {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
};

export const createAnalytics = (endpoint: string | undefined, attribution: Attribution) => {
  const url = endpoint?.trim();
  const enabled = Boolean(url) && !trackingRefused();
  return (eventName: string, properties: Properties = {}) => {
    if (!enabled || !url) return;
    const body = JSON.stringify({
      eventName,
      sessionId: sessionId(),
      properties: { app: 'website', ...attribution, ...properties },
    });
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {
      // Analytics must never break the page.
    });
  };
};
