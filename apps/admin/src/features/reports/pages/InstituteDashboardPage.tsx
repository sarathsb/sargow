import { useQuery } from '@tanstack/react-query';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { StatCard } from '@/components/common/StatCard';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getActiveOrganizationId } from '@/lib/api';
import { ExportButton } from '../../ops/ExportButton';
import { getExamAnalytics, getInstituteDashboard } from '../api';

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export function InstituteDashboardPage() {
  const orgId = getActiveOrganizationId() ?? '';
  const dash = useQuery({ queryKey: ['institute', orgId, 'dashboard'], queryFn: () => getInstituteDashboard(orgId) });
  const exams = useQuery({ queryKey: ['institute', orgId, 'exam-analytics'], queryFn: () => getExamAnalytics(orgId) });

  if (dash.isError) return <ErrorState error={dash.error} onRetry={() => void dash.refetch()} />;
  const view = dash.data;

  return (
    <>
      <PageHeader
        title="Institute operations"
        description="People, fees, attendance and classroom exams."
        actions={
          <>
            <ExportButton type="dashboard" label="Export dashboard CSV" />
            <ExportButton type="students" label="Export students CSV" />
          </>
        }
      />
      {!view ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Students"
              value={view.counts.students.toLocaleString('en-IN')}
              hint={`${view.counts.staff} staff · ${view.counts.batches} batches`}
            />
            <StatCard label="Fee pending" value={inr(view.fees.pendingInPaise)} hint={`Overdue ${inr(view.fees.overdueInPaise)}`} />
            <StatCard
              label="Collected today"
              value={inr(view.fees.todayCollectedInPaise)}
              hint={`${view.fees.todayPaymentCount} payments`}
            />
            <StatCard
              label="Upcoming exams"
              value={view.counts.upcomingExams}
              hint={`${view.counts.openAttendanceSessions} open attendance`}
            />
          </div>
          <Card className="p-4">
            <h2 className="text-lg font-bold">Attendance below 75%</h2>
            {!view.lowAttendanceStudents.length ? (
              <EmptyState title="No low-attendance alerts" />
            ) : (
              <ul className="mt-2 divide-y text-sm">
                {view.lowAttendanceStudents.map((s) => (
                  <li key={s.studentProfileId} className="flex justify-between gap-3 py-2">
                    <span>{s.user?.displayName || s.user?.email || s.studentProfileId}</span>
                    <span className="tabular text-muted-foreground">
                      {s.percentage}% across {s.totalSessions} sessions
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="overflow-x-auto">
            <h2 className="p-4 pb-2 text-lg font-bold">Exam results</h2>
            {exams.isPending ? (
              <Skeleton className="m-4 h-24" />
            ) : exams.isError ? (
              <ErrorState error={exams.error} onRetry={() => void exams.refetch()} />
            ) : !exams.data.length ? (
              <EmptyState title="No exams yet" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exam</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Batch</TableHead>
                    <TableHead>Attempts</TableHead>
                    <TableHead>Average score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {exams.data.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.title}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{e.status}</Badge>
                      </TableCell>
                      <TableCell>{e.batch?.code ?? '—'}</TableCell>
                      <TableCell className="tabular">{e.attemptCount}</TableCell>
                      <TableCell className="tabular">
                        {e.averageScore != null ? `${e.averageScore} / ${e.totalMarks}` : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
