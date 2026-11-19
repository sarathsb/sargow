import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, toQuery } from '@/lib/api';

export type MetricKey =
  | 'dau'
  | 'mau'
  | 'signups'
  | 'paid_subscribers'
  | 'mrr'
  | 'revenue'
  | 'quiz_attempts'
  | 'mock_completions'
  | 'churn_rate';
export type SeriesMetric = Exclude<MetricKey, 'mau' | 'churn_rate'> | 'churned';
export type Kpi = { value: number; previous: number; change: number | null };
export type Range = { from: string; to: string };

const opts = { skipOrgHeader: true } as const;

export function useKpis(range: Range) {
  return useQuery({
    queryKey: ['admin', 'metrics', 'kpis', range],
    queryFn: () =>
      api<{ kpis: Record<MetricKey, Kpi>; previousFrom: string; previousTo: string }>(
        `/admin/metrics/kpis${toQuery(range)}`,
        {},
        opts,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useSeries(range: Range, metric: SeriesMetric, interval: 'day' | 'week' | 'month') {
  return useQuery({
    queryKey: ['admin', 'metrics', 'series', range, metric, interval],
    queryFn: () =>
      api<{ points: Array<{ label: string; value: number; previous: number | null }> }>(
        `/admin/metrics/series${toQuery({ ...range, metric, interval })}`,
        {},
        opts,
      ),
    placeholderData: keepPreviousData,
  });
}

export type TopItem = { id: string; title: string; count: number };

export function useTopContent(range: Range) {
  return useQuery({
    queryKey: ['admin', 'metrics', 'top', range],
    queryFn: () =>
      api<{ materials: TopItem[]; quizzes: TopItem[]; mockTests: TopItem[] }>(
        `/admin/metrics/top-content${toQuery(range)}`,
        {},
        opts,
      ),
  });
}

export type ActivityItem = {
  id: string;
  kind: 'signup' | 'payment' | 'audit';
  at: string;
  userId: string | null;
  title: string;
};

export function useActivity() {
  return useQuery({
    queryKey: ['admin', 'activity'],
    queryFn: () => api<ActivityItem[]>('/admin/activity', {}, opts),
    refetchInterval: 60_000,
  });
}

/** Today as an India calendar day (the API's day boundary). */
export function todayIst(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

export function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
