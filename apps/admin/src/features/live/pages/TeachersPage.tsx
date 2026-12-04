import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { liveApi, rupees, when, type AdminTeacher, type TeacherStatus } from '../api';

type Tab = TeacherStatus | 'reviews';

const TONE = { PENDING: 'warning', VERIFIED: 'success', REJECTED: 'secondary', SUSPENDED: 'destructive' } as const;

function Decision({ teacher }: { teacher: AdminTeacher }) {
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const decide = useMutation({
    mutationFn: (status: TeacherStatus) => liveApi.decide(teacher.id, status, reason.trim() || undefined),
    onSuccess: (res, status) => {
      const name = teacher.user.displayName ?? 'Teacher';
      toast.success(
        status === 'VERIFIED'
          ? `${name} is verified and visible to students.`
          : status === 'REJECTED'
            ? `${name} was asked for changes.`
            : `${name} is suspended. ${res.sessionsCancelled} upcoming session(s) cancelled and refunded.`,
      );
      void client.invalidateQueries({ queryKey: ['live'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const needsReason = !reason.trim() || decide.isPending;
  const id = `reason-${teacher.id}`;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Reason (shown to the teacher; needed to reject or suspend)</Label>
      <Input id={id} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Please upload your B.Ed certificate" />
      <div className="flex flex-wrap gap-2">
        {teacher.status !== 'VERIFIED' ? (
          <Button disabled={decide.isPending} onClick={() => decide.mutate('VERIFIED')}>
            Verify teacher
          </Button>
        ) : null}
        {teacher.status === 'PENDING' ? (
          <Button variant="outline" disabled={needsReason} onClick={() => decide.mutate('REJECTED')}>
            Ask for changes
          </Button>
        ) : null}
        {teacher.status === 'VERIFIED' ? (
          <Button variant="destructive" disabled={needsReason} onClick={() => decide.mutate('SUSPENDED')}>
            Suspend and cancel classes
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function TeacherCard({ teacher }: { teacher: AdminTeacher }) {
  const [open, setOpen] = useState(teacher.status === 'PENDING');
  return (
    <Card className="grid gap-3 p-4">
      <div className="flex flex-wrap justify-between gap-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-bold">
            {teacher.user.displayName ?? 'Unnamed'}
            <Badge variant={TONE[teacher.status]}>{teacher.status}</Badge>
          </h3>
          <p className="text-sm">{teacher.headline}</p>
          <p className="text-xs text-muted-foreground">
            {teacher.user.email ?? '—'} · {teacher.user.phone ?? 'no phone'} · applied {when(teacher.createdAt)}
          </p>
        </div>
        <div className="grid justify-items-end gap-1 text-sm">
          <span className="tabular">
            ★ {teacher.ratingCount ? teacher.ratingAvg.toFixed(1) : '—'} ({teacher.ratingCount}) · {teacher._count.sessions} sessions
          </span>
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide' : 'Review'}
          </Button>
        </div>
      </div>
      {open ? (
        <div className="grid gap-3 border-t pt-3 text-sm">
          <p className="whitespace-pre-wrap">{teacher.bio}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <h4 className="font-bold">Qualifications</h4>
              <ul className="list-disc pl-4">
                {teacher.qualifications.map((q, i) => (
                  <li key={i}>
                    {q.title}
                    {q.institution ? `, ${q.institution}` : ''}
                    {q.year ? ` (${q.year})` : ''}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground">{teacher.experienceYears} years teaching</p>
            </div>
            <div>
              <h4 className="font-bold">Teaches</h4>
              <p>{teacher.subjects.join(', ') || '—'}</p>
              <p className="text-muted-foreground">
                Levels: {teacher.levels.join(', ') || '—'} · Languages: {teacher.languages.join(', ') || '—'}
              </p>
            </div>
            <div>
              <h4 className="font-bold">Sessions offered</h4>
              {teacher.offerings.length ? (
                <ul className="list-disc pl-4">
                  {teacher.offerings.map((o) => (
                    <li key={o.id}>
                      {o.title} · {o.durationMinutes} min · {rupees(o.priceInPaise)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">None yet</p>
              )}
              <p className="text-muted-foreground">
                {teacher._count.availability ? `${teacher._count.availability} weekly time ranges` : 'No hours set yet'}
              </p>
            </div>
          </div>
          {teacher.statusReason ? <p className="text-muted-foreground">Last note: {teacher.statusReason}</p> : null}
          <p className="text-xs text-muted-foreground">
            Check identity and certificates before verifying. Document upload and KYC are not built yet.
          </p>
          {teacher.status !== 'REJECTED' ? <Decision teacher={teacher} /> : null}
        </div>
      ) : null}
    </Card>
  );
}

function Teachers({ status }: { status: TeacherStatus }) {
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');
  const rows = useQuery({
    queryKey: ['live', 'teachers', status, applied],
    queryFn: () => liveApi.teachers({ status, search: applied, limit: 50 }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(search);
        }}
      >
        <Input type="search" aria-label="Search teachers" className="max-w-72" placeholder="Name, email or headline" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {rows.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : rows.isError ? (
        <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />
      ) : !rows.data.items.length ? (
        <EmptyState
          title={status === 'PENDING' ? 'No applications waiting' : 'No teachers here'}
          description={status === 'PENDING' ? 'Teachers apply from the app under Me → Teach on Sargow.' : undefined}
        />
      ) : (
        rows.data.items.map((t) => <TeacherCard key={t.id} teacher={t} />)
      )}
    </>
  );
}

function Reviews() {
  const client = useQueryClient();
  const rows = useQuery({ queryKey: ['live', 'reviews'], queryFn: () => liveApi.reviews({ limit: 50 }) });
  const moderate = useMutation({
    mutationFn: (r: { id: string; status: 'VISIBLE' | 'HIDDEN' }) => liveApi.moderate(r.id, r.status),
    onSuccess: () => client.invalidateQueries({ queryKey: ['live', 'reviews'] }),
    onError: (e: Error) => toast.error(e.message),
  });
  if (rows.isPending) return <Skeleton className="h-48 w-full" />;
  if (rows.isError) return <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />;
  if (!rows.data.items.length) return <EmptyState title="No reviews yet" />;
  return (
    <Card className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {['Teacher', 'Student', 'Rating', 'Review', 'Status', ''].map((h, i) => (
              <TableHead key={h || i}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.data.items.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <div className="font-medium">{r.teacher.user.displayName}</div>
                <div className="text-xs text-muted-foreground">
                  {r.session.title} · {when(r.session.startsAt)}
                </div>
              </TableCell>
              <TableCell>{r.student.displayName}</TableCell>
              <TableCell aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}</TableCell>
              <TableCell className="max-w-96">
                {r.comment ?? <span className="text-muted-foreground">No comment</span>}
                {r.teacherReply ? <div className="text-xs text-muted-foreground">Reply: {r.teacherReply}</div> : null}
              </TableCell>
              <TableCell>
                <Badge variant={r.status === 'VISIBLE' ? 'success' : 'secondary'}>{r.status}</Badge>
              </TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={moderate.isPending}
                  onClick={() => moderate.mutate({ id: r.id, status: r.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE' })}
                >
                  {r.status === 'VISIBLE' ? 'Hide' : 'Show'}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function TeachersPage() {
  const [tab, setTab] = useState<Tab>('PENDING');
  return (
    <>
      <PageHeader title="Teachers" description="Verify independent teachers before students can find and book them." />
      <div className="grid gap-4">
        <div className="justify-self-start">
          <Segmented
            label="View"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'PENDING', label: 'Waiting for review' },
              { value: 'VERIFIED', label: 'Verified' },
              { value: 'REJECTED', label: 'Needs changes' },
              { value: 'SUSPENDED', label: 'Suspended' },
              { value: 'reviews', label: 'Student reviews' },
            ]}
          />
        </div>
        {tab === 'reviews' ? <Reviews /> : <Teachers key={tab} status={tab} />}
      </div>
    </>
  );
}
