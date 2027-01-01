import type { Motif } from '../render/line';

export type Lang = 'en' | 'ml';
export type PageId = 'home' | 'how' | 'sslc' | 'psc' | 'parents' | 'teachers' | 'about';
export interface Qa { q: string; a: string }
export interface Meta { title: string; description: string }
/** One headed answer on an inner page. The heading is a question people ask; `text[0]` answers it by itself. */
export interface Block {
  heading: string;
  text: string[];
  list?: [string, string][];
  table?: [string, string][];
  source?: { label: string; links: [string, string][] };
}
export interface Page { meta: Meta; nav: string; h1: string; lede: string; status?: string; blocks: Block[]; faq: Qa[] }
export interface Concept { id: 'chapters' | 'plan' | 'answers' | 'mistakes' | 'remember' | 'streak' | 'together'; nav: string; title: string; text: string[]; more: string[] }
/** The full explanation on /how-it-works/: one idea at a time, each with its own picture. */
export interface How {
  onPage: string; more: string; concepts: Concept[];
  figures: {
    example: string; answer: string;
    chapter: { path: string[]; parts: string[] };
    plan: { days: string[]; study: string; revise: string; rest: string; exam: string };
    mistakes: { stages: string[]; ask: string; right: string; wrong: string; again: string; after: string[]; back: string };
    garden: [string, string][];
    streak: { day: string; shield: string };
    people: { you: string; parent: string; teacher: string; yes: string; no: string; rows: [string, boolean, boolean, boolean][] };
  };
}
/** One sample chapter, opened. Each part is shown the way it looks in use. */
export interface Desk {
  title: string; lede: string; path: string[]; choose: string; note: string;
  notes: { tab: string; line: string; points: string[] };
  video: { tab: string; line: string; object: string; image: string; caption: string };
  pdf: { tab: string; line: string; heading: string };
  quiz: { tab: string; line: string; q: string; options: string[]; answer: number; why: string };
  previous: { tab: string; line: string; q: string; marks: string };
  written: { tab: string; line: string; steps: [string, string][]; total: string };
  card: { tab: string; line: string; front: string; back: string; flip: string };
}
export interface Content {
  common: {
    skip: string; menu: string; pages: string; classes: string; home: string; langName: string; langLabel: string; start: string; begin: string; open: string; play: string; web: string;
    faq: string; updated: string; source: string; footerLine: string; adsLine: string; privacy: string; deletion: string; contact: string; follow: string;
  };
  home: {
    meta: Meta; h1: string; h1Sub: string; lede: string; facts: string[]; seeHow: string;
    desk: Desk; cost: { title: string; lede: string; rows: { page: 'sslc' | 'parents' | 'teachers'; who: string; price: string; text: string }[] };
    doorsTitle: string; doors: { page: 'sslc' | 'psc' | 'parents' | 'teachers'; art: Motif; title: string; text: string }[];
    ideaTitle: string; ideaLede: string; ideaLink: string; idea: { art: Motif; title: string; text: string }[];
    whyTitle: string; whyLede: string; why: { title: string; text: string }[];
    appTitle: string; appLede: string; screens: { image: string; title: string; text: string }[];
    levelsTitle: string; levelsLede: string; open: string; soon: string; levels: { code: string; art: Motif; name: string; text: string }[];
    dayTitle: string; dayLede: string; steps: { time: string; title: string; text: string }[];
    sheetTitle: string; sheetLede: string; questions: { q: string; options: string[]; answer: number; why: string }[]; answerLabel: string; right: string; wrong: string; score: string; sheetEnd: string; sheetCta: string;
    insideTitle: string; insideLede: string; chapters: { title: string; items: [string, string][] }[];
    name: string; nameLink: string;
    parentTitle: string; parentText: string[]; parentLink: string; card: { title: string; rows: [string, string][]; week: string; days: string[]; note: string };
    teacherTitle: string; teacherText: string[]; teacherLink: string; register: { title: string; rows: [string, string, '' | 'done' | 'stuck'][]; note: string };
    form: {
      title: string; lede: string; name: string; contact: string; contactHint: string; role: string; choose: string; roles: [string, string][]; consent: string;
      submit: string; sending: string; done: string; closed: string; question: string;
      errors: Record<'name' | 'contact' | 'role' | 'consent' | 'network' | 'rate_limited' | 'invalid' | 'server', string>;
    };
    faq: Qa[]; endTitle: string; endText: string;
  };
  how: How;
  pages: Record<Exclude<PageId, 'home'>, Page>;
}
