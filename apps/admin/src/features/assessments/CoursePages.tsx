import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormShell } from '@/components/common/FormShell';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api, toQuery, type Paged } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { formatDateTime, localized } from '@/lib/utils';
import { taxonomy } from '../content/api';
import type { ContentItem, Localized } from '../content-admin/api';
import { ContentStatusBadge, VersionHistory, WorkflowActions } from '../content-admin/components';
import { ContentListPage } from '../content-admin/ContentListPage';

type LessonKind = 'MATERIAL' | 'QUIZ' | 'MOCK_TEST' | 'LIVE_SESSION' | 'VIDEO';
type Lesson = { title: Localized; kind: LessonKind; refId?: string | null; refLabel?: string; videoUrl?: string | null; durationMin?: number | null; isPreview: boolean };
type Module = { title: Localized; lessons: Lesson[] };
type Cohort = { id: string; name: string; startsAt: string; endsAt: string; capacity: number | null; _count: { enrollments: number } };
type Course = ContentItem & {
  slug: string;
  description: Localized | null;
  examId: string | null;
  level: string | null;
  coverUrl: string | null;
  priceInPaise: number | null;
  includedInPlanIds: string[];
  modules: Array<Module & { id: string }>;
  cohorts: Cohort[];
  _count: { enrollments: number };
  exam?: { name: Localized } | null;
};
const opts = { skipOrgHeader: true } as const;
const inr = (p: number | null) => (p === null ? 'Plans only' : `₹${(p / 100).toLocaleString('en-IN')}`);
const KINDS: Array<{ value: LessonKind; label: string; content?: 'materials' | 'quizzes' | 'mocks' }> = [
  { value: 'MATERIAL', label: 'Study material', content: 'materials' },
  { value: 'QUIZ', label: 'Quiz', content: 'quizzes' },
  { value: 'MOCK_TEST', label: 'Mock test', content: 'mocks' },
  { value: 'LIVE_SESSION', label: 'Live class' },
  { value: 'VIDEO', label: 'Video link' },
];

const listColumns: ColumnDef<Course, unknown>[] = [
  { id: 'price', accessorFn: (r) => r.priceInPaise ?? 0, header: 'Price', meta: { label: 'Price' }, cell: ({ row }) => <span className="tabular">{inr(row.original.priceInPaise)}</span> },
  { id: 'exam', accessorFn: (r) => localized(r.exam?.name), header: 'Exam', meta: { label: 'Exam' } },
  {
    id: 'counts',
    accessorFn: (r) => (r as unknown as { _count: { enrollments: number } })._count.enrollments,
    header: 'Enrolled',
    meta: { label: 'Enrolled', align: 'right' },
  },
];

export function CourseListPage() {
  return (
    <ContentListPage<Course>
      kind="courses"
      title="Courses & crash courses"
      description="Paid or plan-included courses made of materials, quizzes, mock tests, live classes and videos."
      newPath="/courses/new"
      editPath={(r) => `/courses/${r.id}`}
      extraColumns={listColumns}
      showLanguage={false}
      createPermission="catalogCourse.manage"
    />
  );
}

