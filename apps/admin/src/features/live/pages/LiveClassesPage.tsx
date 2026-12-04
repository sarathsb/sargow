import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { KIND_LABEL, liveApi, rupees, when, type AdminBooking, type LiveSession } from '../api';

type Tab = 'upcoming' | 'past' | 'bookings' | 'refunds';

const EMPTY_FORM = {
  teacherId: '',
  kind: 'GROUP' as 'GROUP' | 'WEBINAR',
  title: '',
  subject: '',
  description: '',
  startsAt: '',
  durationMinutes: 60,
  capacity: 10,
  price: 0,
};

const SELECT = 'h-9 w-full rounded-md border border-input bg-card px-3 text-sm';

const TONE: Record<string, 'success' | 'default' | 'warning' | 'secondary' | 'destructive'> = {
  CONFIRMED: 'success',
  SCHEDULED: 'success',
  COMPLETED: 'default',
  HOLD: 'warning',
  CANCELLED: 'secondary',
  NO_SHOW: 'destructive',
};

function Field({ id, label, wide, children }: { id: string; label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'grid gap-1.5 sm:col-span-2' : 'grid content-start gap-1.5'}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

const Sub = ({ children }: { children: ReactNode }) => <div className="text-xs text-muted-foreground">{children}</div>;

function ScheduleForm({ onDone }: { onDone: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState(EMPTY_FORM);
  const teachers = useQuery({
    queryKey: ['live', 'teachers', 'verified'],
    queryFn: () => liveApi.teachers({ status: 'VERIFIED', limit: 100 }),
  });
  const schedule = useMutation({
    mutationFn: () =>
      liveApi.schedule({
        teacherId: form.teacherId,
        kind: form.kind,
        title: form.title.trim(),
        subject: form.subject.trim() || undefined,
        description: form.description.trim() || undefined,
        startsAt: new Date(form.startsAt).toISOString(),
        durationMinutes: Number(form.durationMinutes),
        capacity: Number(form.capacity),
        priceInPaise: Math.round(Number(form.price) * 100),
      }),
    onSuccess: (created) => {
      toast.success(`Scheduled “${created.title}” for ${when(created.startsAt)}.`);
      void client.invalidateQueries({ queryKey: ['live'] });
      onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const max = form.kind === 'GROUP' ? 10 : 500;
  const number = (key: 'durationMinutes' | 'capacity' | 'price') => ({
    id: `class-${key}`,
    type: 'number',
    required: true,
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: Number(e.target.value) }),
  });

  return (
    <Card className="grid gap-3 p-4">
      <div>
        <h2 className="text-lg font-bold">Schedule a class</h2>
        <p className="text-sm text-muted-foreground">
          Group classes take up to 10 students, webinars up to 500. Times are in your browser’s time zone.
        </p>
      </div>
      {teachers.isError ? <ErrorState error={teachers.error} onRetry={() => void teachers.refetch()} /> : null}
      {teachers.data && !teachers.data.items.length ? (
        <p className="text-sm text-muted-foreground">Verify a teacher first, then schedule their classes here.</p>
      ) : null}
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          schedule.mutate();
        }}
      >
        <Field id="class-teacher" label="Teacher">
          <select
            id="class-teacher"
            required
            className={SELECT}
            value={form.teacherId}
            onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
          >
            <option value="">Choose a verified teacher</option>
            {teachers.data?.items.map((t) => (
              <option key={t.id} value={t.id}>
                {t.user.displayName} · {t.subjects.slice(0, 2).join(', ')}
              </option>
            ))}
          </select>
        </Field>
        <Field id="class-kind" label="Type">
          <select
            id="class-kind"
            className={SELECT}
            value={form.kind}
            onChange={(e) => {
              const kind = e.target.value as 'GROUP' | 'WEBINAR';
              setForm({ ...form, kind, capacity: kind === 'GROUP' ? 10 : 200 });
            }}
          >
            <option value="GROUP">Group class (up to 10)</option>
            <option value="WEBINAR">Webinar (up to 500)</option>
          </select>
        </Field>
        <Field id="class-title" label="Title" wide>
          <Input
            id="class-title"
            required
            minLength={5}
            maxLength={120}
            placeholder="SSLC Physics: electromagnetic induction revision"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </Field>
        <Field id="class-subject" label="Subject">
          <Input id="class-subject" maxLength={60} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        </Field>
        <Field id="class-starts" label="Starts at">
          <Input id="class-starts" required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
        </Field>
        <Field id="class-durationMinutes" label="Length (minutes)">
          <Input {...number('durationMinutes')} min={30} max={180} step={15} />
        </Field>
        <Field id="class-capacity" label={`Seats (max ${max})`}>
          <Input {...number('capacity')} min={2} max={max} />
        </Field>
        <Field id="class-price" label="Price per student (₹, 0 for free)">
          <Input {...number('price')} min={0} step={1} />
        </Field>
        <Field id="class-description" label="Description" wide>
          <Textarea id="class-description" rows={3} maxLength={1500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Button type="submit" className="justify-self-start" disabled={schedule.isPending}>
          {schedule.isPending ? 'Scheduling…' : 'Schedule class'}
        </Button>
      </form>
    </Card>
  );
}

function CancelDialog({ session, onClose }: { session: LiveSession; onClose: () => void }) {
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: () => liveApi.cancelSession(session.id, reason.trim()),
    onSuccess: (res) => {
      toast.success(`Cancelled. ${res.bookingsCancelled} booking(s) refunded.`);
      void client.invalidateQueries({ queryKey: ['live'] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel “{session.title}”?</DialogTitle>
          <DialogDescription>Every student is refunded in full.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            cancel.mutate();
          }}
        >
          <Field id="cancel-reason" label="Reason">
            <Input id="cancel-reason" required value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Keep class
            </Button>
            <Button type="submit" variant="destructive" disabled={!reason.trim() || cancel.isPending}>
              Cancel class
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Sessions({ scope }: { scope: 'upcoming' | 'past' }) {
  const [cancelling, setCancelling] = useState<LiveSession | null>(null);
  const rows = useQuery({
    queryKey: ['live', 'sessions', scope],
    queryFn: () => liveApi.sessions({ scope, limit: 50 }),
    placeholderData: keepPreviousData,
  });
  if (rows.isPending) return <Skeleton className="h-48 w-full" />;
  if (rows.isError) return <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />;
  if (!rows.data.items.length) return <EmptyState title={scope === 'upcoming' ? 'No upcoming classes' : 'No past classes yet'} />;
  return (
    <>
      <Card className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {['Class', 'Type', 'Teacher', 'When (IST)', 'Seats', 'Price', 'Status', ''].map((h, i) => (
                <TableHead key={h || i}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.data.items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="font-medium">{s.title}</div>
                  <Sub>{s.subject}</Sub>
                </TableCell>
                <TableCell>{KIND_LABEL[s.kind]}</TableCell>
                <TableCell>{s.teacher?.user.displayName ?? '—'}</TableCell>
                <TableCell className="tabular whitespace-nowrap">{when(s.startsAt)}</TableCell>
                <TableCell className="tabular">
                  {s.booked ?? 0}/{s.capacity}
                  {scope === 'past' ? <Sub>{s.attended ?? 0} joined</Sub> : null}
                </TableCell>
                <TableCell className="tabular">{rupees(s.priceInPaise)}</TableCell>
                <TableCell>
                  <Badge variant={TONE[s.status] ?? 'secondary'}>{s.status}</Badge>
                  <Sub>{s.cancelReason}</Sub>
                </TableCell>
                <TableCell className="text-right">
                  {scope === 'upcoming' && s.status === 'SCHEDULED' ? (
                    <Button size="sm" variant="outline" onClick={() => setCancelling(s)}>
                      Cancel
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {cancelling ? <CancelDialog session={cancelling} onClose={() => setCancelling(null)} /> : null}
    </>
  );
}

function Refund({ booking }: { booking: AdminBooking }) {
  const client = useQueryClient();
  const [reference, setReference] = useState('');
  const record = useMutation({
    mutationFn: () => liveApi.refunded(booking.id, reference.trim()),
    onSuccess: () => {
      toast.success('Refund recorded.');
      void client.invalidateQueries({ queryKey: ['live'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (booking.refundStatus === 'NONE') return <>—</>;
  if (booking.refundStatus === 'PROCESSED') {
    return (
      <>
        {rupees(booking.refundInPaise)} refunded<Sub>{booking.refundReference}</Sub>
      </>
    );
  }
  return (
    <form
      className="grid min-w-44 gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        record.mutate();
      }}
    >
      <strong>{rupees(booking.refundInPaise)} due</strong>
      <Input aria-label="Refund reference" placeholder="Razorpay refund id" value={reference} onChange={(e) => setReference(e.target.value)} />
      <Button type="submit" size="sm" variant="outline" disabled={reference.trim().length < 3 || record.isPending}>
        Mark refunded
      </Button>
    </form>
  );
}

function Bookings({ refunds }: { refunds: boolean }) {
  const rows = useQuery({
    queryKey: ['live', 'bookings', refunds],
    queryFn: () => liveApi.bookings({ refundStatus: refunds ? 'PENDING' : undefined, limit: 50 }),
    placeholderData: keepPreviousData,
  });
  if (rows.isPending) return <Skeleton className="h-48 w-full" />;
  if (rows.isError) return <ErrorState error={rows.error} onRetry={() => void rows.refetch()} />;
  if (!rows.data.items.length) return <EmptyState title={refunds ? 'No refunds waiting' : 'No bookings yet'} />;
  return (
    <Card className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {['Student', 'Class', 'When (IST)', 'Paid', 'Status', 'Refund'].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.data.items.map((b) => (
            <TableRow key={b.id}>
              <TableCell>
                <div className="font-medium">{b.student.displayName ?? '—'}</div>
                <Sub>{b.student.email}</Sub>
              </TableCell>
              <TableCell>
                {b.session.title}
                <Sub>
                  {KIND_LABEL[b.session.kind]} · {b.session.teacher?.user.displayName ?? '—'}
                </Sub>
              </TableCell>
              <TableCell className="tabular whitespace-nowrap">{when(b.session.startsAt)}</TableCell>
              <TableCell className="tabular">
                {rupees(b.priceInPaise)}
                <Sub>{b.payment?.status}</Sub>
              </TableCell>
              <TableCell>
                <Badge variant={TONE[b.status] ?? 'secondary'}>{b.status}</Badge>
                <Sub>{b.cancelReason}</Sub>
              </TableCell>
              <TableCell>
                <Refund booking={b} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function LiveClassesPage() {
  const [tab, setTab] = useState<Tab>('upcoming');
  const [scheduling, setScheduling] = useState(false);

  return (
    <>
      <PageHeader
        title="Classes & bookings"
        description="Group classes, webinars and 1:1 sessions booked by students."
        actions={<Button onClick={() => setScheduling((v) => !v)}>{scheduling ? 'Close' : 'Schedule class'}</Button>}
      />
      <div className="grid gap-4">
        {scheduling ? (
          <ScheduleForm
            onDone={() => {
              setScheduling(false);
              setTab('upcoming');
            }}
          />
        ) : null}
        <div className="justify-self-start">
          <Segmented
            label="View"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'upcoming', label: 'Upcoming classes' },
              { value: 'past', label: 'Past classes' },
              { value: 'bookings', label: 'All bookings' },
              { value: 'refunds', label: 'Refunds to process' },
            ]}
          />
        </div>
        {tab === 'upcoming' || tab === 'past' ? <Sessions scope={tab} /> : <Bookings refunds={tab === 'refunds'} />}
      </div>
    </>
  );
}
