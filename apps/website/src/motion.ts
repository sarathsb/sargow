import { gsap } from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { ScrollSmoother } from 'gsap/ScrollSmoother';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import type { SargowScene } from './scene/sargowScene';

gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText, ScrambleTextPlugin);

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<T>(sel));

/** Malayalam conjuncts must not be split into characters; split it by words instead. */
const isMalayalam = () => document.documentElement.lang === 'ml';
const splitType = () => (isMalayalam() ? 'words' : 'chars,words');

let smoother: ScrollSmoother | undefined;

/** Smooth-scroll to an in-page anchor (works with or without ScrollSmoother). */
export const scrollToHash = (hash: string) => {
  const target = hash && hash !== '#' ? document.querySelector<HTMLElement>(hash) : null;
  if (!target) return false;
  if (smoother) smoother.scrollTo(target, true, 'top 72px');
  else target.scrollIntoView({ behavior: 'smooth' });
  return true;
};

// ---------- Intro ----------

export const playIntro = (onReveal: () => void) =>
  new Promise<void>((resolve) => {
    const root = document.documentElement;
    const word = $('.loader-word');
    const tl = gsap.timeline({
      onComplete: () => {
        root.classList.add('loaded');
        resolve();
      },
    });
    tl.from('.loader-mark', { scale: 0.6, rotate: -20, opacity: 0, duration: 0.6, ease: 'back.out(2)' })
      .to(word, { duration: 0.7, scrambleText: { text: 'SARGOW', chars: '+=-—*·', speed: 0.6 } }, '<')
      .to('.loader-bar span', { scaleX: 1, duration: 0.7, ease: 'power2.inOut' }, '<')
      .to('.loader', { yPercent: -100, duration: 0.8, ease: 'expo.inOut' }, '+=0.1')
      .add(onReveal, '-=0.45');
  });

// ---------- Pieces ----------

/** Hero entrance, built paused while the loader still covers the page. */
const heroIn = () => {
  const title = $('[data-split="hero"]');
  const tl = gsap.timeline({ paused: true });
  if (title) {
    const split = SplitText.create(title, { type: splitType(), mask: isMalayalam() ? 'words' : 'chars' });
    tl.from(isMalayalam() ? split.words : split.chars, {
      yPercent: 110,
      rotate: 6,
      duration: 1,
      ease: 'expo.out',
      stagger: isMalayalam() ? 0.06 : 0.018,
    });
  }
  tl.from('.hero .badge', { y: 16, opacity: 0, duration: 0.6, ease: 'power3.out' }, 0.2)
    .from('.hero [data-reveal]', { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.1 }, 0.35)
    .from('.hero-foot > *', { opacity: 0, y: 12, duration: 0.6, stagger: 0.1 }, 0.6)
    .from('.topbar', { yPercent: -100, opacity: 0, duration: 0.8, ease: 'expo.out' }, 0.1);
  const kicker = $('.hero-kicker');
  if (kicker) tl.from(kicker, { duration: 1, scrambleText: { text: kicker.textContent ?? '', chars: 'upperCase', speed: 0.5 } }, 0);
  return tl;
};

const scrambleLabels = () => {
  $$('[data-scramble]')
    .filter((el) => !el.closest('.hero'))
    .forEach((el) => {
      const text = el.textContent ?? '';
      ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        once: true,
        onEnter: () => gsap.to(el, { duration: 1.1, scrambleText: { text, chars: 'upperCase', speed: 0.5, revealDelay: 0.2 } }),
      });
    });
};

const splitHeadings = () => {
  $$('[data-split]:not([data-split="hero"])').forEach((el) => {
    const split = SplitText.create(el, { type: 'lines,words', mask: 'lines', autoSplit: true, onSplit: (self) =>
      gsap.from(self.lines, {
        yPercent: 105,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      }),
    });
    void split;
  });
  $$('[data-reveal]')
    .filter((el) => !el.closest('.hero'))
    .forEach((el) =>
      gsap.from(el, { y: 36, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } }),
    );
};

/** Manifesto: words go from dim to bright as you scroll through it. */
const manifesto = () => {
  const el = $('[data-words]');
  if (!el) return;
  const split = SplitText.create(el, { type: 'words' });
  // Opacity only: a CSS blur per word repaints every frame and stutters on phones.
  gsap.fromTo(
    split.words,
    { opacity: 0.15 },
    {
      opacity: 1,
      stagger: 0.12,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 35%', scrub: true },
    },
  );
};

