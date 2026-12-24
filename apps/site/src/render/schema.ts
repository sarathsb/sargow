import type { Content, Lang, PageId } from '../content/types';
import { CHECKED, EMAIL, LAUNCH, SITE, WEB_APP, pathFor, type Settings } from './config';

const org = `${SITE}/#organization`;
const app = `${SITE}/#app`;

/**
 * Plain descriptions of what is on the page. No ratings, user counts or awards: there are none to report.
 * FAQ markup is left out on purpose: Google dropped FAQ results in May 2026, and the visible text does the work.
 */
export function schema(page: PageId, lang: Lang, content: Content, settings: Settings) {
  const url = SITE + pathFor(page, lang);
  const meta = page === 'home' ? content.home.meta : content.pages[page].meta;
  const graph: object[] = [
    { '@type': 'Organization', '@id': org, name: 'Sargow', alternateName: 'സർഗോ', url: `${SITE}/`, logo: `${SITE}/brand/icon-512.png`, slogan: 'Where Minds Grow Bright',
      description: 'Sargow is a learning app for Kerala, in Malayalam and English, connecting students, parents, tuition teachers and tuition centres.',
      email: EMAIL, areaServed: { '@type': 'State', name: 'Kerala', containedInPlace: { '@type': 'Country', name: 'India' } },
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: EMAIL, availableLanguage: ['ml', 'en'] },
      ...(settings.social.length ? { sameAs: settings.social } : {}) },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Sargow', alternateName: 'സർഗോ', url: `${SITE}/`, inLanguage: ['en', 'ml'], publisher: { '@id': org } },
    { '@type': page === 'about' ? 'AboutPage' : 'WebPage', '@id': `${url}#page`, url, name: meta.title, description: meta.description, inLanguage: lang,
      isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': page === 'about' ? org : app }, dateModified: CHECKED,
      primaryImageOfPage: `${SITE}/brand/og-${lang}.png` },
  ];
  if (page === 'home' || page === 'about') graph.push({
    '@type': 'MobileApplication', '@id': app, name: 'Sargow', url: settings.playUrl ?? WEB_APP, operatingSystem: 'Android 7.0 or newer', applicationCategory: 'EducationalApplication',
    inLanguage: ['ml', 'en'], datePublished: LAUNCH, isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' }, publisher: { '@id': org },
    ...(settings.playUrl ? { installUrl: settings.playUrl } : {}),
    featureList: content.home.chapters.flatMap((chapter) => chapter.items.map(([name]) => name)),
  });
  if (page !== 'home') graph.push({
    '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: content.common.home, item: SITE + pathFor('home', lang) },
      { '@type': 'ListItem', position: 2, name: content.pages[page].nav, item: url },
    ],
  });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
