import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { SERIES_METRICS, type SeriesMetric } from './dto/admin-metrics.dto';
import {
  addDays,
  daysBetween,
  eachDay,
  istDay,
  istDayStart,
  previousPeriod,
} from './metrics-days';

type DayValues = Record<SeriesMetric, number>;

/** Metrics summed over a period; the rest are end-of-day snapshots. */
const FLOW: SeriesMetric[] = [
  'signups',
  'revenue',
  'quiz_attempts',
  'mock_completions',
  'churned',
];
const MAX_RANGE_DAYS = 400;

// A UTC `timestamp` column read as an India calendar day.
const istDate = (col: string) =>
  Prisma.raw(`((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date`);
const ts = (d: Date) =>
  Prisma.sql`(${d.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

function zero(): DayValues {
  return Object.fromEntries(SERIES_METRICS.map((m) => [m, 0])) as DayValues;
}

function pctChange(value: number, previous: number): number | null {
  if (previous === 0) return value === 0 ? 0 : null;
  return Math.round(((value - previous) / Math.abs(previous)) * 1000) / 10;
}

@Injectable()
export class AdminMetricsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Daily values for `from..to`. Days up to two days ago are read from
   * DailyMetric (computed once, then stored); yesterday and today are always
   * computed live so late events still count.
   */
  async days(from: string, to: string, now = new Date()) {
    const cutoff = addDays(istDay(now), -2);
    const all = eachDay(from, to);
    const result = new Map<string, DayValues>(all.map((d) => [d, zero()]));

    const storable = all.filter((d) => d <= cutoff);
    if (storable.length) {
      const rows = await this.prisma.dailyMetric.findMany({
        where: {
          date: {
            gte: new Date(`${storable[0]}T00:00:00Z`),
            lte: new Date(`${storable[storable.length - 1]}T00:00:00Z`),
          },
        },
      });
      const have = new Map<string, number>();
      for (const r of rows) {
        const d = r.date.toISOString().slice(0, 10);
        result.get(d)![r.metric as SeriesMetric] = Number(r.value);
        have.set(d, (have.get(d) ?? 0) + 1);
      }
      const missing = storable.filter(
        (d) => (have.get(d) ?? 0) < SERIES_METRICS.length,
      );
      if (missing.length) {
        const computed = await this.compute(
          missing[0],
          missing[missing.length - 1],
          now,
        );
        const data: Prisma.DailyMetricCreateManyInput[] = [];
        for (const d of missing) {
          const v = computed.get(d) ?? zero();
          result.set(d, v);
          for (const m of SERIES_METRICS) {
            data.push({
              date: new Date(`${d}T00:00:00Z`),
              metric: m,
              value: v[m],
            });
          }
        }
        await this.prisma.dailyMetric.createMany({
          data,
          skipDuplicates: true,
        });
      }
    }

    const live = all.filter((d) => d > cutoff);
    if (live.length) {
      const computed = await this.compute(live[0], live[live.length - 1], now);
      for (const d of live) result.set(d, computed.get(d) ?? zero());
    }
    return result;
  }

  /** Computes every metric per India day straight from the source tables. */
  async compute(from: string, to: string, now = new Date()) {
    const start = istDayStart(from);
    const endExclusive = new Date(
      Math.min(istDayStart(addDays(to, 1)).getTime(), now.getTime()),
    );
    const out = new Map<string, DayValues>(
      eachDay(from, to).map((d) => [d, zero()]),
    );
    const put = (rows: Array<{ d: Date; v: unknown }>, m: SeriesMetric) => {
      for (const r of rows) {
        const key = r.d.toISOString().slice(0, 10);
        const row = out.get(key);
        if (row) row[m] = Number(r.v ?? 0);
      }
    };
    const s = ts(start);
    const e = ts(endExclusive);

    const [signups, dau, revenue, attempts, snapshots, churned] =
      await Promise.all([
        this.prisma.$queryRaw<Array<{ d: Date; v: bigint }>>`
          SELECT ${istDate('created_at')} AS d, count(*) AS v FROM users
          WHERE deleted_at IS NULL AND created_at >= ${s} AND created_at < ${e}
          GROUP BY 1`,
        this.prisma.$queryRaw<Array<{ d: Date; v: bigint }>>`
          SELECT d, count(DISTINCT uid) AS v FROM (
            SELECT ${istDate('created_at')} AS d, user_id AS uid FROM analytics_events
              WHERE user_id IS NOT NULL AND created_at >= ${s} AND created_at < ${e}
            UNION ALL
            SELECT ${istDate('started_at')}, user_id FROM attempts
              WHERE started_at >= ${s} AND started_at < ${e}
            UNION ALL
            SELECT ${istDate('created_at')}, user_id FROM user_sessions
              WHERE created_at >= ${s} AND created_at < ${e}
            UNION ALL
            SELECT ${istDate('last_used_at')}, user_id FROM user_sessions
              WHERE last_used_at >= ${s} AND last_used_at < ${e}
          ) x GROUP BY d`,
        // Platform revenue only: institute fee payments belong to the institute.
        this.prisma.$queryRaw<Array<{ d: Date; v: bigint }>>`
          SELECT ${istDate('paid_at')} AS d, sum(amount_in_paise) AS v FROM payments
          WHERE status = 'SUCCESS' AND purpose <> 'INSTITUTE_FEE'
            AND paid_at >= ${s} AND paid_at < ${e}
          GROUP BY 1`,
        this.prisma.$queryRaw<Array<{ d: Date; t: string; v: bigint }>>`
          SELECT ${istDate('submitted_at')} AS d, type::text AS t, count(*) AS v FROM attempts
          WHERE status IN ('SUBMITTED', 'AUTO_SUBMITTED') AND type IN ('QUIZ', 'MOCK_TEST')
            AND submitted_at >= ${s} AND submitted_at < ${e}
          GROUP BY 1, 2`,
        // End-of-day snapshot: paid subscribers and MRR (price normalised to 30 days).
        this.prisma.$queryRaw<Array<{ d: Date; subs: bigint; mrr: number }>>`
          WITH days AS (
            SELECT g::date AS d,
              LEAST(((g + interval '1 day') AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC', ${e}) AS eod
            FROM generate_series(${from}::timestamp, ${to}::timestamp, interval '1 day') g
          )
          SELECT days.d,
            count(DISTINCT s.user_id) AS subs,
            coalesce(sum(p.price_in_paise * 30.0 / greatest(p.duration_days, 1)), 0)::float8 AS mrr
          FROM days
          LEFT JOIN subscriptions s ON s.status <> 'TRIAL'
            AND s.starts_at <= days.eod AND s.ends_at > days.eod
            AND (s.cancelled_at IS NULL OR s.cancelled_at > days.eod)
          LEFT JOIN subscription_plans p ON p.id = s.plan_id
          GROUP BY days.d`,
        // Churned: a paid subscription ended or was cancelled that day and
        // the user had no other paid subscription running at the end of it.
        this.prisma.$queryRaw<Array<{ d: Date; v: bigint }>>`
          WITH ended AS (
            SELECT s.user_id,
              ${istDate('LEAST(s.ends_at, coalesce(s.cancelled_at, s.ends_at))')} AS d
            FROM subscriptions s
            WHERE s.status <> 'TRIAL'
              AND LEAST(s.ends_at, coalesce(s.cancelled_at, s.ends_at)) >= ${s}
              AND LEAST(s.ends_at, coalesce(s.cancelled_at, s.ends_at)) < ${e}
          )
          SELECT ended.d, count(DISTINCT ended.user_id) AS v FROM ended
          WHERE NOT EXISTS (
            SELECT 1 FROM subscriptions o
            WHERE o.user_id = ended.user_id AND o.status <> 'TRIAL'
              AND o.starts_at <= ((ended.d + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC'
              AND o.ends_at > ((ended.d + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC'
              AND (o.cancelled_at IS NULL
                OR o.cancelled_at > ((ended.d + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'UTC')
          )
          GROUP BY ended.d`,
      ]);

    put(signups, 'signups');
    put(dau, 'dau');
    put(
      revenue.map((r) => ({ d: r.d, v: Number(r.v) / 100 })),
      'revenue',
    );
    put(
      attempts.filter((r) => r.t === 'QUIZ'),
      'quiz_attempts',
    );
    put(
      attempts.filter((r) => r.t === 'MOCK_TEST'),
      'mock_completions',
    );
    put(
      snapshots.map((r) => ({ d: r.d, v: r.subs })),
      'paid_subscribers',
    );
    put(
      snapshots.map((r) => ({ d: r.d, v: Math.round(r.mrr) / 100 })),
      'mrr',
    );
    put(churned, 'churned');
    return out;
  }

  /** Distinct active learners in the 30 days ending with `day`. */
  async mau(day: string, now = new Date()) {
    const s = ts(istDayStart(addDays(day, -29)));
    const e = ts(
      new Date(Math.min(istDayStart(addDays(day, 1)).getTime(), now.getTime())),
    );
    const [row] = await this.prisma.$queryRaw<Array<{ v: bigint }>>`
      SELECT count(DISTINCT uid) AS v FROM (
        SELECT user_id AS uid FROM analytics_events
          WHERE user_id IS NOT NULL AND created_at >= ${s} AND created_at < ${e}
        UNION ALL SELECT user_id FROM attempts WHERE started_at >= ${s} AND started_at < ${e}
        UNION ALL SELECT user_id FROM user_sessions WHERE created_at >= ${s} AND created_at < ${e}
        UNION ALL SELECT user_id FROM user_sessions WHERE last_used_at >= ${s} AND last_used_at < ${e}
      ) x`;
    return Number(row?.v ?? 0);
  }

  assertRange(from: string, to: string, now = new Date()) {
    if (from > to) throw new BadRequestException('from must be before to');
    if (to > istDay(now))
      throw new BadRequestException('to cannot be in the future');
    if (daysBetween(from, to) + 1 > MAX_RANGE_DAYS) {
      throw new BadRequestException(`Pick at most ${MAX_RANGE_DAYS} days`);
    }
  }

  /** KPI cards: the period's value, the previous period's, and the change in %. */
  async kpis(from: string, to: string, now = new Date()) {
    this.assertRange(from, to, now);
    const prev = previousPeriod(from, to);
    // One fetch covers the previous period, the day before it (churn base) and now.
    const days = await this.days(addDays(prev.from, -1), to, now);
    const [mau, prevMau] = await Promise.all([
      this.mau(to, now),
      this.mau(prev.to, now),
    ]);

    const summarize = (f: string, t: string, monthly: number) => {
      const range = eachDay(f, t);
      const sum = (m: SeriesMetric) =>
        range.reduce((acc, d) => acc + (days.get(d)?.[m] ?? 0), 0);
      const end = days.get(t) ?? zero();
      const base = days.get(addDays(f, -1))?.paid_subscribers ?? 0;
      const churned = sum('churned');
      return {
        dau: end.dau,
        mau: monthly,
        signups: sum('signups'),
        paid_subscribers: end.paid_subscribers,
        mrr: end.mrr,
        revenue: Math.round(sum('revenue') * 100) / 100,
        quiz_attempts: sum('quiz_attempts'),
        mock_completions: sum('mock_completions'),
        churn_rate: base ? Math.round((churned / base) * 1000) / 10 : 0,
      };
    };

    const current = summarize(from, to, mau);
    const previous = summarize(prev.from, prev.to, prevMau);
    const kpis = Object.fromEntries(
      Object.entries(current).map(([k, value]) => {
        const p = previous[k as keyof typeof previous];
        return [k, { value, previous: p, change: pctChange(value, p) }];
      }),
    );
    return { from, to, previousFrom: prev.from, previousTo: prev.to, kpis };
  }

  /** One metric over time, bucketed, with the previous period aligned by position. */
  async series(
    metric: SeriesMetric,
    from: string,
    to: string,
    interval: 'day' | 'week' | 'month' = 'day',
    now = new Date(),
  ) {
    this.assertRange(from, to, now);
    const prev = previousPeriod(from, to);
    const days = await this.days(prev.from, to, now);
    const bucket = (f: string, t: string) => {
      const groups = new Map<string, number[]>();
      for (const d of eachDay(f, t)) {
        const key =
          interval === 'month'
            ? d.slice(0, 7)
            : interval === 'week'
              ? addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7))
              : d;
        const list = groups.get(key) ?? [];
        list.push(days.get(d)?.[metric] ?? 0);
        groups.set(key, list);
      }
      return [...groups.entries()].map(([label, vals]) => {
        let value: number;
        if (FLOW.includes(metric)) value = vals.reduce((a, b) => a + b, 0);
        else if (metric === 'dau')
          value = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
        else value = vals[vals.length - 1];
        return { label, value: Math.round(value * 100) / 100 };
      });
    };
    const current = bucket(from, to);
    const previous = bucket(prev.from, prev.to);
    return {
      metric,
      interval,
      points: current.map((p, i) => ({
        label: p.label,
        value: p.value,
        previous: previous[i]?.value ?? null,
      })),
    };
  }

  /** Most-used learner content in the period. */
  async topContent(from: string, to: string, now = new Date()) {
    this.assertRange(from, to, now);
    const start = istDayStart(from);
    const end = istDayStart(addDays(to, 1));
    const [materials, quizzes, mocks] = await Promise.all([
      this.prisma.studyMaterialDownload.groupBy({
        by: ['materialId'],
        where: { createdAt: { gte: start, lt: end } },
        _count: { _all: true },
        orderBy: { _count: { materialId: 'desc' } },
        take: 5,
      }),
      this.prisma.attempt.groupBy({
        by: ['quizId'],
        where: {
          type: 'QUIZ',
          quizId: { not: null },
          startedAt: { gte: start, lt: end },
        },
        _count: { _all: true },
        orderBy: { _count: { quizId: 'desc' } },
        take: 5,
      }),
      this.prisma.attempt.groupBy({
        by: ['mockTestId'],
        where: {
          type: 'MOCK_TEST',
          mockTestId: { not: null },
          startedAt: { gte: start, lt: end },
        },
        _count: { _all: true },
        orderBy: { _count: { mockTestId: 'desc' } },
        take: 5,
      }),
    ]);
    const [mRows, qRows, tRows] = await Promise.all([
      this.prisma.studyMaterial.findMany({
        where: { id: { in: materials.map((m) => m.materialId) } },
        select: { id: true, title: true },
      }),
      this.prisma.quiz.findMany({
        where: { id: { in: quizzes.map((q) => q.quizId!) } },
        select: { id: true, title: true },
      }),
      this.prisma.mockTest.findMany({
        where: { id: { in: mocks.map((q) => q.mockTestId!) } },
        select: { id: true, title: true },
      }),
    ]);
    const name = (rows: Array<{ id: string; title: unknown }>, id: string) => {
      const t = rows.find((r) => r.id === id)?.title;
      if (typeof t === 'string') return t;
      if (t && typeof t === 'object') {
        const rec = t as Record<string, unknown>;
        const label = rec.en ?? Object.values(rec)[0];
        return typeof label === 'string' ? label : 'Untitled';
      }
      return 'Untitled';
    };
    return {
      materials: materials.map((m) => ({
        id: m.materialId,
        title: name(mRows, m.materialId),
        count: m._count._all,
      })),
      quizzes: quizzes.map((q) => ({
        id: q.quizId!,
        title: name(qRows, q.quizId!),
        count: q._count._all,
      })),
      mockTests: mocks.map((q) => ({
        id: q.mockTestId!,
        title: name(tRows, q.mockTestId!),
        count: q._count._all,
      })),
    };
  }

  /** Latest sign-ups, payments and staff changes, newest first. */
  async activity(limit = 20) {
    const take = Math.min(Math.max(limit, 1), 50);
    const [users, payments, audits] = await Promise.all([
      this.prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take,
        select: { id: true, displayName: true, email: true, createdAt: true },
      }),
      this.prisma.payment.findMany({
        where: {
          status: { in: ['SUCCESS', 'FAILED', 'REFUNDED'] },
          purpose: { not: 'INSTITUTE_FEE' },
        },
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true,
          status: true,
          amountInPaise: true,
          purpose: true,
          createdAt: true,
          paidAt: true,
          user: { select: { id: true, displayName: true, email: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
          actor: { select: { id: true, displayName: true, email: true } },
        },
      }),
    ]);
    const items = [
      ...users.map((u) => ({
        id: `signup:${u.id}`,
        kind: 'signup' as const,
        at: u.createdAt,
        userId: u.id,
        title: `${u.displayName || u.email || 'A learner'} signed up`,
      })),
      ...payments.map((p) => ({
        id: `payment:${p.id}`,
        kind: 'payment' as const,
        at: p.paidAt ?? p.createdAt,
        userId: p.user.id,
        title: `${p.user.displayName || p.user.email || 'A learner'} · ₹${(p.amountInPaise / 100).toLocaleString('en-IN')} ${p.status.toLowerCase()}`,
      })),
      ...audits.map((a) => ({
        id: `audit:${a.id}`,
        kind: 'audit' as const,
        at: a.createdAt,
        userId: a.actor?.id ?? null,
        title: `${a.actor?.displayName || a.actor?.email || 'System'} · ${a.action}`,
      })),
    ];
    return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, take);
  }
}
