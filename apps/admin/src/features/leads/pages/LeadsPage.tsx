import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SelectField, TextField } from '@/components/common/Field';
import { StatCard } from '@/components/common/StatCard';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { cn } from '@/lib/utils';
import { leads as api, type Lead, type LeadStatus } from '../../content/api';
import { useInstitute, useInstituteWrite } from '../../organizations/useInstitute';

const COLUMNS: Array<[LeadStatus, string]> = [
  ['NEW', 'New'],
  ['CONTACTED', 'Contacted'],
  ['FOLLOW_UP', 'Follow-up'],
  ['DEMO_CLASS', 'Demo class'],
  ['ADMITTED', 'Admitted'],
  ['LOST', 'Lost'],
];

const SOURCES: Array<[string, string]> = [
  ['WALK_IN', 'Walk-in'],
  ['PHONE', 'Phone'],
  ['WHATSAPP', 'WhatsApp'],
  ['WEB_FORM', 'Web form'],
  ['QR', 'QR poster'],
  ['REFERRAL', 'Referral'],
  ['CAMPAIGN', 'Campaign'],
  ['OTHER', 'Other'],
];
const sourceLabel = (code: string) => SOURCES.find(([c]) => c === code)?.[1] ?? code;

const ACTIVITY: Record<string, string> = { CALL: 'Call', WHATSAPP: 'WhatsApp', VISIT: 'Visit', NOTE: 'Note', STATUS_CHANGE: 'Status' };

function followUp(lead: Lead) {
  if (!lead.nextFollowUpAt) return null;
  const due = new Date(lead.nextFollowUpAt);
  const today = new Date();
  const label = due.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (due.toDateString() === today.toDateString()) return { label: 'Today', tone: 'warning' as const };
  return due < today
    ? { label: `Overdue · ${label}`, tone: 'destructive' as const }
    : { label, tone: 'secondary' as const };
}

const EMPTY = { studentName: '', parentName: '', phone: '', email: '', courseInterest: '', source: 'WALK_IN', nextFollowUpAt: '' };

const submit = (write: () => void) => (e: FormEvent) => {
  e.preventDefault();
  write();
};

