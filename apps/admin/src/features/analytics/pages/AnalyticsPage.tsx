import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { StatCard } from '@/components/common/StatCard';
import { Card, Skeleton } from '@/components/ui/misc';
import { analyticsSummary } from '../../ops/api';

export function AnalyticsPage() {
  const summary = useQuery({ queryKey: ['analytics', 'summary'], queryFn: analyticsSummary });

  if (summary.isError) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;
  const data = summary.data;
  const peak = Math.max(1, ...(data?.byDay.map((d) => d.count) ?? []));

  return (
    <>
      <PageHeader title="Learner analytics" description="App activity over the last seven days." />
      {!data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Events (7 days)" value={data.eventsLast7Days.toLocaleString('en-IN')} />
            <StatCard label="Attempts (7 days)" value={data.attemptsLast7Days.toLocaleString('en-IN')} />
            <StatCard label="Active subscriptions" value={data.activeSubscriptions.toLocaleString('en-IN')} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="text-lg font-bold">Activity by day</h2>
              {!data.byDay.length ? (
                <EmptyState title="No activity yet" />
              ) : (
                <ul className="mt-3 flex h-48 items-end gap-2">
                  {data.byDay.map((d) => (
                    <li key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs">
                      <span className="tabular">{d.count}</span>
                      <span aria-hidden className="w-full rounded-t bg-primary" style={{ height: `${(d.count / peak) * 75}%` }} />
                      <span className="text-muted-foreground">
                        {new Date(d.day).toLocaleDateString('en-IN', { weekday: 'short' })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-4">
              <h2 className="text-lg font-bold">Top events</h2>
              {!data.topEvents.length ? (
                <EmptyState title="No events yet" description="The mobile app reports them as learners use it." />
              ) : (
                <ul className="mt-3 divide-y text-sm">
                  {data.topEvents.map((e) => (
                    <li key={e.eventName} className="flex justify-between gap-3 py-2">
                      <span className="truncate">{e.eventName}</span>
                      <span className="tabular font-semibold">{e.count.toLocaleString('en-IN')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