/** The name: pinned while the 3D logo assembles; one step of copy per phase. */
const nameSection = (scene: SargowScene | undefined, mm: gsap.MatchMedia) => {
  const section = $('.name');
  const steps = $$('.name .step');
  const dots = $$('.step-dots i');
  if (!section || steps.length !== 3) return;

  mm.add({ desktop: '(min-width: 900px)', mobile: '(max-width: 899px)' }, (ctx) => {
    const { desktop } = ctx.conditions as { desktop: boolean };
    // Desktop: pinned for a long scrub. Phones: no pin (the copy doesn't fit one screen); the logo
    // assembles while the section scrolls past.
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: desktop ? 'top top' : 'top 75%',
        end: desktop ? '+=260%' : 'bottom 40%',
        pin: desktop,
        scrub: 1,
        anticipatePin: 1,
        onUpdate: (self) => {
          const active = Math.min(2, Math.floor(self.progress * 3.2));
          steps.forEach((s, i) => s.classList.toggle('is-active', i === active));
          dots.forEach((d, i) => d.classList.toggle('is-active', i <= active));
        },
      },
    });
    if (desktop) tl.from('.name-copy > *', { y: 40, opacity: 0, stagger: 0.05, duration: 0.3 }, 0);
    if (scene) {
      const s = scene.state;
      tl.to(s, { assemble: 1, duration: 1, ease: 'none' }, 0.1)
        .to(s, { groupX: desktop ? 2.6 : 0, groupY: desktop ? -0.2 : 1.6, groupScale: desktop ? 1.05 : 0.72, camZ: 13, duration: 0.4 }, 0)
        .to(s, { turn: Math.PI * 2, duration: 1.1, ease: 'power1.inOut' }, 0.05)
        .to(s, { speed: 0.15, duration: 0.6 }, 0.1);
    }
    if (desktop) tl.to('.tagline-card', { opacity: 1, y: 0, duration: 0.2 }, 0.95);
  });
};

/** Journey: the cards scroll sideways while the section is pinned. */
const journey = (scene: SargowScene | undefined, mm: gsap.MatchMedia) => {
  const section = $('.journey');
  const track = $('.journey-track');
  const bar = $('.journey-progress span');
  if (!section || !track) return;
  mm.add('(min-width: 0px)', () => {
    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 32);
    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          if (bar) gsap.set(bar, { scaleX: self.progress });
          if (scene) scene.state.flip = self.progress;
        },
      },
    });
    $$('.jcard').forEach((card) => {
      gsap.from(card.querySelectorAll('.jcode, h3, p'), {
        y: 50,
        opacity: 0,
        stagger: 0.06,
        ease: 'power3.out',
        scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left 85%', end: 'left 45%', scrub: true },
      });
    });
    if (scene) {
      gsap.to(scene.state, {
        groupX: window.innerWidth >= 900 ? 4.3 : 0,
        groupY: window.innerWidth >= 900 ? 2.1 : 4.4, // phones: out of the way above the ring
        groupScale: 0.5,
        speed: 0.9,
        turn: Math.PI * 2.5,
        // Starts before the daily loop, so the logo is small and top-right while the ring draws.
        scrollTrigger: { trigger: '.loop', start: 'top bottom', end: 'top 30%', scrub: true },
      });
    }
  });
};

/** Subject marquee: always moving; scroll speed and direction push it. */
const marquee = () => {
  $$('.marquee-row').forEach((row, i) => {
    const inner = $('.marquee-inner', row);
    if (!inner) return;
    const clone = inner.cloneNode(true) as HTMLElement;
    clone.setAttribute('aria-hidden', 'true');
    row.appendChild(clone);
    const dir = row.classList.contains('marquee-reverse') ? 1 : -1;
    const loop = gsap
      .timeline({ repeat: -1, defaults: { ease: 'none' } })
      .fromTo([inner, clone], { xPercent: dir < 0 ? 0 : -100 }, { xPercent: dir < 0 ? -100 : 0, duration: 28 + i * 4 });
    // One reusable eased setter per row (no new tween per scroll event); settles back when idle.
    const skew = gsap.quickTo(row, 'skewX', { duration: 0.5, ease: 'power3' });
    const speed = { v: 1 };
    const setSpeed = gsap.quickTo(speed, 'v', { duration: 0.4, ease: 'power2', onUpdate: () => void loop.timeScale(speed.v) });
    let settle: gsap.core.Tween | undefined;
    ScrollTrigger.create({
      trigger: row,
      start: 'top bottom',
      end: 'bottom top',
      onUpdate: (self) => {
        const v = self.getVelocity();
        const dirSign = self.direction || 1;
        setSpeed(dirSign * (1 + Math.min(Math.abs(v) / 500, 4)));
        skew(gsap.utils.clamp(-6, 6, v / -300));
        settle?.kill();
        settle = gsap.delayedCall(0.15, () => {
          setSpeed(dirSign);
          skew(0);
        });
      },
    });
  });
};

