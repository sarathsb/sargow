import {
  BadGatewayException,
  Injectable,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type TranslateTarget = 'ml' | 'hi';

/** MyMemory answers at most this many bytes per request. */
const CHUNK = 450;
/** Keeps one click from using up the free daily allowance on a huge note. */
const MAX_CHARS = 12000;

/**
 * Machine translation from English for staff to review and edit. Uses the free
 * MyMemory API (no key; an email in MYMEMORY_EMAIL raises the daily allowance).
 * HTML is kept: only the text between tags is sent.
 */
@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);

  constructor(private readonly config: ConfigService) {}

  /** Splits text into pieces under the request limit, at sentence ends where possible. */
  static chunks(text: string): string[] {
    const out: string[] = [];
    let rest = text;
    while (Buffer.byteLength(rest) > CHUNK) {
      // Characters, not bytes: shrink until the piece fits.
      let cut = Math.min(rest.length, CHUNK);
      while (Buffer.byteLength(rest.slice(0, cut)) > CHUNK) cut -= 10;
      const window = rest.slice(0, cut);
      const at = Math.max(
        window.lastIndexOf('. '),
        window.lastIndexOf('? '),
        window.lastIndexOf('! '),
        window.lastIndexOf(' '),
      );
      const end = at > 40 ? at + 1 : cut;
      out.push(rest.slice(0, end));
      rest = rest.slice(end);
    }
    if (rest) out.push(rest);
    return out;
  }

  private async one(text: string, to: TranslateTarget): Promise<string> {
    const email = this.config.get<string>('MYMEMORY_EMAIL');
    const url = new URL('https://api.mymemory.translated.net/get');
    url.searchParams.set('q', text);
    url.searchParams.set('langpair', `en|${to}`);
    if (email) url.searchParams.set('de', email);
    let res: Response;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    } catch (err) {
      this.logger.warn(`Translation request failed: ${(err as Error).name}`);
      throw new BadGatewayException('The translation service did not answer');
    }
    const body = (await res.json().catch(() => null)) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    } | null;
    const status = Number(body?.responseStatus ?? res.status);
    const translated = body?.responseData?.translatedText;
    if (status === 429 || /MYMEMORY WARNING/i.test(translated ?? ''))
      throw new BadGatewayException(
        'The free translation allowance for today is used up. Try again tomorrow, or type the translation.',
      );
    if (status !== 200 || !translated)
      throw new BadGatewayException('The translation service refused this text');
    return translated;
  }

  /** Translates English text or HTML; tags and spacing around them are kept. */
  async translate(html: string, to: TranslateTarget): Promise<string> {
    const plainLength = html.replace(/<[^>]+>/g, '').length;
    if (plainLength > MAX_CHARS)
      throw new PayloadTooLargeException(
        `Too long to translate in one go (${MAX_CHARS} characters). Translate it in parts.`,
      );
    const parts = html.split(/(<[^>]+>)/);
    const out: string[] = [];
    for (const part of parts) {
      if (part.startsWith('<') || !part.trim()) {
        out.push(part);
        continue;
      }
      const lead = part.match(/^\s*/)?.[0] ?? '';
      const trail = part.match(/\s*$/)?.[0] ?? '';
      const pieces: string[] = [];
      for (const c of TranslationService.chunks(part.trim()))
        pieces.push(await this.one(c, to));
      out.push(lead + pieces.join(' ') + trail);
    }
    return out.join('');
  }
}
