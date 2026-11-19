import { BadRequestException } from '@nestjs/common';

/**
 * Parses `sort=field:dir` against a whitelist. Unknown fields are rejected so
 * clients can't sort on columns we didn't index or don't want to expose.
 */
export function parseSort<F extends string>(
  sort: string | undefined,
  allowed: readonly F[],
  fallback: { field: F; dir: 'asc' | 'desc' },
): { field: F; dir: 'asc' | 'desc' } {
  if (!sort) return fallback;
  const [field, rawDir = 'asc'] = sort.split(':');
  const dir = rawDir.toLowerCase();
  if (!allowed.includes(field as F) || (dir !== 'asc' && dir !== 'desc')) {
    throw new BadRequestException(
      `sort must be one of ${allowed.join(', ')} with :asc or :desc`,
    );
  }
  return { field: field as F, dir };
}
