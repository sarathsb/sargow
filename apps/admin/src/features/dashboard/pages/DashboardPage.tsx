import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CreditCardIcon,
  type LucideIcon,
  MinusIcon,
  ScrollTextIcon,
  UserPlusIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Input } from '@/components/ui/input';
import { Card, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/tabs';
import { cn, timeAgo } from '@/lib/utils';
import {
  type Kpi,
  type MetricKey,
  type Range,
  type SeriesMetric,
  shiftDay,
  todayIst,
  type TopItem,
  useActivity,
  useKpis,
  useSeries,
  useTopContent,
} from '../api';

type Format = 'count' | 'inr' | 'pct';

const KPIS: Array<{ key: MetricKey; label: string; format: Format; series?: SeriesMetric; lowerIsBetter?: boolean; hint: string }> = [
  { key: 'dau', label: 'Active today (DAU)', format: 'count', series: 'dau', hint: 'Learners active on the last day of the range' },
  { key: 'mau', label: 'Active in 30 days (MAU)', format: 'count', hint: 'Distinct learners active in the 30 days to the end of the range' },
  { key: 'signups', label: 'New sign-ups', format: 'count', series: 'signups', hint: 'Accounts created in the range' },
  { key: 'paid_subscribers', label: 'Paid subscribers', format: 'count', series: 'paid_subscribers', hint: 'Active paid plans at the end of the range' },
  { key: 'mrr', label: 'MRR', format: 'inr', series: 'mrr', hint: 'Monthly recurring revenue at the end of the range' },
  { key: 'revenue', label: 'Revenue', format: 'inr', series: 'revenue', hint: 'Successful platform payments in the range' },
  { key: 'quiz_attempts', label: 'Quiz attempts', format: 'count', series: 'quiz_attempts', hint: 'Submitted quizzes' },
  { key: 'mock_completions', label: 'Mock tests completed', format: 'count', series: 'mock_completions', hint: 'Submitted mock tests' },
  { key: 'churn_rate', label: 'Churn', format: 'pct', series: 'churned', lowerIsBetter: true, hint: 'Subscribers lost ÷ subscribers at the start' },
];

const PRESETS = [
  { value: '7d', label: '7D', days: 7 },
  { value: '30d', label: '30D', days: 30 },
  { value: '90d', label: '90D', days: 90 },
  { value: '365d', label: '12M', days: 365 },
] as const;

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN');

function fmt(v: number, f: Format) {
  if (f === 'inr') return inr.format(v);
  if (f === 'pct') return `${v.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
  return num.format(v);
}

function useRange(): [Range, string, (next: Record<string, string | null>) => void] {
  const [sp, setSp] = useSearchParams();
  const today = todayIst();
  const preset = sp.get('range') ?? (sp.get('from') ? 'custom' : '30d');
  const p = PRESETS.find((x) => x.value === preset);
  const range = p
    ? { from: shiftDay(today, -(p.days - 1)), to: today }
    : { from: sp.get('from') ?? shiftDay(today, -29), to: sp.get('to') ?? today };
  const update = (next: Record<string, string | null>) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(next)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );
  return [range, preset, update];
}

function Delta({ kpi, lowerIsBetter }: { kpi: Kpi; lowerIsBetter?: boolean }) {
  if (kpi.change === null) return <span className="text-xs text-muted-foreground">New</span>;
  if (kpi.change === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-muted-foreground">
        <MinusIcon className="size-3" /> 0%
      </span>
    );
  const up = kpi.change > 0;
  const good = lowerIsBetter ? !up : up;
  const Icon = up ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-semibold', good ? 'text-success' : 'text-destructive')}>
      <Icon className="size-3" />
      {Math.abs(kpi.change).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%
    </span>
  );
}

const ACTIVITY_ICON: Record<string, LucideIcon> = { signup: UserPlusIcon, payment: CreditCardIcon, audit: ScrollTextIcon };

function TopList({ title, items, unit }: { title: string; items: TopItem[] | undefined; unit: string }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      {!items?.length ? (
        <p className="py-2 text-sm text-muted-foreground">No activity in this range.</p>
      ) : (
        <ol className="space-y-1.5">
          {items.map((it, i) => (
            <li key={it.id} className="flex items-center gap-2 text-sm">
              <span className="w-4 text-xs text-muted-foreground tabular">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{it.title}</span>
              <span className="text-xs text-muted-foreground tabular">
                {num.format(it.count)} {unit}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function DashboardPage() {
  const [range, preset, update] = useRange();
  const [sp] = useSearchParams();
  const metric = (sp.get('metric') as SeriesMetric) ?? 'signups';
  const interval = (sp.get('interval') as 'day' | 'week' | 'month') ?? 'day';
  const kpis = useKpis(range);
  const series = useSeries(range, metric, interval);
  const top = useTopContent(range);
  const activity = useActivity();
  const active = KPIS.find((k) => k.series === metric) ?? KPIS[2];

  const chartData = useMemo(() => series.data?.points ?? [], [series.data]);
  const hasData = chartData.some((p) => p.value || p.previous);

  return (
    <PermissionGate permission="analytics.read" page>
      <PageHeader
        title="Overview"
        description={
          kpis.data ? `Compared with ${kpis.data.previousFrom} – ${kpis.data.previousTo}. Days are India time; today is live.` : 'Platform health at a glance.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Date range"
              value={preset as (typeof PRESETS)[number]['value'] | 'custom'}
              options={[...PRESETS.map((p) => ({ value: p.value, label: p.label })), { value: 'custom' as const, label: 'Custom' }]}
              onChange={(v) =>
                v === 'custom'
                  ? update({ range: null, from: range.from, to: range.to })
                  : update({ range: v === '30d' ? null : v, from: null, to: null })
              }
            />
            {preset === 'custom' ? (
              <>
                <Input
                  type="date"
                  aria-label="From"
                  className="h-8 w-36"
                  value={range.from}
                  max={range.to}
                  onChange={(e) => e.target.value && update({ from: e.target.value })}
                />
                <Input
                  type="date"
                  aria-label="To"
                  className="h-8 w-36"
                  value={range.to}
                  min={range.from}
                  max={todayIst()}
                  onChange={(e) => e.target.value && update({ to: e.target.value })}
                />
              </>
            ) : null}
          </div>
        }
      />

      {kpis.isError ? (
        <Card>
          <ErrorState error={kpis.error} onRetry={() => kpis.refetch()} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
          {KPIS.map((k) => {
            const value = kpis.data?.kpis[k.key];
            const selectable = Boolean(k.series);
            const selected = k.series === metric;
            return (
              <Card
                key={k.key}
                className={cn('p-0', selected && 'ring-2 ring-primary')}
              >
                <button
                  type="button"
                  disabled={!selectable}
                  title={k.hint}
                  aria-pressed={selectable ? selected : undefined}
                  onClick={() => k.series && update({ metric: k.series === 'signups' ? null : k.series })}
                  className="w-full rounded-xl p-4 text-left outline-none focus-visible:outline-2 focus-visible:outline-ring enabled:hover:bg-muted/40 disabled:cursor-default"
                >
                  <p className="truncate text-xs font-semibold text-muted-foreground">{k.label}</p>
                  {value ? (
                    <>
                      <p className="mt-1 text-2xl font-bold tabular">{fmt(value.value, k.format)}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Delta kpi={value} lowerIsBetter={k.lowerIsBetter} />
                        <span className="truncate">vs {fmt(value.previous, k.format)}</span>
                      </p>
                    </>
                  ) : (
                    <>
                      <Skeleton className="mt-2 h-7 w-20" />
                      <Skeleton className="mt-2 h-3 w-24" />
                    </>
                  )}
                </button>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold">{active.label}</p>
              <p className="text-xs text-muted-foreground">
                <span className="mr-3 inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3 bg-chart-1" /> This period
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-chart-5" /> Previous period
                </span>
              </p>
            </div>
            <Segmented
              label="Interval"
              value={interval}
              options={[
                { value: 'day', label: 'Daily' },
                { value: 'week', label: 'Weekly' },
                { value: 'month', label: 'Monthly' },
              ]}
              onChange={(v) => update({ interval: v === 'day' ? null : v })}
            />
          </div>
          {series.isError ? (
            <ErrorState error={series.error} onRetry={() => series.refetch()} />
          ) : series.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : !hasData ? (
            <EmptyState title="No data in this range" description="Try a longer range, or check back once learners are active." className="h-64 py-0" />
          ) : (
            <div className="h-64" role="img" aria-label={`${active.label} over time`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                    tickFormatter={(l: string) => (l.length === 7 ? l : l.slice(5))}
                  />
                  <YAxis
                    tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    allowDecimals={active.format === 'inr'}
                    tickFormatter={(v: number) => (active.format === 'inr' ? `₹${num.format(v)}` : num.format(v))}
                  />
                  <ChartTooltip
                    contentStyle={{
                      background: 'var(--popover)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      color: 'var(--popover-foreground)',
                      fontSize: 12,
                    }}
                    formatter={(v, name) => [
                      fmt(Number(v), active.format === 'pct' ? 'count' : active.format),
                      name === 'value' ? 'This period' : 'Previous period',
                    ]}
                  />
                  <Line type="monotone" dataKey="previous" stroke="var(--chart-5)" strokeDasharray="4 4" dot={false} strokeWidth={1.5} isAnimationActive={false} />
                  <Area type="monotone" dataKey="value" stroke="var(--chart-1)" fill="url(#dashFill)" strokeWidth={2} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="flex flex-col p-4">
          <p className="mb-3 font-semibold">Recent activity</p>
          {activity.isError ? (
            <ErrorState error={activity.error} onRetry={() => activity.refetch()} />
          ) : activity.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-8" />
              ))}
            </div>
          ) : !activity.data.length ? (
            <EmptyState title="Nothing yet" description="Sign-ups, payments and staff changes show up here." />
          ) : (
            <ul className="-mx-1 max-h-72 space-y-0.5 overflow-y-auto">
              {activity.data.map((a) => {
                const Icon = ACTIVITY_ICON[a.kind];
                const body = (
                  <>
                    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{a.title}</span>
                      <span className="text-[11px] text-muted-foreground">{timeAgo(a.at)}</span>
                    </span>
                  </>
                );
                return (
                  <li key={a.id}>
                    {a.userId && a.kind !== 'audit' ? (
                      <Link to={`/users/${a.userId}`} className="flex gap-2 rounded-md px-1 py-1.5 hover:bg-muted/60">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex gap-2 px-1 py-1.5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mt-4 p-4">
        <p className="mb-3 font-semibold">Top content</p>
        {top.isError ? (
          <ErrorState error={top.error} onRetry={() => top.refetch()} />
        ) : top.isPending ? (
          <Skeleton className="h-32" />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            <TopList title="Study materials" items={top.data.materials} unit="downloads" />
            <TopList title="Quizzes" items={top.data.quizzes} unit="attempts" />
            <TopList title="Mock tests" items={top.data.mockTests} unit="attempts" />
          </div>
        )}
      </Card>
    </PermissionGate>
  );
}
