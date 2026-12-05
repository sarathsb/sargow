import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.module';

/** A burst of starts queues for pool connections; the 2 s default is too tight. */
const START_TX = { maxWait: 10_000, timeout: 10_000 };

/**
 * Creates an in-progress attempt unless one already exists. The lock makes
 * parallel starts (double tap, client retry) queue instead of each creating one.
 * `created` is false when another request got there first: resume that attempt.
 */
export function createAttemptOnce(
  prisma: PrismaService,
  lockKey: string,
  inProgress: Prisma.AttemptWhereInput,
  data: Prisma.AttemptUncheckedCreateInput,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
    const existing = await tx.attempt.findFirst({ where: inProgress });
    if (existing) return { attempt: existing, created: false };
    return { attempt: await tx.attempt.create({ data }), created: true };
  }, START_TX);
}
