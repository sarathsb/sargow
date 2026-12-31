import type { Lang, PageId } from '../content/types';

export const SITE = 'https://sargow.in';
export const WEB_APP = 'https://vidhya.sargow.in/';
/** Start buttons open this: the web app's front page shows a sample student to anyone signed out. */
export const SIGN_UP = `${WEB_APP}#/register`;
export const EMAIL = 'sargowofficial@gmail.com';
/** Shown on the exam pages and used as the sitemap's lastmod. Change it only after re-checking the exam facts. */
export const CHECKED = '2026-12-24';
export const LAUNCH = '2027-01-01';
export const paths: Record<PageId, string> = {
  home: '/', how: '/how-it-works/', sslc: '/sslc/', psc: '/psc/', parents: '/parents/', teachers: '/teachers/', about: '/about/',
};
export const pageIds = Object.keys(paths) as PageId[];
export const pathFor = (page: PageId, lang: Lang) => (lang === 'ml' ? `/ml${paths[page]}` : paths[page]);

export interface Settings {
  /** Google Play listing. Until it is set, every page sends people to the web version instead. */
  playUrl?: string;
  /** Group codes with published chapters, as in the admin panel. Everything else is shown as coming soon. */
  open: string[];
  social: string[];
}

const https = (raw?: string) => (raw?.trim().startsWith('https://') ? raw.trim() : undefined);

export function settingsFrom(env: Record<string, string | undefined>): Settings {
  return {
    playUrl: https(env.VITE_PLAY_STORE_URL),
    open: (env.VITE_OPEN_LEVELS?.trim() || 'COMPETITIVE').split(',').map((code) => code.trim().toUpperCase()),
    social: [env.VITE_INSTAGRAM_URL, env.VITE_FACEBOOK_URL, env.VITE_YOUTUBE_URL].flatMap((url) => https(url) ?? []),
  };
}
