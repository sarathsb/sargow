import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { QueryList } from '@/components/common/QueryList';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { listStudents } from '../../organizations/people-academic-api';
import { useInstitute, useInstituteWrite } from '../../organizations/useInstitute';
import {
  batchAttendanceReport,
  createAttendanceSession,
  createScheduledAssessment,
  getAssessmentResults,
  getAttendanceSession,
  listAttendanceSessions,
  listScheduledAssessments,
  scheduleAssessment,
  upsertAttendanceRecords,
} from '../api';
import { attendanceRows, MARKS } from '../roster';

function Results({ id }: { id: string }) {
  const { orgId } = useInstitute();
  const results = useQuery({ queryKey: ['institute', orgId, 'results', id], queryFn: () => getAssessmentResults(orgId, id) });
  if (results.isPending) return <Skeleton className="h-16 w-full" />;
  if (results.isError) return <ErrorState error={results.error} onRetry={() => void results.refetch()} />;
  if (!results.data.results.length) return <p className="text-sm text-muted-foreground">No results yet.</p>;
  return (
    <ol className="divide-y text-sm">
      {results.data.results.map((r) => (
        <li key={r.rank} className="flex justify-between gap-2 py-1">
          <span>
            #{r.rank} {r.user.displayName ?? r.user.email}
          </span>
          <span className="tabular">
            {r.score} ({r.percentage}%)
          </span>
        </li>
      ))}
    </ol>
  );
}