/** Card groups rise into place in batches as they enter (transform + opacity only). */
const cardReveals = () => {
  ScrollTrigger.batch($('.feature-grid .card, .game-list .card, .focus-card'), {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.from(batch, { y: 70, rotateX: -30, opacity: 0, transformOrigin: '50% 100%', duration: 1, ease: 'expo.out', stagger: 0.08 }),
  });
  ScrollTrigger.batch($$('.role-card, .partner-card, .bond-grid li, .care-grid li, .promise-list li, .chip-list li'), {
    start: 'top 92%',
    once: true,
    onEnter: (batch) => gsap.from(batch, { y: 40, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }),
  });
};

/** The daily loop: the ring draws itself and lights steps 1 → 4 as you scroll through. */
const dailyLoop = () => {
  const section = $('.loop');
  const ring = $('.ring-progress');
  const steps = $$('.loop-step');
  const nodes = $$('.ring-node');
  if (!section || !ring || steps.length !== 4) return;
  const light = (progress: number) => {
    const active = progress <= 0 ? -1 : Math.min(3, Math.floor(progress * 4));
    steps.forEach((s, i) => s.classList.toggle('is-active', i === active));
    nodes.forEach((n, i) => n.classList.toggle('is-active', i <= active));
  };
  gsap.fromTo(
    ring,
    { strokeDashoffset: 1 },
    {
      strokeDashoffset: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: '.loop-grid',
        start: 'top 75%',
        end: 'bottom 35%',
        scrub: 0.6,
        onUpdate: (self) => light(self.progress),
      },
    },
  );
  gsap.to('.ring-mark', { rotate: 360, ease: 'none', scrollTrigger: { trigger: '.loop-grid', start: 'top bottom', end: 'bottom top', scrub: 1 } });
};

const joinSection = (scene: SargowScene | undefined, mm: gsap.MatchMedia) => {
  const section = $('.join');
  if (!section || !scene) return;
  mm.add({ desktop: '(min-width: 900px)', mobile: '(max-width: 899px)' }, (ctx) => {
    const { desktop } = ctx.conditions as { desktop: boolean };
    gsap.timeline({ scrollTrigger: { trigger: section, start: 'top bottom', end: 'center center', scrub: true } })
      // Desktop: the logo sits behind the frosted form card, ringed by the particle constellation.
      .to(scene.state, { converge: 1, glow: 1, groupX: desktop ? 3.3 : 0, groupY: desktop ? -0.2 : 3, groupScale: desktop ? 0.8 : 0.6, speed: 0.2, turn: Math.PI * 4 }, 0);
    gsap.to(scene.state, {
      converge: 0,
      glow: 0,
      scrollTrigger: { trigger: '.faq', start: 'top 70%', end: 'bottom top', scrub: true },
    });
  });
};

/** Dim the 3D scene behind text-heavy sections so copy stays readable. */
const sceneDimmer = () => {
  const canvas = $<HTMLCanvasElement>('#scene');
  if (!canvas) return;
  // Track which dimmed sections are on screen and apply the dimmest; handovers between
  // neighbouring sections can fire in either order, so never act on a single toggle alone.
  const active = new Map<string, number>();
  const apply = () => {
    const opacity = active.size ? Math.min(...active.values()) : 1;
    gsap.to(canvas, { opacity, duration: 0.6, overwrite: true });
  };
  ([
    ['.manifesto', 0.55],
    ['.focus', 0.35],
    ['.loop', 0.3],
    ['.features', 0.28],
    ['.partner', 0.3],
    ['.care', 0.28],
    ['.live', 0.4],
    ['.centres', 0.35],
    ['.promises', 0.4],
    ['.faq', 0.55],
    ['.footer', 0.3],
  ] as const).forEach(
    ([sel, opacity]) =>
      ScrollTrigger.create({
        trigger: sel,
        start: 'top 60%',
        end: 'bottom 40%',
        onToggle: (self) => {
          if (self.isActive) active.set(sel, opacity);
          else active.delete(sel);
          apply();
        },
      }),
  );
};

