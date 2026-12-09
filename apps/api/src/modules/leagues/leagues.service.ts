import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LeagueOutcome, LeagueTier, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { issueCertificate } from '../certificates/certificates.service';
import {
  CHAMPION_MIN_GROUP,
  CHAMPION_MIN_XP,
} from '../certificates/certificates';
import { publicAvatar, publicName } from '../leaderboards/leaderboards.service';
import {
  DEMOTE_COUNT,
  MIN_XP_TO_PROMOTE,
  PROMOTE_COUNT,
  nextTier,
  rankEntries,
  settleGroup,
  weekEndsAt,
  weekStartOf,
  zoneSizes,
} from './leagues';

const NAME_SELECT = {
  displayName: true,
  preference: {
    select: { birthYear: true, leaderboardNickname: true, avatar: true },
  },
} satisfies Prisma.UserSelect;

/** Weekly leagues (bronze to diamond) built on the XP learners already earn. */
@Injectable()
export class LeaguesService {
  private readonly logger = new Logger(LeaguesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async mine(userId: string, now = new Date()) {
    const weekStart = weekStartOf(now);
    const [entry, league, last] = await Promise.all([
      this.prisma.leagueEntry.findUnique({
        where: { weekStart_userId: { weekStart, userId } },
      }),
      this.prisma.userLeague.findUnique({ where: { userId } }),
      this.prisma.leagueEntry.findFirst({
        where: { userId, settledAt: { not: null } },
        orderBy: { weekStart: 'desc' },
        select: { tier: true, outcome: true, xp: true, weekStart: true },
      }),
    ]);
    const base = {
      weekStart: weekStart.toISOString().slice(0, 10),
      endsAt: weekEndsAt(weekStart).toISOString(),
      promoteCount: PROMOTE_COUNT,
      demoteCount: DEMOTE_COUNT,
      minXpToPromote: MIN_XP_TO_PROMOTE,
      lastWeek: last
        ? {
            tier: last.tier,
            outcome: last.outcome,
            xp: last.xp,
            weekStart: last.weekStart.toISOString().slice(0, 10),
          }
        : null,
    };
    if (!entry) {
      return {
        ...base,
        tier: league?.tier ?? LeagueTier.BRONZE,
        joined: false,
        myXp: 0,
        myRank: null,
        groupSize: 0,
        up: 0,
        down: 0,
        standings: [],
      };
    }
    const rows = await this.prisma.leagueEntry.findMany({
      where: {
        weekStart,
        tier: entry.tier,
        groupNo: entry.groupNo,
        user: { leaderboardHidden: false, isActive: true, bannedAt: null },
      },
      select: { userId: true, xp: true, user: { select: NAME_SELECT } },
    });
    const ranked = rankEntries(rows);
    const zones = zoneSizes(ranked.length, entry.tier);
    const standings = ranked.map((r, i) => ({
      rank: i + 1,
      name: r.userId === userId ? 'You' : publicName(r.user),
      avatar: publicAvatar(r.user),
      xp: r.xp,
      me: r.userId === userId,
      zone:
        i < zones.up && r.xp >= MIN_XP_TO_PROMOTE
          ? 'PROMOTE'
          : i >= ranked.length - zones.down && i >= zones.up
            ? 'DEMOTE'
            : null,
    }));
    const mine = standings.find((s) => s.me);
    return {
      ...base,
      tier: entry.tier,
      joined: true,
      myXp: entry.xp,
      myRank: mine?.rank ?? null,
      groupSize: ranked.length,
      up: zones.up,
      down: zones.down,
      standings,
    };
  }

  /** Hourly and idempotent, so a restart after Monday midnight still settles last week. */
  @Cron('15 * * * *', { timeZone: 'Asia/Kolkata' })
  async cron() {
    if (process.env.LEAGUE_CRON_ENABLED === 'false') return;
    try {
      const { settled } = await this.settleDue();
      if (settled) this.logger.log(`Settled ${settled} league groups`);
    } catch (error) {
      this.logger.error(`League settle failed: ${(error as Error).message}`);
    }
  }

  /** Settles every finished week's groups that are not settled yet. */
  async settleDue(now = new Date()) {
    const current = weekStartOf(now);
    const groups = await this.prisma.leagueEntry.groupBy({
      by: ['weekStart', 'tier', 'groupNo'],
      where: { settledAt: null, weekStart: { lt: current } },
      orderBy: [{ weekStart: 'asc' }, { groupNo: 'asc' }],
      take: 200,
    });
    for (const g of groups) {
      await this.settleGroup(g.weekStart, g.tier, g.groupNo, now);
    }
    return { settled: groups.length };
  }

  private async settleGroup(
    weekStart: Date,
    tier: LeagueTier,
    groupNo: number,
    now: Date,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`league-settle:${weekStart.toISOString()}:${tier}:${groupNo}`}))`;
      const entries = await tx.leagueEntry.findMany({
        where: { weekStart, tier, groupNo, settledAt: null },
        select: {
          id: true,
          userId: true,
          xp: true,
          user: {
            select: { leaderboardHidden: true, isActive: true, bannedAt: true },
          },
        },
      });
      if (!entries.length) return;
      const eligible = entries.filter(
        (e) => !e.user.leaderboardHidden && e.user.isActive && !e.user.bannedAt,
      );
      const outcomes = settleGroup(eligible, tier);
      const ranked = rankEntries(eligible);
      const weekKey = weekStart.toISOString().slice(0, 10);
      for (const e of entries) {
        const outcome = outcomes.get(e.userId) ?? LeagueOutcome.STAYED;
        await tx.leagueEntry.update({
          where: { id: e.id },
          data: { outcome, settledAt: now },
        });
        const to = nextTier(tier, outcome);
        // Certificates are only for learners who counted in the contest.
        if (outcomes.has(e.userId)) {
          if (to === LeagueTier.DIAMOND) {
            await issueCertificate(tx, e.userId, 'LEAGUE_DIAMOND', 'DIAMOND');
          }
          if (
            ranked[0]?.userId === e.userId &&
            ranked.length >= CHAMPION_MIN_GROUP &&
            e.xp >= CHAMPION_MIN_XP
          ) {
            await issueCertificate(tx, e.userId, 'LEAGUE_CHAMPION', weekKey, {
              weekStart: weekKey,
              groupSize: ranked.length,
            });
          }
        }
        await tx.userLeague.upsert({
          where: { userId: e.userId },
          create: { userId: e.userId, tier: to },
          update: { tier: to },
        });
      }
    });
  }
}
