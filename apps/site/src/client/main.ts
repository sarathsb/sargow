import '../styles/fonts.css';
import '../styles/site.css';
import { createAnalytics } from './analytics';
import { firstTouchAttribution } from './attribution';
import { replyForm } from './reply';
import { mistakeBook } from './repeat';
import { answerSheet } from './sheet';

const attribution = firstTouchAttribution();
const track = createAnalytics(import.meta.env.VITE_ANALYTICS_ENDPOINT, attribution);
track('website_page_view', { path: location.pathname, lang: document.documentElement.lang });
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLElement>('[data-cta], [data-lang]');
  if (link?.dataset.cta) track('website_cta_click', { cta: link.dataset.cta, path: location.pathname });
  if (link?.dataset.lang) track('website_language_changed', { lang: link.dataset.lang });
});

const menu = document.querySelector<HTMLDetailsElement>('.menu');
document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && menu?.open) { menu.open = false; menu.querySelector('summary')?.focus(); } });
document.addEventListener('click', (event) => {
  const target = event.target as Element;
  if (menu?.open && (!menu.contains(target) || target.closest('nav a'))) menu.open = false;
});

replyForm(import.meta.env.VITE_WAITLIST_ENDPOINT, attribution, track);
mistakeBook(() => track('website_mistake_book_done', {}));
answerSheet((correct) => track('website_sample_quiz_done', { correct }));

/* Motion is a separate download that starts after the page is usable, and never for people who asked for less. */
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const moves = !saveData && matchMedia('(prefers-reduced-motion: no-preference)').matches;
const settle = () => {
  document.documentElement.classList.add('laid-out');
  if (moves) void import('./motion').then(({ startMotion }) => startMotion()).catch(() => undefined);
};
if ('requestIdleCallback' in window) requestIdleCallback(settle, { timeout: 1500 });
else setTimeout(settle, 300);
