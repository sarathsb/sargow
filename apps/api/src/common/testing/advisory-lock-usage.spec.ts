import { readdirSync, readFileSync, statSync } from 'fs';
import { join, sep } from 'path';

/**
 * pg_advisory_xact_lock returns void. Prisma's $queryRaw cannot deserialise a
 * void column ("Failed to deserialize column of type 'void'"), so every lock
 * must go through $executeRaw. Fakes in unit specs do not catch this; found on
 * a real Postgres during the daily-loop smoke test.
 */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('advisory locks', () => {
  it('are taken with $executeRaw, never $queryRaw', () => {
    const offenders = sourceFiles(join(__dirname, '..', '..'))
      .filter((file) =>
        /\$queryRaw`[^`]*pg_advisory/.test(readFileSync(file, 'utf8')),
      )
      .map((file) => file.split(sep).join('/').split('/src/')[1]);
    expect(offenders).toEqual([]);
  });
});
