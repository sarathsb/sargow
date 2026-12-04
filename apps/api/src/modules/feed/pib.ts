/** Press Information Bureau, national releases in English. A fixed address: nothing user-supplied is fetched. */
export const PIB_FEED_URL =
  'https://pib.gov.in/RssMain.aspx?ModId=6&reg=3&lang=1';

export type PibItem = { title: string; url: string };

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

const decode = (s: string) =>
  s
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (whole, code: string) => {
      if (!code.startsWith('#')) return ENTITIES[code] ?? whole;
      const hex = code[1] === 'x' || code[1] === 'X';
      const n = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    })
    .trim();

const tag = (block: string, name: string) =>
  decode(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block)?.[1] ?? '');

/** Headline and link of each release. Links off pib.gov.in are dropped. */
export function parsePibFeed(xml: string): PibItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map(([, block]) => ({
      title: tag(block, 'title').slice(0, 300),
      url: tag(block, 'link'),
    }))
    .filter(
      (i) =>
        i.title &&
        // The English feed sometimes carries Hindi releases.
        !/[ऀ-ॿ]/.test(i.title) &&
        /^https:\/\/(www\.)?pib\.gov\.in\//.test(i.url),
    );
}
