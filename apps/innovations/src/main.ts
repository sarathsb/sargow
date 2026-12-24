import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { initHero } from './motion/hero';
import { initSections } from './motion/sections';
import { initFaq, initForm, initMenu } from './ui';

gsap.registerPlugin(ScrollTrigger);
document.documentElement.classList.add('js');

initMenu();
initFaq();
initForm();
initHero();
initSections();

// Fonts and late layout move trigger positions: measure once more when everything has settled.
window.addEventListener('load', () => ScrollTrigger.refresh());
