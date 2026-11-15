import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Seeds run after the material-kind migration, so a seeded study material
 * without `kind` silently becomes a PDF. Every create must set it.
 */
describe('seed files set a material kind', () => {
  it.each(['seed.ts', 'seed-content.ts'])('%s', (file) => {
    const src = readFileSync(join(__dirname, '../../../prisma', file), 'utf8');
    const creates = src
      .split('studyMaterial.upsert(')
      .slice(1)
      .map((chunk) =>
        chunk.slice(chunk.indexOf('create:'), chunk.indexOf('});')),
      );
    expect(creates.length).toBeGreaterThan(0);
    for (const block of creates) expect(block).toMatch(/\bkind:\s*'[A-Z_]+'/);
  });
});
