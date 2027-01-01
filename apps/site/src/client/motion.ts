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

  // The opening has depth: the phone and the two cards leave at different speeds.
  if (document.querySelector('.device')) {
    const leave = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: '.hero', start: 'top 60px', end: 'bottom top', scrub: 0.5 } });
    leave.to('.device', { y: 60 }, 0).to('.f-quiz', { y: -70 }, 0).to('.f-today', { y: -130 }, 0);
  }
  reveals(below);

  const levels = document.querySelector<HTMLElement>('.levels');
  if (below(levels)) walk(levels);
  for (const item of document.querySelectorAll('.doors li')) if (below(item)) writeCell(item);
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

/** Lines draw themselves, headings rise into place line by line, and rows arrive in reading order. Each plays once. */
function reveals(below: (item: Element | null) => item is Element) {
  const malayalam = document.documentElement.lang === 'ml';
  void document.fonts.ready.then(() => {
    for (const title of document.querySelectorAll('main h2')) {
      if (!below(title)) continue;
      const scrollTrigger = { trigger: title, start: 'top 88%' };
      // Malayalam has tall and deep letters that a mask would cut, so the whole heading rises instead.
      if (malayalam) { gsap.from(title, { y: 30, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger }); continue; }
      const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'line' });
      gsap.from(split.lines, { yPercent: 105, duration: 0.85, ease: 'power4.out', stagger: 0.1, scrollTrigger, onComplete: () => split.revert() });
    }
    ScrollTrigger.refresh();
  });
  for (const group of document.querySelectorAll('.inside-list ul, .cost ul, .why-us ul, .register tbody, .slip, .ticks, .facts tbody, .d-tabs, .doors ul')) {
    if (!below(group)) continue;
    const rows = group.matches('.slip') ? group.querySelectorAll('.row') : group.children;
    gsap.from(rows, { y: 22, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.07, clearProps: 'transform,opacity', scrollTrigger: { trigger: group, start: 'top 86%' } });
  }
  const panes = document.querySelector('.d-panes');
  if (below(panes)) gsap.from(panes, { clipPath: 'inset(0 0 100% 0 round 16px)', duration: 1, ease: 'power3.inOut', clearProps: 'clipPath', scrollTrigger: { trigger: panes, start: 'top 82%' } });
  for (const card of document.querySelectorAll('.example, .concept figure, .sheet')) {
    if (below(card)) gsap.from(card, { y: 60, scale: 0.97, duration: 0.9, ease: 'power3.out', clearProps: 'transform', scrollTrigger: { trigger: card, start: 'top 88%' } });
  }
  // The phones drift at their own pace as the row goes by.
  gsap.matchMedia().add('(min-width: 1000px)', () => {
    if (!below(document.querySelector('.phones'))) return;
    gsap.utils.toArray<HTMLElement>('.phones li').forEach((item, index) => gsap.to(item, { y: [-20, -80, -40][index], ease: 'none', scrollTrigger: { trigger: '.phones', start: 'top 60%', end: 'bottom top', scrub: 0.6 } }));
  });
}

/**
 * Kindergarten to career as one walk: scrolling down moves the line sideways, and each stage is drawn as it arrives.
 * The browser does the holding (position: sticky), so there is nothing to jump. Small screens keep the plain grid.
 */
function walk(section: HTMLElement) {
  const row = section.querySelector<HTMLElement>('.level-line')!;
  const cells = [...row.querySelectorAll('li')];
  gsap.matchMedia().add({ wide: '(min-width: 1000px) and (min-height: 620px)', small: '(max-width: 999px), (max-height: 619px)' }, (context) => {
    if (!context.conditions?.wide) { cells.forEach((item) => writeCell(item)); return undefined; }
    section.classList.add('walk');
    const distance = () => Math.max(0, row.scrollWidth - document.documentElement.clientWidth);
    const measure = () => { section.style.height = `${section.querySelector<HTMLElement>('.levels-view')!.offsetHeight + distance()}px`; };
    measure();
    ScrollTrigger.addEventListener('refreshInit', measure);
    const move = gsap.to(row, { x: () => -distance(), ease: 'none', scrollTrigger: { trigger: section, start: 'top 60px', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true, onUpdate: ({ progress }) => section.style.setProperty('--gone', progress.toFixed(3)) } });
    const arrives = document.documentElement.clientWidth * 0.82;
    cells.forEach((item) => {
      const first = item.getBoundingClientRect().left < arrives;
      writeCell(item, first ? {} : { containerAnimation: move, start: 'left 82%' });
    });
    return () => { ScrollTrigger.removeEventListener('refreshInit', measure); section.classList.remove('walk'); section.style.height = ''; };
  });
}

/** Cells in a row are written left to right, so the line runs through them. */
function writeCell(item: Element, when: ScrollTrigger.Vars = {}) {
  const column = when.containerAnimation ? 0 : Math.round(item.getBoundingClientRect().left / Math.max(1, item.clientWidth));
  const time = gsap.timeline({ delay: column * 0.2, defaults: { ease: 'power1.inOut' }, scrollTrigger: { trigger: item, start: 'top 84%', ...when } });
  draw(time, item.querySelector('.draw:not(.detail)')!, 0.75);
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
