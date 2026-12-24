import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { DURATION, EASE, MOTION_OK } from './tokens';

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, MotionPathPlugin);

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Little cyan packets travel along the links: requests going through the system. */
const buildPackets = (): gsap.core.Timeline[] => {
  const layer = document.querySelector<SVGGElement>('.map__packets');
  const links = gsap.utils.toArray<SVGPathElement>('.map__links path');
  if (!layer) return [];

  return links.map((path, i) => {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('r', '4.5');
    dot.setAttribute('class', 'packet');
    dot.setAttribute('cx', '0');
    dot.setAttribute('cy', '0');
    layer.appendChild(dot);

    const travel = 1.8 + (i % 4) * 0.35;
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.9 + (i % 3) * 0.7, delay: 2.4 + i * 0.28, paused: true });
    tl.set(dot, { opacity: 0 })
      .to(dot, { motionPath: { path, align: path, alignOrigin: [0.5, 0.5] }, duration: travel, ease: 'none' }, 0)
      .to(dot, { opacity: 1, duration: travel * 0.15 }, 0)
      .to(dot, { opacity: 0, duration: travel * 0.15 }, travel * 0.85);
    return tl;
  });
};

export const initHero = () => {
  const mm = gsap.matchMedia();

  mm.add(MOTION_OK, () => {
    const scope = gsap.context(() => {});
    const title = document.querySelector<HTMLElement>('.hero__title');
    const fades = gsap.utils.toArray<HTMLElement>('[data-hero="fade"]');
    const nodes = gsap.utils.toArray<SVGGElement>('.map__nodes .node');
    const links = gsap.utils.toArray<SVGPathElement>('.map__links path');
    const heads = gsap.utils.toArray<SVGTextElement>('.map__heads text');
    const map = document.querySelector<HTMLElement>('.hero__map');
    let split: SplitText | undefined;
    let packets: gsap.core.Timeline[] = [];

    gsap.set([nodes, heads], { opacity: 0 });
    gsap.set(links, { drawSVG: '0%' });
    gsap.set(map, { opacity: 0, y: 24 });

    const play = () => {
      const tl = gsap.timeline({ defaults: { ease: EASE } });

      if (title) {
        split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'hero-line' });
        gsap.set(title, { visibility: 'visible' });
        tl.from(split.lines, { yPercent: 115, duration: DURATION + 0.2, stagger: 0.12 }, 0);
      }
      tl.to(fades, { opacity: 1, y: 0, duration: DURATION, stagger: 0.12 }, 0.55);
      tl.to(map, { opacity: 1, y: 0, duration: DURATION }, 0.3);
      tl.to(heads, { opacity: 1, duration: 0.5, stagger: 0.08 }, 0.7);
      tl.to(nodes, { opacity: 1, duration: 0.5, stagger: 0.07, ease: 'power2.out' }, 0.8);
      tl.to(links, { drawSVG: '100%', duration: 0.9, stagger: 0.07, ease: 'power2.inOut' }, 1.15);
      tl.add(() => split?.revert(), '>');

      packets = buildPackets();
      ScrollTrigger.create({
        trigger: '.hero',
        start: 'top bottom',
        end: 'bottom top',
        onToggle: (self) => packets.forEach((p) => (self.isActive ? p.play() : p.pause())),
      });

      gsap.to(map, {
        yPercent: -5,
        ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 },
      });
    };

    gsap.set(fades, { y: 18 });
    document.fonts.ready.then(() => scope.add(play));

    return () => {
      scope.revert();
      split?.revert();
      packets.forEach((p) => p.kill());
      document.querySelectorAll('.packet').forEach((n) => n.remove());
      gsap.set(title, { clearProps: 'visibility' });
    };
  });
};
