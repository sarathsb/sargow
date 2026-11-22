import './style.css';
import { createAnalytics } from './analytics';
import { firstTouchAttribution } from './attribution';
import { initWaitlistForm } from './form';
import type { Lang } from './i18n';
import { counterpartPath } from './localize';
import { createWaitlistClient } from './waitlist';

const env = import.meta.env;
const LANG_KEY = 'sargow.lang';
const root = document.documentElement;
const lang: Lang = root.lang === 'ml' ? 'ml' : 'en';

// ---------- Language routing ----------
// Each page exists in both languages ("/sslc/" and "/ml/sslc/"). Old links with ?lang=ml, or a
// saved choice, go to the right one; crawlers (no saved choice) always get the page they asked for.
const params = new URLSearchParams(location.search);
const wanted = params.get('lang');
let savedLang: string | null = null;
try {
  savedLang = localStorage.getItem(LANG_KEY);
} catch {
  // Storage blocked.
}
// An explicit link (/ml/ or ?lang=) always wins; a saved choice only redirects the home page, so a
// Malayalam link shared on Instagram opens in Malayalam even for someone who once picked English.
const onHome = location.pathname === '/' || location.pathname === '/index.html';
const goTo = wanted === 'ml' || wanted === 'en' ? wanted : onHome ? savedLang : null;
if ((goTo === 'ml' || goTo === 'en') && goTo !== lang) {
  params.delete('lang');
  const query = params.toString();
  location.replace(`${counterpartPath(location.pathname.replace(/index\.html$/, ''), lang)}${query ? `?${query}` : ''}${location.hash}`);
}

document.getElementById('lang-toggle')?.addEventListener('click', (e) => {
  try {
    localStorage.setItem(LANG_KEY, lang === 'en' ? 'ml' : 'en');
  } catch {
    // Not remembered; the link still works.
  }
  // Keep campaign labels when switching.
  const a = e.currentTarget as HTMLAnchorElement;
  if (location.search) a.href = `${a.getAttribute('href')}${location.search}`;
});

// ---------- Tracking and form ----------

const attribution = firstTouchAttribution();
const track = createAnalytics(env.VITE_ANALYTICS_ENDPOINT, attribution);
initWaitlistForm({ lang, waitlist: createWaitlistClient(env.VITE_WAITLIST_ENDPOINT), attribution, track });

// Exam landing pages preselect their exam in the form (data-default-interest on the form).
const waitlistForm = document.getElementById('waitlist-form') as HTMLFormElement | null;
const defaultInterest = waitlistForm?.dataset.defaultInterest;
const interestSelect = document.getElementById('f-interest') as HTMLSelectElement | null;
if (defaultInterest && interestSelect && Array.from(interestSelect.options).some((o) => o.value === defaultInterest)) {
  interestSelect.value = defaultInterest;
}

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-track]');
  if (target) track('website_cta_click', { cta: target.dataset.track, lang });
});

// ---------- Channels (only shown when configured) ----------

const showLink = (id: string, href: string | undefined): boolean => {
  const el = document.getElementById(id) as HTMLAnchorElement | null;
  const url = href?.trim();
  if (!el || !url || !/^https:\/\//.test(url)) return false;
  el.href = url;
  el.hidden = false;
  return true;
};
const socialShown = [
  showLink('instagram-link', env.VITE_INSTAGRAM_URL),
  showLink('facebook-link', env.VITE_FACEBOOK_URL),
  showLink('youtube-link', env.VITE_YOUTUBE_URL),
].some(Boolean);
const socials = document.getElementById('socials');
if (socials) socials.hidden = !socialShown;

const whatsappNumber = (env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
const whatsapp = document.getElementById('whatsapp-link') as HTMLAnchorElement | null;
if (whatsapp && whatsappNumber.length >= 10) {
  const text = lang === 'ml' ? 'ഹായ് Sargow! ആപ്പ് ലോഞ്ച് ചെയ്യുമ്പോൾ എന്നെ അറിയിക്കൂ.' : 'Hi Sargow! Please tell me when the app launches.';
  whatsapp.href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
  whatsapp.hidden = false;
}

const contactEmail = env.VITE_CONTACT_EMAIL?.trim();
if (contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
  const link = document.getElementById('contact-link') as HTMLAnchorElement | null;
  const wrap = document.getElementById('contact-wrap');
  if (link && wrap) {
    link.href = `mailto:${contactEmail}`;
    link.textContent = contactEmail;
    wrap.hidden = false;
  }
}
const year = document.getElementById('year');
if (year) year.textContent = String(new Date().getFullYear());

// ---------- Launch countdown (1 January 2027, IST) ----------
// Hidden without JavaScript (the badge already states the date) and once the launch has passed.
const countdown = document.getElementById('countdown');
const launchAt = Date.parse(countdown?.dataset.launch ?? '');
if (countdown && Number.isFinite(launchAt) && launchAt > Date.now()) {
  const cells = Object.fromEntries(
    Array.from(countdown.querySelectorAll<HTMLElement>('[data-cd]')).map((el) => [el.dataset.cd, el]),
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  const render = () => {
    const left = Math.max(0, launchAt - Date.now());
    if (left === 0) {
      countdown.hidden = true;
      clearInterval(timer);
      return;
    }
    const s = Math.floor(left / 1000);
    if (cells.d) cells.d.textContent = String(Math.floor(s / 86400));
    if (cells.h) cells.h.textContent = pad(Math.floor((s % 86400) / 3600));
    if (cells.m) cells.m.textContent = pad(Math.floor((s % 3600) / 60));
    if (cells.s) cells.s.textContent = pad(s % 60);
  };
  const timer = window.setInterval(render, 1000);
  render();
  countdown.hidden = false;
}

// "Bring your centre" buttons choose the matching role in the form.
document.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-role]');
  const role = link?.dataset.role;
  const select = document.getElementById('f-role') as HTMLSelectElement | null;
  if (role && select && Array.from(select.options).some((o) => o.value === role)) select.value = role;
});

track('website_page_view', { lang });

// ---------- 3D scene + scroll animations ----------
// Loaded after the page is usable. Without motion (reduced-motion, Save-Data) the page stays static.

const startExperience = async () => {
  if (!root.classList.contains('motion')) {
    root.classList.add('loaded');
    return;
  }
  try {
    const [{ initMotion, playIntro }, sceneModule] = await Promise.all([
      import('./motion'),
      import('./scene/sargowScene'),
    ]);
    const quality = sceneModule.pickQuality();
    let scene: ReturnType<typeof sceneModule.createSargowScene> | undefined;
    const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
    if (quality && canvas) {
      try {
        // If the device can't keep a smooth frame rate even after every downgrade, drop the 3D
        // scene and show the static logo; scrolling stays smooth.
        scene = sceneModule.createSargowScene(canvas, quality, () => {
          root.classList.remove('has-3d');
          root.classList.add('no-3d-slow');
        });
        root.classList.add('has-3d', `q-${quality}`);
      } catch {
        scene = undefined; // WebGL failed: the static logo stays.
      }
    }
    if (import.meta.env.DEV) (window as unknown as { __sargowScene?: unknown }).__sargowScene = scene; // dev debugging only
    const hero = initMotion(scene, quality === 'high');
    // Slow load: boot.js's fail-safe already removed the loader, so skip the intro.
    if (root.classList.contains('loaded')) hero.play();
    else await playIntro(() => hero.play());
  } catch (err) {
    // The page stays fully readable without the animation layer.
    console.error('Sargow motion layer failed', err);
    root.classList.add('loaded');
  }
};

void startExperience();
