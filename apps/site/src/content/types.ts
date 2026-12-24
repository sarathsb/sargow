import type { Motif } from '../render/line';

export type Lang = 'en' | 'ml';
export type PageId = 'home' | 'sslc' | 'psc' | 'parents' | 'teachers' | 'about';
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
export interface Content {
  common: {
    skip: string; menu: string; pages: string; classes: string; home: string; langName: string; langLabel: string; start: string; open: string; play: string; web: string;
    faq: string; updated: string; source: string; footerLine: string; adsLine: string; privacy: string; deletion: string; contact: string; follow: string;
  };
  home: {
    meta: Meta; h1: string; h1Sub: string; lede: string; seeApp: string;
    appTitle: string; appLede: string; screens: { image: string; title: string; text: string }[];
    levelsTitle: string; levelsLede: string; open: string; soon: string; levels: { code: string; art: Motif; name: string; text: string }[];
    dayTitle: string; dayLede: string; steps: { time: string; title: string; text: string }[];
        sheetTitle: string; sheetLede: string; questions: { q: string; options: string[]; answer: number; why: string }[]; answerLabel: string; right: string; wrong: string; score: string; sheetEnd: string; sheetCta: string;
    insideTitle: string; insideLede: string; chapters: { title: string; items: [string, string][] }[];
    name: string; nameLink: string;
    parentTitle: string; parentText: string[]; parentLink: string; card: { title: string; rows: [string, string][]; week: string; days: string[]; note: string };
    teacherTitle: string; teacherText: string[]; teacherLink: string; register: { title: string; rows: [string, string, '' | 'done' | 'stuck'][]; note: string };
    exams: { sslc: string; psc: string; sslcSoon: string; more: string };
    form: {
      title: string; lede: string; name: string; contact: string; contactHint: string; role: string; choose: string; roles: [string, string][]; consent: string;
      submit: string; sending: string; done: string; closed: string; question: string;
      errors: Record<'name' | 'contact' | 'role' | 'consent' | 'network' | 'rate_limited' | 'invalid' | 'server', string>;
    };
    faq: Qa[]; endTitle: string; endText: string;
  };
  pages: Record<Exclude<PageId, 'home'>, Page>;
}