function Register({ sessionId }: { sessionId: string }) {
  const { orgId } = useInstitute();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const session = useQuery({ queryKey: ['institute', orgId, 'session', sessionId], queryFn: () => getAttendanceSession(orgId, sessionId) });
  const students = useQuery({ queryKey: ['institute', orgId, 'students'], queryFn: () => listStudents(orgId) });
  const batchId = session.data?.batch?.id;
  const report = useQuery({
    queryKey: ['institute', orgId, 'attendance-report', batchId],
    queryFn: () => batchAttendanceReport(orgId, batchId!),
    enabled: !!batchId,
  });
  const rows = session.data && students.data ? attendanceRows(students.data, session.data, edits) : [];
  const save = useInstituteWrite(
    () =>
      upsertAttendanceRecords(
        orgId,
        sessionId,
        rows.map(({ studentProfileId, mark }) => ({ studentProfileId, mark })),
      ),
    'Attendance saved',
    () => setEdits({}),
  );

  const failed = session.error ?? students.error;
  if (failed) return <ErrorState error={failed} />;
  if (!session.data || !students.data) return <Skeleton className="h-32 w-full" />;

  return (
    <Card className="grid gap-3 p-4">
      <h2 className="text-lg font-bold">
        Attendance: {session.data.batch?.name}, {session.data.sessionDate.slice(0, 10)}
      </h2>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">No students are enrolled in this batch.</p>
      ) : (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {rows.map((row) => (
            <label key={row.studentProfileId} className="flex items-center justify-between gap-3 text-sm">
              <span>{row.name}</span>
              <NativeSelect className="w-36" value={row.mark} onChange={(e) => setEdits({ ...edits, [row.studentProfileId]: e.target.value })}>
                {MARKS.map((mark) => (
                  <option key={mark} value={mark}>
                    {mark}
                  </option>
                ))}
              </NativeSelect>
            </label>
          ))}
          <Button type="submit" className="justify-self-start" disabled={save.isPending}>
            Save attendance
          </Button>
        </form>
      )}
      {report.data?.students.length ? (
        <div className="border-t pt-3">
          <h3 className="font-bold">Batch attendance so far</h3>
          <ul className="divide-y text-sm">
            {report.data.students.map((s) => (
              <li key={s.studentProfileId} className="flex justify-between gap-2 py-1">
                <span>{s.user.displayName ?? s.user.email}</span>
                <span className="tabular flex items-center gap-2">
                  {s.lowAttendance ? <Badge variant="warning">Low</Badge> : null}
                  {s.percentage}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

export function ExamsAttendancePage() {
  const { orgId, batches } = useInstitute();
  const exams = useQuery({ queryKey: ['institute', orgId, 'assessments'], queryFn: () => listScheduledAssessments(orgId) });
  const sessions = useQuery({ queryKey: ['institute', orgId, 'sessions'], queryFn: () => listAttendanceSessions(orgId) });
  const [chosen, setChosen] = useState('');
  const [title, setTitle] = useState('');
  const [questionId, setQuestionId] = useState('');
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const batchId = chosen || batches[0]?.id || '';

  const createExam = useInstituteWrite(
    async () => {
      const week = 7 * 24 * 60 * 60 * 1000;
      const created = await createScheduledAssessment(orgId, {
        batchId,
        title,
        startsAt: new Date().toISOString(),
        endsAt: new Date(Date.now() + week).toISOString(),
        durationSec: 1800,
        negativeMark: 0.25,
        questions: [{ questionId: questionId.trim(), marks: 1 }],
      });
      await scheduleAssessment(orgId, created.id);
    },
    'Exam scheduled',
    () => {
      setTitle('');
      setQuestionId('');
    },
  );
  const openToday = useInstituteWrite(
    // en-CA formats as YYYY-MM-DD in local time; toISOString would give yesterday before 05:30 IST.
    () => createAttendanceSession(orgId, { batchId, sessionDate: new Date().toLocaleDateString('en-CA') }),
    'Session opened',
    (created) => setSessionId(created.id),
  );

  const batchSelect = (id: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Batch</Label>
      <NativeSelect id={id} required value={batchId} onChange={(e) => setChosen(e.target.value)}>
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  );

  return (
    <>
      <PageHeader title="Exams and attendance" description="Batch tests and daily attendance." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Scheduled exams</h2>
          <QueryList query={exams} empty="No exams yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <div className="font-medium">{a.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.batch?.name} · {a.quiz?._count?.questions ?? 0} questions · {a._count?.attempts ?? 0} attempts ·{' '}
                        {a.effectiveStatus ?? a.status}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setResultsFor(a.id)}>
                      Results
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          {resultsFor ? <Results id={resultsFor} /> : null}
          <form
            className="grid gap-3 border-t pt-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              createExam.mutate();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="exam-title">Title</Label>
              <Input id="exam-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            {batchSelect('exam-batch')}
            <div className="grid gap-1.5">
              <Label htmlFor="exam-question">Published question ID</Label>
              <Input id="exam-question" required value={questionId} onChange={(e) => setQuestionId(e.target.value)} />
              <p className="text-xs text-muted-foreground">Copy it from the question's address in the question bank.</p>
            </div>
            <p className="text-xs text-muted-foreground">Open for 7 days from now, 30 minutes, 0.25 negative mark.</p>
            <Button type="submit" className="justify-self-start" disabled={createExam.isPending || !batchId}>
              Schedule exam
            </Button>
          </form>
        </Card>
        <Card className="grid gap-3 p-4">
          <h2 className="text-lg font-bold">Attendance sessions</h2>
          <QueryList query={sessions} empty="No sessions yet">
            {(rows) => (
              <ul className="divide-y text-sm">
                {rows.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {s.sessionDate.slice(0, 10)} · {s.batch?.name} · {s._count?.records ?? 0} marked
                    </span>
                    <Button size="sm" variant="outline" onClick={() => setSessionId(s.id)}>
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </QueryList>
          <form
            className="grid gap-3 border-t pt-3"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              openToday.mutate();
            }}
          >
            {batchSelect('session-batch')}
            <Button type="submit" className="justify-self-start" disabled={openToday.isPending || !batchId}>
              Open today's session
            </Button>
          </form>
        </Card>
      </div>
      {sessionId ? (
        <div className="mt-4">
          <Register key={sessionId} sessionId={sessionId} />
        </div>
      ) : null}
    </>
  );
}
