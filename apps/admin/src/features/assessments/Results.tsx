import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn, formatDateTime, localized } from '@/lib/utils';
import { type AssessmentKind, useAnalytics, useResults } from './api';

const mins = (s: number | null) => (s === null ? '—' : `${Math.floor(s / 60)}m ${s % 60}s`);

export function ResultsTab({ kind, id }: { kind: AssessmentKind; id: string }) {
  const [page, setPage] = useState(1);
  const r = useResults(kind, id, page, true);
  if (r.isError) return <ErrorState error={r.error} onRetry={() => r.refetch()} />;
  if (r.isPending) return <Skeleton className="h-64" />;
  const s = r.data.summary;
  if (!s.attempts) return <EmptyState title="No finished attempts yet" description={s.inProgress ? `${s.inProgress} learner(s) are in the middle of it.` : 'Results appear here once learners submit.'} />;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ['Attempts', s.attempts.toLocaleString('en-IN')],
          ['Learners', s.learners.toLocaleString('en-IN')],
          ['Average score', s.avgScore ?? '—'],
          ['Average accuracy', s.avgAccuracy === null ? '—' : `${s.avgAccuracy}%`],
          ['Average time', mins(s.avgDurationSec)],
        ].map(([l, v]) => (
          <Card key={l as string} className="p-4">
            <p className="text-xs font-semibold text-muted-foreground">{l}</p>
            <p className="mt-1 text-xl font-bold tabular">{v}</p>
          </Card>
        ))}
      </div>
      <Card className="p-4">
        <p className="mb-2 font-semibold">Score distribution (% of total marks)</p>
        <div className="h-48" role="img" aria-label="Score distribution">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.data.distribution.map((b) => ({ label: `${b.from}–${b.to}`, count: b.count }))}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} width={32} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} tickLine={false} axisLine={false} />
              <ChartTooltip cursor={{ fill: 'var(--muted)' }} contentStyle={{ background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--popover-foreground)', fontSize: 12 }} />
              <Bar dataKey="count" name="Attempts" fill="var(--chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Learner</TableHead>
              <TableHead>Submitted</TableHead>
              <TableHead className="text-right">Score</TableHead>
              <TableHead className="text-right">Accuracy</TableHead>
              <TableHead className="text-right">Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.data.items.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link to={`/users/${a.user.id}`} className="font-semibold hover:underline">{a.user.displayName || a.user.email}</Link>
                  {a.status === 'AUTO_SUBMITTED' ? <Badge variant="secondary" className="ml-2">time ran out</Badge> : null}
                </TableCell>
                <TableCell className="tabular">{formatDateTime(a.submittedAt)}</TableCell>
                <TableCell className="text-right tabular">{a.score ?? '—'} / {a.maxScore ?? '—'}</TableCell>
                <TableCell className="text-right tabular">{a.accuracy === null ? '—' : `${a.accuracy}%`}</TableCell>
                <TableCell className="text-right tabular">{mins(a.durationSec)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex items-center justify-end gap-2 border-t px-3 py-2 text-sm text-muted-foreground">
          Page {r.data.meta.page} of {Math.max(r.data.meta.totalPages, 1)}
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= r.data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </Card>
    </div>
  );
}

export function AnalyticsTab({ kind, id }: { kind: AssessmentKind; id: string }) {
  const a = useAnalytics(kind, id, true);
  if (a.isError) return <ErrorState error={a.error} onRetry={() => a.refetch()} />;
  if (a.isPending) return <Skeleton className="h-64" />;
  if (!a.data.attempts) return <EmptyState title="No finished attempts yet" description="Per-question analytics appear once learners submit." />;
  return (
    <Card className="overflow-hidden">
      <p className="border-b px-4 py-2.5 text-xs text-muted-foreground">
        Based on {a.data.attempts} attempts. Discrimination compares the top and bottom 27% of scorers: below 0.2 means the question doesn't separate strong from weak learners; negative usually means a wrong answer key.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>Question and answers picked</TableHead>
            <TableHead className="text-right">Correct</TableHead>
            <TableHead className="text-right">Skipped</TableHead>
            <TableHead className="text-right">Avg time</TableHead>
            <TableHead className="text-right">Discrimination</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.data.questions.map((q, i) => {
            const total = q.options.reduce((t, o) => t + o.picked, 0) || 1;
            return (
              <TableRow key={q.questionId}>
                <TableCell className="align-top text-muted-foreground tabular">{i + 1}</TableCell>
                <TableCell className="max-w-xl py-2">
                  <Link to={`/content/questions/${q.questionId}`} className="line-clamp-2 text-sm hover:underline">{localized(q.stem)}</Link>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {q.options.map((o) => (
                      <span key={o.key} className={cn('rounded border px-1.5 py-0.5 text-xs tabular', o.isCorrect ? 'border-success bg-success-soft text-success' : 'text-muted-foreground')} title={o.isCorrect ? 'Correct answer' : undefined}>
                        {o.key}: {Math.round((o.picked / total) * 100)}%
                      </span>
                    ))}
                  </span>
                </TableCell>
                <TableCell className={cn('text-right tabular', q.correctRate !== null && q.correctRate < 30 && 'text-destructive')}>{q.correctRate === null ? '—' : `${q.correctRate}%`}</TableCell>
                <TableCell className="text-right tabular">{q.skipped}</TableCell>
                <TableCell className="text-right tabular">{q.avgTimeSec === null ? '—' : `${q.avgTimeSec}s`}</TableCell>
                <TableCell className={cn('text-right tabular', q.discrimination !== null && q.discrimination < 0.2 && 'text-warning', q.discrimination !== null && q.discrimination < 0 && 'text-destructive')}>
                  {q.discrimination ?? '—'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
