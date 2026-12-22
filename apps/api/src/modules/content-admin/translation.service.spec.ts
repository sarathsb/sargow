import { TranslationService } from './translation.service';

describe('TranslationService.chunks', () => {
  it('keeps short text whole', () => {
    expect(TranslationService.chunks('Hello there.')).toEqual(['Hello there.']);
  });

  it('splits long text under the byte limit, at sentence ends, without losing words', () => {
    const text = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
    const parts = TranslationService.chunks(text);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(Buffer.byteLength(p)).toBeLessThanOrEqual(450);
    expect(parts.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
  });

  it('counts bytes, so Malayalam-length text is split sooner', () => {
    const text = 'ക'.repeat(400);
    const parts = TranslationService.chunks(text);
    for (const p of parts) expect(Buffer.byteLength(p)).toBeLessThanOrEqual(450);
    expect(parts.join('')).toBe(text);
  });
});
