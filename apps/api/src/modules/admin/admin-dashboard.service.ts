import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';

const IST_OFFSET_MS = 330 * 60 * 1000;
export const GROWTH_MONTHS = 6;

type MonthCount = { month: string; count: bigint | number };

/** First instant (UTC) of the IST calendar month `monthsBack` months before now. */
export function istMonthStart(now: Date, monthsBack: number): Date {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const start = Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth() - monthsBack,
    1,
  );
  return new Date(start - IST_OFFSET_MS);
}

/** YYYY-MM keys for the last `months` IST months, oldest first. */
export function monthKeys(now: Date, months: number): string[] {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const keys: string[] = [];
  for (let back = months - 1; back >= 0; back -= 1) {
    const d = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - back, 1),
    );
    keys.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
    );
  }
  return keys;
}

/**
 * Running totals per month: learners who joined (cumulative) and premium
 * subscriptions started (cumulative). Months with no rows still appear.
 */
export function buildGrowth(
  keys: string[],
  users: MonthCount[],
  premium: MonthCount[],
  baseUsers: number,
  basePremium: number,
) {
  const byMonth = (rows: MonthCount[]) =>
    new Map(rows.map((r) => [r.month, Number(r.count)]));
  const u = byMonth(users);
  const p = byMonth(premium);
  let totalUsers = baseUsers;
  let totalPremium = basePremium;
  return keys.map((month) => {
    const newUsers = u.get(month) ?? 0;
    const newPremium = p.get(month) ?? 0;
    totalUsers += newUsers;
    totalPremium += newPremium;
    return { month, newUsers, newPremium, totalUsers, totalPremium };
  });
}

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(now = new Date()) {
    const since = istMonthStart(now, GROWTH_MONTHS - 1);
    const published = { status: 'PUBLISHED' as const, deletedAt: null };

    const [
      users,
      premium,
      quizzes,
      payments,
      questionsByStatus,
      usersBefore,
      premiumBefore,
      usersByMonth,
      premiumByMonth,
      materials,
      blogs,
      publishedQuizzes,
      mockTests,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.subscription.count({
        where: { status: 'ACTIVE', endsAt: { gt: now } },
      }),
      this.prisma.attempt.count({
        where: {
          type: 'QUIZ',
          status: { in: ['SUBMITTED', 'AUTO_SUBMITTED'] },
        },
      }),
      this.prisma.payment.aggregate({
        where: { status: 'SUCCESS' },
        _sum: { amountInPaise: true },
      }),
      this.prisma.question.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.user.count({
        where: { deletedAt: null, createdAt: { lt: since } },
      }),
      this.prisma.subscription.count({ where: { createdAt: { lt: since } } }),
      this.prisma.$queryRaw<MonthCount[]>(Prisma.sql`
        SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') AS month,
               count(*) AS count
        FROM users
        WHERE deleted_at IS NULL AND created_at >= ${since}
        GROUP BY 1`),
      this.prisma.$queryRaw<MonthCount[]>(Prisma.sql`
        SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') AS month,
               count(*) AS count
        FROM subscriptions
        WHERE created_at >= ${since}
        GROUP BY 1`),
      this.prisma.studyMaterial.count({ where: published }),
      this.prisma.blog.count({ where: published }),
      this.prisma.quiz.count({ where: published }),
      this.prisma.mockTest.count({ where: published }),
    ]);

    return {
      totalUsers: users,
      premiumUsers: premium,
      quizAttempts: quizzes,
      revenueInPaise: payments._sum.amountInPaise ?? 0,
      questionPipeline: questionsByStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      growth: buildGrowth(
        monthKeys(now, GROWTH_MONTHS),
        usersByMonth,
        premiumByMonth,
        usersBefore,
        premiumBefore,
      ),
      contentMix: [
        { kind: 'STUDY_MATERIAL', count: materials },
        { kind: 'BLOG', count: blogs },
        { kind: 'QUIZ', count: publishedQuizzes },
        { kind: 'MOCK_TEST', count: mockTests },
      ],
    };
  }
}
