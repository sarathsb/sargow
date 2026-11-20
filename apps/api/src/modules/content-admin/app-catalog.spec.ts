import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ForbiddenException } from '@nestjs/common';
import { APP_CATALOG, catalogClasses } from './app-catalog';
import { AppCatalogService } from './app-catalog.service';

const DART = join(__dirname, '../../../../mobile/lib/core/catalog/education_catalog.dart');

/** Track slugs the Dart catalog builds (helpers expanded by hand). */
function dartSlugs(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/_kerala\('([a-z0-9]+)'/g)) out.push(`ker-scert-${m[1]}`);
  for (const m of src.matchAll(/for \(final n in \[([\d, ]+)\]\) _kerala/g)) {
    for (const n of m[1].split(',').map((x) => x.trim())) out.push(`ker-scert-${n}`);
  }
  for (const m of src.matchAll(/_hse\('(\d)', '([a-z]+)'/g)) out.push(`ker-hse-${m[1]}-${m[2]}`);
  for (const m of src.matchAll(/TrackRef\('([a-z0-9-]+)'/g)) out.push(m[1]);
  return out.filter((s) => s !== 'ker-scert-$n' && !s.includes('$')).sort();
}

describe('app class catalog', () => {
  it('matches the mobile app catalog', () => {
    const fromApp = dartSlugs(readFileSync(DART, 'utf8'));
    const fromApi = APP_CATALOG.flatMap((l) => l.tracks.map((t) => t.base)).sort();
    expect(fromApi).toEqual(fromApp);
  });

  it('expands Kerala school classes into English and Malayalam medium', () => {
    const slugs = catalogClasses().map((c) => c.slug);
    expect(slugs).toEqual(expect.arrayContaining(['ker-scert-lkg-en', 'ker-scert-lkg-ml', 'ker-scert-4-en', 'ker-hse-2-science-ml', 'ug-bcom']));
    expect(slugs).not.toContain('ug-bcom-en');
  });

  it('creates only missing classes, as drafts', async () => {
    const create = jest.fn();
    const prisma = { exam: { findMany: jest.fn().mockResolvedValue([{ slug: 'ker-scert-lkg-en' }]), create } };
    const svc = new AppCatalogService(prisma as never, { log: jest.fn() } as never);
    const res = await svc.create(['ker-scert-lkg-en', 'ker-scert-lkg-ml'], { id: 'a', roles: ['SUPER_ADMIN'] });
    expect(res).toEqual({ created: 1, skipped: 1 });
    expect(create.mock.calls[0][0].data).toEqual(expect.objectContaining({ slug: 'ker-scert-lkg-ml', level: 'KG', status: 'DRAFT' }));
  });

  it('refuses slugs the app does not know, and callers without permission', async () => {
    const svc = new AppCatalogService({ exam: { findMany: jest.fn().mockResolvedValue([]) } } as never, {} as never);
    await expect(svc.create(['random'], { id: 'a', roles: ['SUPER_ADMIN'] })).rejects.toThrow(/Not app classes/);
    await expect(svc.status({ id: 'b', permissions: [] })).rejects.toThrow(ForbiddenException);
  });
});