function NewLead({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const set = (key: keyof typeof EMPTY) => (value: string) => setForm({ ...form, [key]: value });
  const create = useInstituteWrite(
    () =>
      api.create({
        studentName: form.studentName,
        phone: form.phone,
        source: form.source,
        ...(form.parentName ? { parentName: form.parentName } : {}),
        ...(form.email ? { email: form.email } : {}),
        ...(form.courseInterest ? { courseInterest: form.courseInterest } : {}),
        ...(form.nextFollowUpAt ? { nextFollowUpAt: new Date(form.nextFollowUpAt).toISOString() } : {}),
      }),
    'Enquiry saved',
    onDone,
  );
  return (
    <Card className="p-4">
      <h2 className="text-lg font-bold">New enquiry</h2>
      <form className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={submit(() => create.mutate())}>
        <TextField label="Student name" required value={form.studentName} onValue={set('studentName')} />
        <TextField label="Parent name" value={form.parentName} onValue={set('parentName')} />
        <TextField label="Phone" type="tel" required value={form.phone} onValue={set('phone')} />
        <TextField label="Email" type="email" value={form.email} onValue={set('email')} />
        <TextField label="Interested in" placeholder="Class 10 · Maths" value={form.courseInterest} onValue={set('courseInterest')} />
        <SelectField label="Source" options={SOURCES} value={form.source} onValue={set('source')} />
        <TextField label="Next follow-up" type="date" value={form.nextFollowUpAt} onValue={set('nextFollowUpAt')} />
        <Button type="submit" className="self-end justify-self-start" disabled={create.isPending}>
          Save enquiry
        </Button>
      </form>
    </Card>
  );
}

function LeadDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { orgId } = useInstitute();
  const lead = useQuery({ queryKey: ['institute', orgId, 'lead', id], queryFn: () => api.get(id) });
  const [note, setNote] = useState('');
  const [noteType, setNoteType] = useState('CALL');
  const [email, setEmail] = useState('');
  const [admitting, setAdmitting] = useState(false);
  const update = useInstituteWrite((body: Record<string, unknown>) => api.update(id, body), 'Enquiry updated');
  const addNote = useInstituteWrite(() => api.addActivity(id, noteType, note), 'Added to timeline', () => setNote(''));
  const admit = useInstituteWrite(() => api.admit(id, email || undefined), 'Student created');
  const data = lead.data;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{data?.studentName ?? 'Enquiry'}</DialogTitle>
          <DialogDescription>
            {data ? `${data.phone}${data.email ? ` · ${data.email}` : ''}${data.parentName ? ` · Parent: ${data.parentName}` : ''}` : 'Loading'}
          </DialogDescription>
        </DialogHeader>
        {lead.isError ? <ErrorState error={lead.error} onRetry={() => void lead.refetch()} /> : null}
        {!data ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <div className="grid gap-4">
            {data.status === 'ADMITTED' ? (
              <Badge variant="success">Admitted</Badge>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <SelectField
                    label="Stage"
                    options={COLUMNS.filter(([s]) => s !== 'ADMITTED')}
                    value={data.status}
                    onValue={(status) => update.mutate({ status })}
                  />
                  <TextField
                    label="Next follow-up"
                    type="date"
                    value={data.nextFollowUpAt?.slice(0, 10) ?? ''}
                    onValue={(value) => value && update.mutate({ nextFollowUpAt: new Date(value).toISOString() })}
                  />
                </div>
                <form className="grid gap-2" onSubmit={submit(() => addNote.mutate())}>
                  <SelectField
                    label="Log activity"
                    options={['CALL', 'WHATSAPP', 'VISIT', 'NOTE'].map((t) => [t, ACTIVITY[t]])}
                    value={noteType}
                    onValue={setNoteType}
                  />
                  <Textarea aria-label="Activity details" rows={2} placeholder="What happened?" value={note} onChange={(e) => setNote(e.target.value)} />
                  <Button type="submit" variant="outline" className="justify-self-start" disabled={!note.trim() || addNote.isPending}>
                    Add to timeline
                  </Button>
                </form>
                <form className="grid gap-2 border-t pt-3" onSubmit={submit(() => setAdmitting(true))}>
                  {!data.email ? <TextField label="Student email (needed to admit)" type="email" required value={email} onValue={setEmail} /> : null}
                  <Button type="submit" className="justify-self-start" disabled={admit.isPending}>
                    Admit: create student
                  </Button>
                </form>
              </>
            )}
            <div>
              <h3 className="font-bold">Timeline</h3>
              {!data.activities.length ? <p className="text-sm text-muted-foreground">Nothing logged yet.</p> : null}
              <ul className="divide-y text-sm">
                {data.activities.map((a) => (
                  <li key={a.id} className="py-2">
                    <strong>{ACTIVITY[a.type] ?? a.type}</strong> · {a.body}
                    <div className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString('en-IN')}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <ConfirmDialog
          open={admitting}
          onOpenChange={setAdmitting}
          title={`Admit ${data?.studentName ?? 'this student'}?`}
          description="A student record is created in this institute."
          actionLabel="Admit"
          destructive={false}
          onConfirm={() => admit.mutate()}
        />
      </DialogContent>
    </Dialog>
  );
}

export function LeadsPage() {
  const { orgId } = useInstitute();
  const leads = useQuery({ queryKey: ['institute', orgId, 'leads'], queryFn: api.list });
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const rows = leads.data ?? [];
  const open = rows.filter((l) => l.status !== 'ADMITTED' && l.status !== 'LOST');
  const decided = rows.length - open.length;
  const admitted = rows.filter((l) => l.status === 'ADMITTED').length;
  const dueNow = open.filter((l) => {
    const f = followUp(l);
    return f && f.tone !== 'secondary';
  }).length;

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Track every enquiry from first contact to admission."
        actions={<Button onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'New enquiry'}</Button>}
      />
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Open" value={leads.data ? open.length : '—'} />
          <StatCard label="Follow-ups due" value={leads.data ? dueNow : '—'} />
          <StatCard label="Admitted" value={leads.data ? admitted : '—'} />
          <StatCard label="Conversion" value={decided ? `${Math.round((admitted / decided) * 100)}%` : '—'} />
        </div>
        {adding ? <NewLead onDone={() => setAdding(false)} /> : null}
        {leads.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : leads.isError ? (
          <ErrorState error={leads.error} onRetry={() => void leads.refetch()} />
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {COLUMNS.map(([status, label]) => {
              const cards = rows.filter((l) => l.status === status);
              return (
                <section key={status} aria-label={label} className="grid w-60 shrink-0 content-start gap-2 rounded-xl bg-muted p-2">
                  <h2 className="flex justify-between px-1 text-sm font-bold">
                    {label} <span className="text-muted-foreground">{cards.length}</span>
                  </h2>
                  {cards.map((lead) => {
                    const due = followUp(lead);
                    return (
                      <button key={lead.id} type="button" className="text-left" onClick={() => setSelected(lead.id)}>
                        <Card className={cn('grid gap-1 p-3 text-sm hover:border-primary')}>
                          <strong>{lead.studentName}</strong>
                          <span className="text-xs text-muted-foreground">{lead.courseInterest ?? lead.phone}</span>
                          <span className="flex flex-wrap gap-1">
                            <Badge variant="secondary">{sourceLabel(lead.source)}</Badge>
                            {due ? <Badge variant={due.tone}>{due.label}</Badge> : null}
                          </span>
                        </Card>
                      </button>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </div>
      {selected ? <LeadDialog key={selected} id={selected} onClose={() => setSelected(null)} /> : null}
    </>
  );
}
