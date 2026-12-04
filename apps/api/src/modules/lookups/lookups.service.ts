import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

const AGENT = { 'User-Agent': 'SargowStudyTools/1.0' };
const KEEP = 500;
const HOUR = 3_600_000;
const COMPOUND = /^[a-z0-9][a-z0-9 ,()'-]{1,79}$/i;
/** Many learners are children. Best effort on a general history feed. */
const GRIM =
  /\b(massacre|killed|killing|murder|bomb|shooting|execut|assassinat|rape|suicide|genocide|attack)/i;

/**
 * Free reference sources, asked by our server so a learner's device never is.
 * Every address is fixed here; only checked search text is added.
 */
@Injectable()
export class LookupsService {
  private readonly cache = new Map<string, { at: number; value: unknown }>();

  private async cached<T>(
    key: string,
    ttl: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value as T;
    const value = await load();
    if (this.cache.size >= KEEP) {
      const [oldest] = this.cache.keys();
      this.cache.delete(oldest);
    }
    this.cache.set(key, { at: Date.now(), value });
    return value;
  }

  /** Parsed JSON, or null for a 404. */
  private async json<T>(url: string): Promise<T | null> {
    try {
      const res = await fetch(url, {
        headers: AGENT,
        // Under the app's 20 s wait; some sources take 10 s to answer.
        signal: AbortSignal.timeout(18_000),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch {
      throw new BadGatewayException('The source is not answering');
    }
  }

  onThisDay(now = new Date()) {
    // India's date, not the server's.
    const india = new Date(now.getTime() + 5.5 * HOUR).toISOString();
    const [month, day] = [india.slice(5, 7), india.slice(8, 10)];
    return this.cached(`day:${month}${day}`, 12 * HOUR, async () => {
      const data = await this.json<{
        selected?: Array<{ year?: number; text?: string }>;
      }>(
        `https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/selected/${month}/${day}`,
      );
      return (data?.selected ?? [])
        .filter((e) => e.year && e.text && !GRIM.test(e.text))
        .slice(0, 12)
        .map((e) => ({ year: e.year!, text: e.text! }));
    });
  }

  compound(input: string) {
    const name = input.trim().toLowerCase();
    if (!COMPOUND.test(name)) {
      throw new BadRequestException('Type a compound name');
    }
    return this.cached(`compound:${name}`, 24 * HOUR, async () => {
      const data = await this.json<{
        PropertyTable?: {
          Properties?: Array<{
            MolecularFormula?: string;
            MolecularWeight?: string;
            IUPACName?: string;
          }>;
        };
      }>(
        `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`,
      );
      const found = data?.PropertyTable?.Properties?.[0];
      if (!found?.MolecularFormula) {
        throw new NotFoundException('Compound not found');
      }
      return {
        formula: found.MolecularFormula,
        weight: found.MolecularWeight ?? null,
        iupacName: found.IUPACName ?? null,
      };
    });
  }

  books(input: string) {
    const q = input.trim().toLowerCase();
    return this.cached(`books:${q}`, 24 * HOUR, async () => {
      const data = await this.json<{
        docs?: Array<{
          title?: string;
          author_name?: string[];
          first_publish_year?: number;
        }>;
      }>(
        `https://openlibrary.org/search.json?limit=15&fields=title,author_name,first_publish_year&q=${encodeURIComponent(q)}`,
      );
      return (data?.docs ?? [])
        .filter((d) => d.title)
        .map((d) => ({
          title: d.title!,
          author: d.author_name?.[0] ?? null,
          year: d.first_publish_year ?? null,
        }));
    });
  }

  /** Today's NASA picture, or null when it is a video or someone's copyright. */
  sciencePicture() {
    return this.cached('picture', 6 * HOUR, async () => {
      // NASA's shared key allows only a few calls a day; set your own.
      const key = process.env.NASA_API_KEY || 'DEMO_KEY';
      const data = await this.json<{
        media_type?: string;
        copyright?: string;
        title?: string;
        explanation?: string;
        url?: string;
      }>(
        `https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(key)}`,
      );
      if (
        !data?.url?.startsWith('https://') ||
        data.media_type !== 'image' ||
        data.copyright
      ) {
        return null;
      }
      return {
        title: data.title ?? '',
        explanation: data.explanation ?? '',
        imageUrl: data.url,
      };
    });
  }
}
