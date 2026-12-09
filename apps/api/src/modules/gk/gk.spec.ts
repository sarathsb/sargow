import { NotFoundException } from '@nestjs/common';
import { istDayNumber, pickFactIndex } from './gk';
import { GkService } from './gk.service';

describe('fact of the day', () => {
  it('is none without facts and stays within range', () => {
    expect(pickFactIndex(0)).toBe(-1);
    for (let d = 0; d < 40; d += 1) {
      const i = pickFactIndex(7, new Date(Date.UTC(2026, 11, 1 + d, 12)));
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(7);
    }
  });
  it('is the same all IST day and moves at IST midnight', () => {
    const morning = new Date('2026-12-09T00:30:00+05:30');
    const night = new Date('2026-12-09T23:59:00+05:30');
    const next = new Date('2026-12-10T00:01:00+05:30');
    expect(pickFactIndex(5, morning)).toBe(pickFactIndex(5, night));
    expect(istDayNumber(next)).toBe(istDayNumber(night) + 1);
    expect(pickFactIndex(5, next)).toBe((pickFactIndex(5, night) + 1) % 5);
  });
});

describe('GkService', () => {
  const make = (facts: any[]) => {
    const rows = [...facts];
    const prisma: any = {
      gkFact: {
        findMany: async () =>
          rows
            .filter((r) => r.status === 'PUBLISHED' && !r.deletedAt)
            .sort((a, b) => a.id.localeCompare(b.id)),
        findFirst: async ({ where }: any) =>
          rows.find((r) => r.id === where.id && !r.deletedAt) ?? null,
        createMany: async ({ data }: any) => {
          data.forEach((d: any, i: number) =>
            rows.push({ id: `n${i}`, status: 'DRAFT', ...d }),
          );
          return { count: data.length };
        },
        update: async ({ where, data }: any) =>
          Object.assign(
            rows.find((r) => r.id === where.id),
            data,
          ),
        updateMany: async ({ where, data }: any) => {
          const r = rows.find((x) => x.id === where.id && !x.deletedAt);
          if (!r) return { count: 0 };
          Object.assign(r, data);
          return { count: 1 };
        },
      },
    };
    return { svc: new GkService(prisma), rows };
  };

  it('returns null when nothing is published, and ignores drafts', async () => {
    const { svc } = make([{ id: 'a', status: 'DRAFT', text: { en: 'x' } }]);
    expect(await svc.today()).toBeNull();
  });
  it('serves only published facts', async () => {
    const { svc } = make([
      { id: 'a', status: 'DRAFT', text: { en: 'draft' } },
      { id: 'b', status: 'PUBLISHED', text: { en: 'live' }, category: 'India' },
    ]);
    expect((await svc.today())?.text).toEqual({ en: 'live' });
  });
  it('imports as drafts, or published when asked', async () => {
    const { svc, rows } = make([]);
    expect(
      await svc.import([
        { en: 'a', ml: 'അ' },
        { en: 'b', publish: true },
      ]),
    ).toEqual({ created: 2 });
    expect(rows[0]).toMatchObject({
      status: 'DRAFT',
      text: { en: 'a', ml: 'അ' },
    });
    expect(rows[1].status).toBe('PUBLISHED');
    expect(rows[1].publishedAt).toBeInstanceOf(Date);
  });
  it('edits keep the other language, publish and unpublish', async () => {
    const { svc, rows } = make([
      { id: 'a', status: 'DRAFT', text: { en: 'old', ml: 'പഴയ' } },
    ]);
    await svc.update('a', { en: 'new', publish: true });
    expect(rows[0]).toMatchObject({
      status: 'PUBLISHED',
      text: { en: 'new', ml: 'പഴയ' },
    });
    await svc.update('a', { publish: false });
    expect(rows[0]).toMatchObject({ status: 'DRAFT', publishedAt: null });
    await expect(svc.update('zzz', { en: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('removes softly and 404s twice', async () => {
    const { svc, rows } = make([
      { id: 'a', status: 'PUBLISHED', text: { en: 'x' } },
    ]);
    await svc.remove('a');
    expect(rows[0].deletedAt).toBeInstanceOf(Date);
    await expect(svc.remove('a')).rejects.toBeInstanceOf(NotFoundException);
    expect(await svc.today()).toBeNull();
  });
});
