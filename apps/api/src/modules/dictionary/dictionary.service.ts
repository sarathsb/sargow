import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

/** A fixed host; only a checked word is added to it. */
const BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const WORD = /^[a-z][a-z' -]{0,39}$/;
const KEEP = 500;
/** Many learners are children. Best effort: the source does not label everything. */
const UNSUITABLE = /\b(vulgar|offensive|derogatory|slur|obscene|sexual)\b/i;

export type Entry = {
  word: string;
  phonetic: string | null;
  meanings: Array<{
    partOfSpeech: string;
    definitions: Array<{ text: string; example: string | null }>;
    synonyms: string[];
  }>;
  source: string | null;
  license: string | null;
};

type Raw = {
  word?: string;
  phonetic?: string;
  meanings?: Array<{
    partOfSpeech?: string;
    synonyms?: string[];
    definitions?: Array<{ definition?: string; example?: string }>;
  }>;
  sourceUrls?: string[];
  license?: { name?: string };
};

export function toEntry(raw: Raw[]): Entry | null {
  const first = raw[0];
  if (!first?.word) return null;
  const meanings = raw
    .flatMap((r) => r.meanings ?? [])
    .map((m) => ({
      partOfSpeech: m.partOfSpeech ?? '',
      definitions: (m.definitions ?? [])
        .filter((d) => d.definition && !UNSUITABLE.test(d.definition))
        .slice(0, 4)
        .map((d) => ({ text: d.definition!, example: d.example ?? null })),
      synonyms: (m.synonyms ?? []).slice(0, 8),
    }))
    .filter((m) => m.definitions.length)
    .slice(0, 6);
  if (!meanings.length) return null;
  return {
    word: first.word,
    phonetic: first.phonetic ?? null,
    meanings,
    source: first.sourceUrls?.[0] ?? null,
    license: first.license?.name ?? null,
  };
}

/** English meanings, asked by our server so the learner's device never is. */
@Injectable()
export class DictionaryService {
  private readonly cache = new Map<string, Entry>();

  async lookup(input: string): Promise<Entry> {
    const word = input.trim().toLowerCase();
    if (!WORD.test(word)) {
      throw new BadRequestException('Type one English word');
    }
    const cached = this.cache.get(word);
    if (cached) return cached;

    let entry: Entry | null;
    try {
      const res = await fetch(BASE + encodeURIComponent(word), {
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 404) entry = null;
      else if (!res.ok) throw new Error(`HTTP ${res.status}`);
      else entry = toEntry((await res.json()) as Raw[]);
    } catch {
      throw new BadGatewayException('The dictionary is not answering');
    }
    if (!entry) throw new NotFoundException('Word not found');

    // Oldest out first, so the cache cannot grow without limit.
    if (this.cache.size >= KEEP) {
      const [oldest] = this.cache.keys();
      this.cache.delete(oldest);
    }
    this.cache.set(word, entry);
    return entry;
  }
}