const footerWord = () => {
  const word = $('.footer-word');
  if (!word) return;
  const split = SplitText.create(word, { type: 'chars', mask: 'chars' });
  gsap.from(split.chars, {
    yPercent: 100,
    stagger: 0.05,
    ease: 'expo.out',
    scrollTrigger: { trigger: '.footer', start: 'top 85%', end: 'bottom bottom', scrub: 1 },
  });
};

const progressBar = () => {
  gsap.to('.progress span', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
};

// ---------- Pointer extras (mouse only) ----------

const pointerFx = (scene: SargowScene | undefined) => {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.documentElement.classList.add('has-cursor');
  const dotX = gsap.quickTo('.cursor-dot', 'x', { duration: 0.1 });
  const dotY = gsap.quickTo('.cursor-dot', 'y', { duration: 0.1 });
  const ringX = gsap.quickTo('.cursor-ring', 'x', { duration: 0.45, ease: 'power3' });
  const ringY = gsap.quickTo('.cursor-ring', 'y', { duration: 0.45, ease: 'power3' });
  window.addEventListener('pointermove', (e) => {
    dotX(e.clientX);
    dotY(e.clientY);
    ringX(e.clientX);
    ringY(e.clientY);
    scene?.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
  });
  document.addEventListener('pointerover', (e) => {
    const hit = (e.target as HTMLElement).closest('a, button, summary, select, input, label, [data-tilt]');
    document.documentElement.classList.toggle('cursor-hover', Boolean(hit));
  });

  $$('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * 0.3);
      y((e.clientY - r.top - r.height / 2) * 0.4);
    });
    el.addEventListener('pointerleave', () => {
      x(0);
      y(0);
    });
  });

  $$('[data-tilt]').forEach((card) => {
    const rx = gsap.quickTo(card, 'rotateX', { duration: 0.5, ease: 'power3' });
    const ry = gsap.quickTo(card, 'rotateY', { duration: 0.5, ease: 'power3' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      ry((px - 0.5) * 16);
      rx((0.5 - py) * 14);
      card.style.setProperty('--gx', `${px * 100}%`);
      card.style.setProperty('--gy', `${py * 100}%`);
    });
    card.addEventListener('pointerleave', () => {
      rx(0);
      ry(0);
    });
  });
};

// ---------- Entry ----------

/** Sets up every scroll animation; returns the paused hero entrance for the intro to start. */
export const initMotion = (scene: SargowScene | undefined, strongDevice: boolean): gsap.core.Timeline => {
  // Phone address bars resizing the viewport must not re-measure (and jump) every scroll.
  ScrollTrigger.config({ ignoreMobileResize: true, limitCallbacks: true });
  // Smoothed (transform) scrolling only on strong desktops with a mouse. Everywhere else the
  // browser's own scrolling runs on the compositor and stays smooth even when JS is busy.
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (mouse && strongDevice) {
    smoother = ScrollSmoother.create({
      wrapper: '#smooth-wrapper',
      content: '#smooth-content',
      smooth: 0.9,
      smoothTouch: false,
      effects: false,
    });
  }

  if (scene) {
    gsap.ticker.add((time, delta) => scene.tick(time, delta));
    window.addEventListener('resize', () => scene.resize());
    // Hero: the big star sits beside the headline (desktop) or above it (mobile).
    const mm = gsap.matchMedia();
    mm.add({ desktop: '(min-width: 900px)', mobile: '(max-width: 899px)' }, (ctx) => {
      const { desktop } = ctx.conditions as { desktop: boolean };
      gsap.set(scene.state, { groupX: desktop ? 4.1 : 0, groupY: desktop ? 0.2 : 2.6, groupScale: desktop ? 0.9 : 0.62, camZ: desktop ? 14 : 15 });
    });
    scene.state.assemble = 0;
  }

  const mm = gsap.matchMedia();
  const hero = heroIn();
  scrambleLabels();
  splitHeadings();
  manifesto();
  nameSection(scene, mm);
  journey(scene, mm);
  dailyLoop();
  marquee();
  cardReveals();
  joinSection(scene, mm);
  sceneDimmer();
  footerWord();
  progressBar();
  pointerFx(scene);

  // In-page links go through the smoother.
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    if (scrollToHash(a.getAttribute('href') ?? '')) e.preventDefault();
  });

  // Fonts change line breaks; re-measure once they're in.
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  return hero;
};
