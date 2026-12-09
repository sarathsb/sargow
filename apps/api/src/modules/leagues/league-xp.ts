import { LeagueTier } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.module';
import { GROUP_SIZE, weekStartOf } from './leagues';

type Db = Pick<
  PrismaService,
  '$transaction' | 'leagueEntry' | 'userLeague' | 'user'
>;

/**
 * Adds XP to the learner's league week, joining them to a group of up to 30 at
 * their current tier on the first XP of the week. Call it after the XP is
 * awarded; a failure here must never fail the quiz, so callers catch.
 */
export async function recordLeagueXp(
  prisma: Db,
  userId: string,
  gain: number,
  now = new Date(),
) {
  if (!(gain > 0)) return;
  const weekStart = weekStartOf(now);
  const bumped = await prisma.leagueEntry.updateMany({
    where: { weekStart, userId },
    data: { xp: { increment: gain } },
  });
  if (bumped.count > 0) return;
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { leaderboardHidden: true, isActive: true, bannedAt: true },
    });
    // Staff-hidden and banned learners stay out of the leagues.
    if (!user || user.leaderboardHidden || !user.isActive || user.bannedAt) {
      return;
    }
    const league = await tx.userLeague.findUnique({ where: { userId } });
    const tier = league?.tier ?? LeagueTier.BRONZE;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`league:${weekStart.toISOString()}:${tier}`}))`;
    const again = await tx.leagueEntry.updateMany({
      where: { weekStart, userId },
      data: { xp: { increment: gain } },
    });
    if (again.count > 0) return;
    const [last] = await tx.leagueEntry.groupBy({
      by: ['groupNo'],
      where: { weekStart, tier },
      _count: { _all: true },
      orderBy: { groupNo: 'desc' },
      take: 1,
    });
    const groupNo = !last
      ? 1
      : last._count._all < GROUP_SIZE
        ? last.groupNo
        : last.groupNo + 1;
    await tx.leagueEntry.create({
      data: { weekStart, tier, groupNo, userId, xp: gain },
    });
  });
}