/** Search existing content to point a lesson at. */
function RefPicker({ content, value, label, onPick }: { content: 'materials' | 'quizzes' | 'mocks'; value?: string | null; label?: string; onPick: (id: string, label: string) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const r = useQuery({
    queryKey: ['admin', 'content', content, 'pick', q],
    queryFn: () => api<Paged<ContentItem>>(`/admin/content/${content}${toQuery({ search: q || undefined, limit: 8 })}`, {}, opts),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  return (
    <div className="relative min-w-56 flex-1">
      <Input
        className="h-8"
        placeholder={value ? (label ?? 'Selected') : `Search ${content}`}
        value={q}
        aria-label="Find content"
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onChange={(e) => setQ(e.target.value)}
      />
      {open ? (
        <ul role="listbox" aria-label="Matching content" className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border bg-popover shadow-lg">
          {(r.data?.items ?? []).map((i) => (
            <li key={i.id}>
              <button type="button" role="option" aria-selected={i.id === value} className="w-full px-2 py-1.5 text-left text-sm hover:bg-accent" onMouseDown={() => { onPick(i.id, localized(i.title)); setQ(''); }}>
                {localized(i.title) || 'Untitled'} <span className="text-xs text-muted-foreground">({i.status.toLowerCase()})</span>
              </button>
            </li>
          ))}
          {r.data && !r.data.items.length ? <li className="px-2 py-1.5 text-sm text-muted-foreground">Nothing found</li> : null}
        </ul>
      ) : null}
      {value && !q ? <p className="mt-0.5 truncate text-xs text-muted-foreground">Linked: {label ?? 'saved item'}</p> : null}
    </div>
  );
}

function Outline({ course }: { course: Course }) {
  const qc = useQueryClient();
  const initial = useMemo<Module[]>(() => course.modules.map((m) => ({ title: m.title, lessons: m.lessons.map((l) => ({ ...l, isPreview: Boolean(l.isPreview) })) })), [course]);
  const [mods, setMods] = useState<Module[]>(initial);
  useEffect(() => setMods(initial), [initial]);
  const dirty = JSON.stringify(mods) !== JSON.stringify(initial);
  const save = useMutation({
    mutationFn: () =>
      api(`/admin/courses/${course.id}/outline`, {
        method: 'PUT',
        body: JSON.stringify({
          modules: mods.map((m) => ({
            title: m.title,
            lessons: m.lessons.map((l) => ({
              title: l.title,
              kind: l.kind,
              ...(l.kind === 'VIDEO' ? { videoUrl: l.videoUrl } : { refId: l.refId }),
              ...(l.durationMin ? { durationMin: l.durationMin } : {}),
              isPreview: l.isPreview,
            })),
          })),
        }),
      }, opts),
    onSuccess: () => { toast.success('Outline saved'); qc.invalidateQueries({ queryKey: ['admin', 'courses', course.id] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save the outline'),
  });
  const setM = (i: number, fn: (m: Module) => Module) => setMods(mods.map((m, j) => (j === i ? fn(m) : m)));
  const setL = (mi: number, li: number, patch: Partial<Lesson>) => setM(mi, (m) => ({ ...m, lessons: m.lessons.map((l, j) => (j === li ? { ...l, ...patch } : l)) }));
  const move = <T,>(arr: T[], i: number, d: -1 | 1) => { const a = [...arr]; [a[i], a[i + d]] = [a[i + d], a[i]]; return a; };

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">{mods.length} modules · {mods.reduce((t, m) => t + m.lessons.length, 0)} lessons</span>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setMods([...mods, { title: { en: `Module ${mods.length + 1}` }, lessons: [] }])}><PlusIcon /> Module</Button>
        <Button size="sm" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>{save.isPending ? <Loader2Icon className="animate-spin" /> : null} Save outline</Button>
      </div>
      {!mods.length ? <EmptyState title="No modules yet" description="Add a module, then lessons that point at your materials, quizzes and tests." /> : null}
      {mods.map((m, mi) => (
        <Card key={mi} className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
            <Input className="h-8 w-64 font-semibold" aria-label={`Module ${mi + 1} title`} value={m.title.en ?? ''} onChange={(e) => setM(mi, (x) => ({ ...x, title: { ...x.title, en: e.target.value } }))} />
            <span className="ml-auto flex">
              <Button variant="outline" size="sm" onClick={() => setM(mi, (x) => ({ ...x, lessons: [...x.lessons, { title: { en: '' }, kind: 'MATERIAL', isPreview: false }] }))}><PlusIcon /> Lesson</Button>
              <Button variant="ghost" size="icon-sm" aria-label="Move module up" disabled={mi === 0} onClick={() => setMods(move(mods, mi, -1))}><ArrowUpIcon /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Move module down" disabled={mi === mods.length - 1} onClick={() => setMods(move(mods, mi, 1))}><ArrowDownIcon /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Remove module" onClick={() => setMods(mods.filter((_, j) => j !== mi))}><Trash2Icon /></Button>
            </span>
          </div>
          <ul className="divide-y">
            {m.lessons.map((l, li) => {
              const k = KINDS.find((x) => x.value === l.kind)!;
              return (
                <li key={li} className="flex flex-wrap items-start gap-2 px-3 py-2">
                  <span className="mt-1.5 w-5 text-xs font-bold text-muted-foreground">{li + 1}</span>
                  <Input className="h-8 w-56" placeholder="Lesson title" aria-label="Lesson title" value={l.title.en ?? ''} onChange={(e) => setL(mi, li, { title: { ...l.title, en: e.target.value } })} />
                  <Select value={l.kind} onValueChange={(v) => setL(mi, li, { kind: v as LessonKind, refId: null, refLabel: undefined, videoUrl: null })}>
                    <SelectTrigger className="h-8 w-36" aria-label="Lesson type"><SelectValue /></SelectTrigger>
                    <SelectContent>{KINDS.map((x) => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
                  </Select>
                  {k.content ? (
                    <RefPicker content={k.content} value={l.refId} label={l.refLabel} onPick={(id, label) => setL(mi, li, { refId: id, refLabel: label, title: l.title.en ? l.title : { en: label } })} />
                  ) : l.kind === 'VIDEO' ? (
                    <Input className="h-8 min-w-56 flex-1" placeholder="https://…" aria-label="Video link" value={l.videoUrl ?? ''} onChange={(e) => setL(mi, li, { videoUrl: e.target.value })} />
                  ) : (
                    <Input className="h-8 min-w-56 flex-1" placeholder="Live class ID" aria-label="Live class ID" value={l.refId ?? ''} onChange={(e) => setL(mi, li, { refId: e.target.value.trim() })} />
                  )}
                  <Input className="h-8 w-20" inputMode="numeric" placeholder="min" aria-label="Minutes" value={l.durationMin ?? ''} onChange={(e) => setL(mi, li, { durationMin: Number(e.target.value) || null })} />
                  <label className="mt-1.5 flex items-center gap-1 text-xs font-semibold"><Checkbox checked={l.isPreview} onCheckedChange={(c) => setL(mi, li, { isPreview: Boolean(c) })} /> Free preview</label>
                  <span className="ml-auto flex">
                    <Button variant="ghost" size="icon-sm" aria-label="Move lesson up" disabled={li === 0} onClick={() => setM(mi, (x) => ({ ...x, lessons: move(x.lessons, li, -1) }))}><ArrowUpIcon /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Move lesson down" disabled={li === m.lessons.length - 1} onClick={() => setM(mi, (x) => ({ ...x, lessons: move(x.lessons, li, 1) }))}><ArrowDownIcon /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Remove lesson" onClick={() => setM(mi, (x) => ({ ...x, lessons: x.lessons.filter((_, j) => j !== li) }))}><Trash2Icon /></Button>
                  </span>
                </li>
              );
            })}
            {!m.lessons.length ? <li className="px-3 py-3 text-sm text-muted-foreground">No lessons yet.</li> : null}
          </ul>
        </Card>
      ))}
    </div>
  );
}

function Cohorts({ course }: { course: Course }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Partial<Cohort> | null>(null);
  const toLocal = (iso?: string) => (iso ? iso.slice(0, 10) : '');
  const save = useMutation({
    mutationFn: (c: Partial<Cohort>) =>
      api(c.id ? `/admin/courses/${course.id}/cohorts/${c.id}` : `/admin/courses/${course.id}/cohorts`, {
        method: c.id ? 'PATCH' : 'POST',
        body: JSON.stringify({ name: c.name, startsAt: new Date(`${toLocal(c.startsAt)}T00:00:00`).toISOString(), endsAt: new Date(`${toLocal(c.endsAt)}T23:59:59`).toISOString(), capacity: c.capacity || null }),
      }, opts),
    onSuccess: () => { toast.success('Cohort saved'); setEdit(null); qc.invalidateQueries({ queryKey: ['admin', 'courses', course.id] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
  return (
    <div className="grid gap-3">
      <div className="flex justify-end"><Button size="sm" onClick={() => setEdit({ name: '', startsAt: '', endsAt: '' })}><PlusIcon /> Cohort</Button></div>
      {!course.cohorts.length ? (
        <EmptyState title="No cohorts" description="Add a cohort when the course runs on fixed dates (e.g. a crash course batch)." />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Runs</TableHead><TableHead className="text-right">Seats</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {course.cohorts.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-semibold">{c.name}</TableCell>
                  <TableCell>{formatDateTime(c.startsAt).split(',')[0]} → {formatDateTime(c.endsAt).split(',')[0]}</TableCell>
                  <TableCell className="text-right tabular">{c._count.enrollments} / {c.capacity ?? '∞'}</TableCell>
                  <TableCell className="text-right"><Button variant="ghost" size="sm" onClick={() => setEdit(c)}>Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{edit?.id ? 'Edit cohort' : 'New cohort'}</DialogTitle></DialogHeader>
          {edit ? (
            <div className="grid gap-3">
              <div className="grid gap-1.5"><Label htmlFor="co-name">Name</Label><Input id="co-name" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label htmlFor="co-start">Starts</Label><Input id="co-start" type="date" value={toLocal(edit.startsAt)} onChange={(e) => setEdit({ ...edit, startsAt: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label htmlFor="co-end">Ends</Label><Input id="co-end" type="date" value={toLocal(edit.endsAt)} onChange={(e) => setEdit({ ...edit, endsAt: e.target.value })} /></div>
              </div>
              <div className="grid gap-1.5"><Label htmlFor="co-cap">Seats (empty = unlimited)</Label><Input id="co-cap" inputMode="numeric" value={edit.capacity ?? ''} onChange={(e) => setEdit({ ...edit, capacity: Number(e.target.value) || null })} /></div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button disabled={!edit?.name?.trim() || !edit?.startsAt || !edit?.endsAt || save.isPending} onClick={() => edit && save.mutate(edit)}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type Enrollment = { id: string; status: 'ACTIVE' | 'CANCELLED'; source: string; enrolledAt: string; user: { id: string; displayName: string | null; email: string | null }; cohort: { name: string } | null };

function Enrollments({ course }: { course: Course }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [email, setEmail] = useState('');
  const [cohortId, setCohortId] = useState<string>();
  const [cancel, setCancel] = useState<Enrollment | null>(null);
  const key = ['admin', 'courses', course.id, 'enrollments', page];
  const q = useQuery({ queryKey: key, queryFn: () => api<Paged<Enrollment>>(`/admin/courses/${course.id}/enrollments?page=${page}&limit=20`, {}, opts), placeholderData: keepPreviousData });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'courses', course.id] });
  const enroll = useMutation({
    mutationFn: () => api(`/admin/courses/${course.id}/enrollments`, { method: 'POST', body: JSON.stringify({ email: email.trim(), cohortId }) }, opts),
    onSuccess: () => { toast.success('Enrolled'); setEmail(''); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not enrol'),
  });
  const doCancel = useMutation({
    mutationFn: (id: string) => api(`/admin/courses/${course.id}/enrollments/${id}/cancel`, { method: 'POST' }, opts),
    onSuccess: () => { toast.success('Enrolment cancelled'); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not cancel'),
  });
  return (
    <div className="grid gap-3">
      <Card className="flex flex-wrap items-end gap-2 p-3">
        <div className="grid gap-1.5"><Label htmlFor="en-email">Enrol a learner by email</Label><Input id="en-email" className="h-8 w-64" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {course.cohorts.length ? (
          <Select value={cohortId ?? '__none'} onValueChange={(v) => setCohortId(v === '__none' ? undefined : v)}>
            <SelectTrigger className="h-8 w-48" aria-label="Cohort"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="__none">No cohort</SelectItem>{course.cohorts.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        ) : null}
        <Button size="sm" disabled={!/.+@.+\..+/.test(email) || enroll.isPending} onClick={() => enroll.mutate()}>Enrol</Button>
        <span className="text-xs text-muted-foreground">For scholarships or offline payments. Online purchases enrol automatically.</span>
      </Card>
      <Card className="overflow-hidden">
        {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.isPending ? <Skeleton className="m-3 h-32" /> : !q.data.items.length ? <EmptyState title="Nobody enrolled yet" /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Learner</TableHead><TableHead>Cohort</TableHead><TableHead>How</TableHead><TableHead>Enrolled</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {q.data.items.map((e) => (
                <TableRow key={e.id}>
                  <TableCell><Link to={`/users/${e.user.id}`} className="font-semibold hover:underline">{e.user.displayName || e.user.email}</Link></TableCell>
                  <TableCell>{e.cohort?.name ?? '—'}</TableCell>
                  <TableCell>{e.source.toLowerCase()}</TableCell>
                  <TableCell className="tabular">{formatDateTime(e.enrolledAt)}</TableCell>
                  <TableCell><Badge variant={e.status === 'ACTIVE' ? 'success' : 'secondary'}>{e.status.toLowerCase()}</Badge></TableCell>
                  <TableCell className="text-right">{e.status === 'ACTIVE' ? <Button variant="ghost" size="sm" onClick={() => setCancel(e)}>Cancel</Button> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {q.data && q.data.meta.totalPages > 1 ? (
          <div className="flex justify-end gap-2 border-t px-3 py-2 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button variant="outline" size="sm" disabled={page >= q.data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        ) : null}
      </Card>
      <ConfirmDialog open={Boolean(cancel)} onOpenChange={(o) => !o && setCancel(null)} title="Cancel this enrolment?" description="The learner loses access. Refunds are handled under Revenue." actionLabel="Cancel enrolment" onConfirm={() => { if (cancel) doCancel.mutate(cancel.id); setCancel(null); }} />
    </div>
  );
}

const loc = z.object({ en: z.string().max(300), ml: z.string().max(300), hi: z.string().max(300) });
const schema = z.object({
  title: loc.refine((v) => v.en.trim().length > 0, { message: 'English title is required', path: ['en'] }),
  description: z.object({ en: z.string().max(5000), ml: z.string().max(5000), hi: z.string().max(5000) }),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase words joined by dashes').max(120),
  examId: z.string(),
  level: z.string().max(40),
  coverUrl: z.union([z.literal(''), z.url().startsWith('https://', 'Must start with https://')]),
  price: z.string().regex(/^(\d{1,6})?$/, 'Whole rupees'),
  plans: z.array(z.string()),
});
type Values = z.infer<typeof schema>;
const full = (v: Localized | null | undefined) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });
const clean = (v: { en: string; ml: string; hi: string }) => Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim()));

export function CourseEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'details';
  const qc = useQueryClient();
  const canEdit = usePermission('catalogCourse.manage');
  const c = useQuery({ queryKey: ['admin', 'courses', id], queryFn: () => api<Course>(`/admin/courses/${id}`, {}, opts), enabled: Boolean(id) });
  const item = useQuery({ queryKey: ['admin', 'content', 'courses', 'item', id], queryFn: () => api<ContentItem>(`/admin/content/courses/${id}`, {}, opts), enabled: Boolean(id) });
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 300_000 });
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => api<Array<{ id: string; name: Localized; priceInPaise: number }>>('/subscription/plans', {}, opts), staleTime: 300_000 });
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: full(null), description: full(null), slug: '', examId: '', level: '', coverUrl: '', price: '', plans: [] } });
  const { errors } = form.formState;
  useEffect(() => {
    const d = c.data;
    if (!d) return;
    form.reset({ title: full(d.title), description: full(d.description), slug: d.slug, examId: d.examId ?? '', level: d.level ?? '', coverUrl: d.coverUrl ?? '', price: d.priceInPaise === null ? '' : String(d.priceInPaise / 100), plans: d.includedInPlanIds });
  }, [c.data, form]);

  if (id && (c.isPending || item.isPending)) return <Skeleton className="h-96" />;
  if (id && c.isError) return <ErrorState error={c.error} onRetry={() => c.refetch()} />;
  const w = form.watch();
  const onSubmit = async (v: Values) => {
    const body = {
      title: clean(v.title),
      description: Object.keys(clean(v.description)).length ? clean(v.description) : id ? null : undefined,
      slug: v.slug,
      examId: v.examId || null,
      level: v.level || null,
      coverUrl: v.coverUrl || null,
      priceInPaise: v.price ? Number(v.price) * 100 : null,
      includedInPlanIds: v.plans,
    };
    try {
      const saved = await api<{ id: string }>(id ? `/admin/courses/${id}` : '/admin/courses', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) }, opts);
      toast.success(id ? 'Saved' : 'Draft course created');
      qc.invalidateQueries({ queryKey: ['admin', 'content', 'courses'] });
      if (!id) navigate(`/courses/${saved.id}?tab=outline`, { replace: true });
      else c.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  const details = (
    <FormShell form={form} draftKey={`course:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save details' : 'Create draft'}>
      <fieldset disabled={!canEdit} className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <LocalizedTabs filled={{ en: Boolean(w.title.en), ml: Boolean(w.title.ml), hi: Boolean(w.title.hi) }}>
            {(lc) => (
              <div className="grid gap-3">
                <div className="grid gap-1.5"><Label htmlFor={`ctitle-${lc}`}>Title</Label><Input id={`ctitle-${lc}`} {...form.register(`title.${lc}`)} />{errors.title?.[lc] ? <p className="text-xs text-destructive">{errors.title[lc]?.message}</p> : null}</div>
                <div className="grid gap-1.5"><Label htmlFor={`cdesc-${lc}`}>What learners get</Label><Textarea id={`cdesc-${lc}`} rows={5} {...form.register(`description.${lc}`)} /></div>
              </div>
            )}
          </LocalizedTabs>
        </Card>
        <Card className="grid content-start gap-3 p-5">
          <div className="grid gap-1.5"><Label htmlFor="cslug">Slug</Label><Input id="cslug" {...form.register('slug')} />{errors.slug ? <p className="text-xs text-destructive">{errors.slug.message}</p> : null}</div>
          <div className="grid gap-1.5">
            <Label htmlFor="cexam">Exam</Label>
            <Controller control={form.control} name="examId" render={({ field }) => (
              <Select value={field.value || '__none'} onValueChange={(v) => field.onChange(v === '__none' ? '' : v)}>
                <SelectTrigger id="cexam"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">Any exam</SelectItem>{(exams.data ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{localized(e.name)}</SelectItem>)}</SelectContent>
              </Select>
            )} />
          </div>
          <div className="grid gap-1.5"><Label htmlFor="clevel">Level</Label><Input id="clevel" placeholder="e.g. Beginner, Crash course" {...form.register('level')} /></div>
          <div className="grid gap-1.5"><Label htmlFor="ccover">Cover image link</Label><Input id="ccover" placeholder="https://…" {...form.register('coverUrl')} />{errors.coverUrl ? <p className="text-xs text-destructive">{errors.coverUrl.message}</p> : null}</div>
          <div className="grid gap-1.5"><Label htmlFor="cprice">Price on its own (₹, empty = plans only)</Label><Input id="cprice" inputMode="numeric" {...form.register('price')} />{errors.price ? <p className="text-xs text-destructive">{errors.price.message}</p> : null}</div>
          <div className="grid gap-1.5">
            <Label>Included in plans</Label>
            <Controller control={form.control} name="plans" render={({ field }) => (
              <div className="grid gap-1">
                {(plans.data ?? []).map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={field.value.includes(p.id)} onCheckedChange={(ch) => field.onChange(ch ? [...field.value, p.id] : field.value.filter((x) => x !== p.id))} />
                    {localized(p.name)} <span className="text-xs text-muted-foreground">₹{(p.priceInPaise / 100).toLocaleString('en-IN')}</span>
                  </label>
                ))}
                {plans.data && !plans.data.length ? <p className="text-xs text-muted-foreground">No plans yet.</p> : null}
              </div>
            )} />
          </div>
        </Card>
      </fieldset>
    </FormShell>
  );

  return (
    <PermissionGate permission={id ? 'content.read' : 'catalogCourse.manage'} page>
      <Link to="/courses" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeftIcon className="size-4" /> All courses</Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? w.title.en || 'Untitled' : 'New course'}</h1>
        {item.data ? <ContentStatusBadge status={item.data.status} scheduledAt={item.data.scheduledAt} /> : null}
        {c.data ? <Badge variant="outline">{c.data._count.enrollments} enrolled</Badge> : null}
        {item.data ? (
          <div className="ml-auto flex items-center gap-2">
            <VersionHistory kind="courses" id={item.data.id} />
            <WorkflowActions kind="courses" item={item.data} disabled={form.formState.isDirty} />
          </div>
        ) : null}
      </div>
      {c.data ? (
        <Tabs value={tab} onValueChange={(t) => setSp((p) => { const n = new URLSearchParams(p); n.set('tab', t); return n; }, { replace: true })}>
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="outline">Outline</TabsTrigger>
            <TabsTrigger value="cohorts">Cohorts</TabsTrigger>
            <TabsTrigger value="enrolments">Enrolments</TabsTrigger>
          </TabsList>
          <TabsContent value="details">{details}</TabsContent>
          <TabsContent value="outline"><Outline course={c.data} /></TabsContent>
          <TabsContent value="cohorts"><Cohorts course={c.data} /></TabsContent>
          <TabsContent value="enrolments"><Enrollments course={c.data} /></TabsContent>
        </Tabs>
      ) : details}
    </PermissionGate>
  );
}
