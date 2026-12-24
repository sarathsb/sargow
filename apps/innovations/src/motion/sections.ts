import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { DURATION, EASE, MOTION_OK } from './tokens';

gsap.registerPlugin(ScrollTrigger, SplitText);

const revealHeadings = (scope: gsap.Context) => {
  const heads = gsap.utils.toArray<HTMLElement>('[data-split]');
  const run = () => {
    heads.forEach((el) => {
      const split = SplitText.create(el, { type: 'lines', mask: 'lines' });
      gsap.from(split.lines, {
        yPercent: 110,
        duration: DURATION,
        ease: EASE,
        stagger: 0.1,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        onComplete: () => split.revert(),
      });
    });
    ScrollTrigger.refresh();
  };
  document.fonts.ready.then(() => scope.add(run));
};

const countUp = () => {
  gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const suffix = el.dataset.suffix ?? '';
    const state = { v: 0 };
    el.textContent = `0${suffix}`;
    gsap.to(state, {
      v: end,
      duration: 1.8,
      ease: 'power3.out',
      snap: { v: 1 },
      onUpdate: () => {
        el.textContent = `${state.v.toLocaleString('en-IN')}${suffix}`;
      },
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });
};

const growBars = () => {
  gsap.from('.bar-row__fill', {
    scaleX: 0,
    duration: 1.2,
    ease: 'power3.out',
    stagger: 0.14,
    scrollTrigger: { trigger: '[data-chart]', start: 'top 75%', once: true },
  });
};

const lightServices = () => {
  gsap.utils.toArray<HTMLElement>('.svc').forEach((row) => {
    ScrollTrigger.create({
      trigger: row,
      start: 'top 62%',
      end: 'bottom 62%',
      toggleClass: { targets: row, className: 'is-active' },
    });
  });
};

const runSteps = () => {
  const list = document.querySelector<HTMLElement>('#steps');
  if (!list) return;

  ScrollTrigger.create({
    trigger: list,
    start: 'top 62%',
    end: 'bottom 62%',
    scrub: true,
    onUpdate: (self) => list.style.setProperty('--p', self.progress.toFixed(3)),
  });

  gsap.utils.toArray<HTMLElement>('.step').forEach((step) => {
    ScrollTrigger.create({
      trigger: step,
      start: 'top 66%',
      onEnter: () => step.classList.add('is-active'),
      onLeaveBack: () => step.classList.remove('is-active'),
    });
  });
};

const header = () => {
  const bar = document.querySelector<HTMLElement>('.bar');
  const nav = document.querySelector<HTMLElement>('#nav');
  if (!bar) return;

  gsap.to('#progress', {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: { start: 0, end: 'max', scrub: true },
  });

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      bar.classList.toggle('is-stuck', y > 8);
      const menuOpen = nav?.classList.contains('is-open');
      bar.classList.toggle('is-hidden', self.direction === 1 && y > 480 && !menuOpen);
    },
  });
};

export const initSections = () => {
  const mm = gsap.matchMedia();

  mm.add(MOTION_OK, () => {
    const scope = gsap.context(() => {});
    revealHeadings(scope);
    countUp();
    growBars();
    lightServices();
    runSteps();
    header();
    return () => scope.revert();
  });

  // Reduced motion: no travel, but the header still gets its border and the menu keeps working.
  mm.add('(prefers-reduced-motion: reduce)', () => {
    ScrollTrigger.create({
      start: 8,
      end: 'max',
      onToggle: (self) => document.querySelector('.bar')?.classList.toggle('is-stuck', self.isActive),
    });
  });
};
