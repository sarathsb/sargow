import { ENTITIES } from './data-definitions';
import { localized } from './data-entities';

describe('CSV data definitions', () => {
  it('has a sample row as wide as the header for every importable type', () => {
    for (const e of ENTITIES.filter((x) => x.importRow))
      expect({ key: e.key, cells: e.sample.length }).toEqual({
        key: e.key,
        cells: e.columns.length,
      });
  });

  it('keeps every header unique, in lower case with no spaces', () => {
    for (const e of ENTITIES) {
      expect(new Set(e.columns).size).toBe(e.columns.length);
      for (const c of e.columns) expect(c).toMatch(/^[a-z_]+$/);
    }
  });

  it('only offers import with a permission to check', () => {
    for (const e of ENTITIES)
      expect(Boolean(e.importRow)).toBe(Boolean(e.importPermission));
  });

  it('builds localized text from language columns and skips empty ones', () => {
    expect(localized({ title_en: ' Hi ', title_ml: '', title_hi: 'नमस्ते' }, 'title')).toEqual({
      en: 'Hi',
      hi: 'नमस्ते',
    });
    expect(localized({}, 'title')).toBeUndefined();
  });

  it('rejects a coupon with a bad percent before saving anything', async () => {
    const coupons = ENTITIES.find((e) => e.key === 'coupons')!;
    const create = jest.fn();
    const ctx = { prisma: {}, actorId: 'a', create: { coupon: create } } as never;
    await expect(
      coupons.importRow!({ code: 'SAVE20', discount_type: 'PERCENT', discount_value: '150' }, ctx),
    ).rejects.toThrow('1 to 100');
    expect(create).not.toHaveBeenCalled();
  });
});
