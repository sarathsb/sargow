import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);
ScrollTrigger.config({ ignoreMobileResize: true });

/** Draws one path. It stays hidden until its turn, because a round line cap would leave a dot. */
function draw(time: gsap.core.Timeline, path: Element, duration: number, at?: gsap.Position) {
  const start = time.duration() + (typeof at === 'number' ? at - time.duration() : 0) + (typeof at === 'string' ? Number(at) : 0);
  time.set(path, { opacity: 1 }, Math.max(0, start)).fromTo(path, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration }, Math.max(0, start));
  gsap.set(path, { opacity: 0 });
}

/**
 * One idea: the line is being written as you read. Nothing pins or takes over scrolling, and
 * anything already on screen when this loads is left alone, so the page never blinks.
 */
export function startMotion() {
  const below = (item: Element | null): item is Element => Boolean(item && item.getBoundingClientRect().top > innerHeight * 0.9);

  // The phone lifts a little slower than the page, so the line behind it shows. Only where the scene is beside the words.
  gsap.matchMedia().add('(min-width: 900px)', () => {
    if (document.querySelector('.device')) gsap.to('.device', { y: 70, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top 60px', end: 'bottom top', scrub: 0.4 } });
  });

  const levels = document.querySelector('.level-line');
  if (below(levels)) for (const item of levels.querySelectorAll('li')) writeCell(item);
  document.querySelectorAll('.strip').forEach((strip) => { if (below(strip)) writeStrip(strip); });

  const phones = document.querySelector('.phones');
  if (below(phones)) {
    gsap.from('.phones img', { y: 90, rotation: 3, duration: 0.9, ease: 'power3.out', stagger: 0.09, scrollTrigger: { trigger: phones, start: 'top 82%' } });
    // A wipe, because this line stretches to the screen and a dash would not measure right.
    gsap.fromTo('.weave', { clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% 0% -20% 0)', ease: 'none', scrollTrigger: { trigger: phones, start: 'top 85%', end: 'top 5%', scrub: 0.5 } });
  }

  const steps = document.querySelector('.steps');
  if (below(steps)) {
    gsap.fromTo('.day-line', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: steps, start: 'top 70%', end: 'bottom 62%', scrub: 0.4 } });
  }

  // Small things that arrive in order because they happen in order: days on the plan, days in a streak.
  for (const [holder, items] of [['.calendar-grid', 'i'], ['.beads ol', 'li']]) {
    const group = document.querySelector(holder);
    if (below(group)) gsap.from(group.querySelectorAll(items), { scale: 0, duration: 0.35, ease: 'power3.out', stagger: 0.045, scrollTrigger: { trigger: group, start: 'top 82%' } });
  }
  for (const item of document.querySelectorAll('.idea li, .garden li')) if (below(item)) writeCell(item);

  const week = document.querySelector('.week');
  if (below(week)) {
    const time = gsap.timeline({ defaults: { ease: 'power1.inOut' }, scrollTrigger: { trigger: week, start: 'top 82%' } });
    draw(time, week.querySelector('.draw')!, 1.3);
    time.from('.week .ink', { scale: 0, transformOrigin: 'center', duration: 0.25, stagger: 0.17 }, 0.05);
  }

  if (below(document.querySelector('#name'))) SplitText.create('#name', {
    type: 'words',
    onSplit: ({ words }) => gsap.fromTo(words, { opacity: 0.4 }, {
      opacity: 1, ease: 'none', stagger: 0.12, scrollTrigger: { trigger: '#name', start: 'top 82%', end: 'bottom 52%', scrub: 0.4 },
    }),
  });
  // Marks where you are in the long explanation, and keeps that link in view on a phone.
  const toc = document.querySelector<HTMLElement>('.toc .wrap');
  toc?.querySelectorAll<HTMLAnchorElement>('a').forEach((link) => {
    ScrollTrigger.create({
      trigger: link.hash, start: 'top 45%', end: 'bottom 45%',
      onToggle: ({ isActive }) => {
        link.toggleAttribute('aria-current', isActive);
        if (isActive) toc.scrollTo({ left: link.offsetLeft - 40, behavior: 'smooth' });
      },
    });
  });
  // Opening an answer moves everything under it.
  document.addEventListener('toggle', () => ScrollTrigger.refresh(), true);
  void document.fonts.ready.then(() => ScrollTrigger.refresh());
}

/** Cells in a row are written left to right, so the line runs through them. */
function writeCell(item: Element) {
  const column = Math.round(item.getBoundingClientRect().left / Math.max(1, item.clientWidth));
  const time = gsap.timeline({ delay: column * 0.42, defaults: { ease: 'power1.inOut' }, scrollTrigger: { trigger: item, start: 'top 84%' } });
  draw(time, item.querySelector('.draw:not(.detail)')!, 0.95);
  const detail = item.querySelector('.detail');
  if (detail) draw(time, detail, 0.4, '-0.15');
  const ink = item.querySelector('.ink');
  if (ink) time.from(ink, { scale: 0, transformOrigin: 'center', duration: 0.3, ease: 'power2.out' }, '-=0.2');
}

function writeStrip(strip: Element) {
  const [into, ...rest] = strip.querySelectorAll('.draw');
  // The strip is wider than the screen: start where its left edge becomes visible.
  const hidden = Math.max(0, (2400 - strip.clientWidth) / 2 / into.getBoundingClientRect().width || 0);
  const learners = strip.matches('.logo-strip');
  const time = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: strip, start: 'top 88%', end: learners ? 'bottom 96%' : 'top 40%', scrub: 0.5 } });
  time.fromTo(into, { strokeDashoffset: Math.max(0.05, 1 - Math.min(0.9, hidden)), strokeDasharray: '1 1' }, { strokeDashoffset: 0, duration: 1 });
  for (const path of rest) draw(time, path, path.matches('.learner') ? 0.35 : 0.7, path.matches('.learner') ? 0.55 : undefined);
  const ink = strip.querySelectorAll('.ink');
  if (ink.length) time.from(ink, { scale: 0, transformOrigin: 'center', duration: 0.3, stagger: 0.12 }, learners ? 0.8 : '-=0.5');
}
