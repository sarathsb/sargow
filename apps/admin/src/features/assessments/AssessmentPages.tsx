import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeftIcon, CopyIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormShell } from '@/components/common/FormShell';
import { LocalizedTabs } from '@/components/common/LocalizedTabs';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePermission } from '@/lib/session';
import { formatDateTime, localized } from '@/lib/utils';
import { taxonomy } from '../content/api';
import type { ContentItem, Localized } from '../content-admin/api';
import { ContentStatusBadge, VersionHistory, WorkflowActions } from '../content-admin/components';
import { ContentListPage, FilterSelect } from '../content-admin/ContentListPage';
import { TaxonomyPicker } from '../content-admin/TaxonomyPicker';
import { type AssessmentKind, duplicateAssessment, useAssessment, useSaveAssessment } from './api';
import { Builder } from './Builder';
import { AnalyticsTab, ResultsTab } from './Results';

const LABEL = { quizzes: { one: 'quiz', many: 'Quizzes', path: '/assessments/quizzes' }, mocks: { one: 'mock test', many: 'Mock tests', path: '/assessments/mocks' } };
const QUIZ_TYPES = [
  { value: 'TOPIC', label: 'Chapter quiz' },
  { value: 'SUBJECT', label: 'Subject quiz' },
  { value: 'FULL', label: 'Full syllabus' },
  { value: 'PYQ', label: 'Previous year' },
  { value: 'DAILY', label: 'Daily quiz' },
  { value: 'CURRENT_AFFAIRS', label: 'Current affairs' },
];

type Row = ContentItem & {
  isPremium: boolean;
  durationSec: number | null;
  totalMarks: number;
  quizType?: string;
  opensAt: string | null;
  closesAt: string | null;
  exam?: { name: Localized } | null;
  _count?: { questions: number; attempts: number };
};

function columns(kind: AssessmentKind): ColumnDef<Row, unknown>[] {
  return [
    {
      id: 'shape',
      accessorFn: (r) => r._count?.questions ?? 0,
      header: 'Questions',
      meta: { label: 'Questions' },
      cell: ({ row: { original: r } }) => (
        <span className="text-sm tabular">
          <Link to={`${LABEL[kind].path}/${r.id}?tab=questions`} className="font-semibold text-primary hover:underline" onClick={(e) => e.stopPropagation()}>{r._count?.questions ?? 0} questions</Link> · {r.totalMarks} marks{r.durationSec ? ` · ${Math.round(r.durationSec / 60)} min` : ''}
          <span className="mt-0.5 flex gap-1">
            {kind === 'quizzes' && r.quizType ? <Badge variant="secondary">{QUIZ_TYPES.find((t) => t.value === r.quizType)?.label ?? r.quizType}</Badge> : null}
            {r.isPremium ? <Badge>Premium</Badge> : <Badge variant="outline">Free</Badge>}
          </span>
        </span>
      ),
    },
    { id: 'exam', accessorFn: (r) => localized(r.exam?.name), header: 'Exam', meta: { label: 'Exam' } },
    { id: 'attempts', accessorFn: (r) => r._count?.attempts ?? 0, header: 'Attempts', meta: { label: 'Attempts', align: 'right' } },
    {
      id: 'window',
      accessorFn: (r) => r.opensAt ?? '',
      header: 'Open window',
      meta: { label: 'Open window' },
      cell: ({ row: { original: r } }) =>
        r.opensAt || r.closesAt ? (
          <span className="text-xs">
            {r.opensAt ? formatDateTime(r.opensAt) : 'now'} → {r.closesAt ? formatDateTime(r.closesAt) : 'no end'}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Always open</span>
        ),
    },
  ];
}

export function AssessmentListPage({ kind }: { kind: AssessmentKind }) {
  const l = LABEL[kind];
  return (
    <ContentListPage<Row>
      key={kind}
      kind={kind}
      title={l.many}
      description={kind === 'quizzes' ? 'Chapter, subject, previous-year and daily quizzes.' : 'Full-length timed tests with sections and negative marking.'}
      newPath={`${l.path}/new`}
      editPath={(r) => `${l.path}/${r.id}`}
      extraColumns={columns(kind)}
      showLanguage={false}
      reorderable={kind === 'quizzes'}
      readPermission="question.read"
      createPermission="quiz.create"
      extraFilters={kind === 'quizzes' ? (list) => <FilterSelect label="Type" value={list.params.filters.type} options={QUIZ_TYPES} onChange={(v) => list.setFilter('type', v)} /> : undefined}
    />
  );
}

const loc = z.object({ en: z.string().max(300), ml: z.string().max(300), hi: z.string().max(300) });
const schema = z
  .object({
    title: loc.refine((v) => v.en.trim().length > 0, { message: 'English title is required', path: ['en'] }),
    description: z.object({ en: z.string().max(2000), ml: z.string().max(2000), hi: z.string().max(2000) }),
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase words joined by dashes').max(120),
    tax: z.object({ examId: z.string(), subjectId: z.string(), topicId: z.string() }),
    quizType: z.string(),
    dailyDate: z.string(),
    paperType: z.string(),
    paperYear: z.string().regex(/^((19|20)\d{2})?$/, 'A year, e.g. 2025'),
    isPremium: z.boolean(),
    durationMin: z.string().regex(/^\d{0,3}$/, 'Minutes as a number'),
    negativeMark: z.string().regex(/^(\d(\.\d{1,2})?)?$/, 'e.g. 0.33'),
    maxAttempts: z.string().regex(/^\d{0,3}$/, 'A number'),
    opensAt: z.string(),
    closesAt: z.string(),
    kind: z.enum(['quizzes', 'mocks']),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'mocks' && !v.tax.examId) ctx.addIssue({ code: 'custom', path: ['tax'], message: 'Choose the exam' });
    if (v.kind === 'mocks' && !v.durationMin) ctx.addIssue({ code: 'custom', path: ['durationMin'], message: 'A mock test needs a time limit' });
    if (v.durationMin && Number(v.durationMin) < 1) ctx.addIssue({ code: 'custom', path: ['durationMin'], message: 'At least 1 minute' });
    if (v.kind === 'quizzes' && ['DAILY', 'CURRENT_AFFAIRS'].includes(v.quizType) && !v.dailyDate) ctx.addIssue({ code: 'custom', path: ['dailyDate'], message: 'Choose the day this quiz is for' });
    if (v.opensAt && v.closesAt && v.opensAt >= v.closesAt) ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Must be after it opens' });
  });
type Values = z.infer<typeof schema>;
const full = (v: Localized | null | undefined) => ({ en: v?.en ?? '', ml: v?.ml ?? '', hi: v?.hi ?? '' });
const clean = (v: { en: string; ml: string; hi: string }) => Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim()));
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

export function AssessmentEditorPage({ kind }: { kind: AssessmentKind }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? (id ? 'questions' : 'settings');
  const l = LABEL[kind];
  const a = useAssessment(kind, id);
  const save = useSaveAssessment(kind);
  const canEdit = usePermission('quiz.create');
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: full(null), description: full(null), slug: '', tax: { examId: '', subjectId: '', topicId: '' }, quizType: 'TOPIC', dailyDate: '', paperType: '', paperYear: '', isPremium: kind === 'mocks', durationMin: '', negativeMark: '', maxAttempts: '', opensAt: '', closesAt: '', kind },
  });
  const { errors } = form.formState;
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams, staleTime: 300_000, enabled: kind === 'mocks' });

  useEffect(() => {
    const d = a.data;
    if (!d) return;
    form.reset({
      title: full(d.title),
      description: full(d.description),
      slug: d.slug,
      tax: { examId: d.examId ?? '', subjectId: d.subjectId ?? '', topicId: d.topicId ?? '' },
      quizType: d.quizType ?? 'TOPIC',
      dailyDate: d.dailyDate ? d.dailyDate.slice(0, 10) : '',
      paperType: d.paperType ?? '',
      paperYear: d.paperYear ? String(d.paperYear) : '',
      isPremium: d.isPremium,
      durationMin: d.durationSec ? String(Math.round(d.durationSec / 60)) : '',
      negativeMark: d.negativeMark ? String(Number(d.negativeMark)) : '',
      maxAttempts: d.maxAttempts ? String(d.maxAttempts) : '',
      opensAt: toLocal(d.opensAt),
      closesAt: toLocal(d.closesAt),
      kind,
    });
  }, [a.data, form, kind]);

  if (id && a.isPending) return <Skeleton className="h-96" />;
  if (id && a.isError) return <ErrorState error={a.error} onRetry={() => a.refetch()} />;
  const w = form.watch();
  const d = a.data;

  const onSubmit = async (v: Values) => {
    const body: Record<string, unknown> = {
      title: clean(v.title),
      description: Object.keys(clean(v.description)).length ? clean(v.description) : id ? null : undefined,
      slug: v.slug,
      examId: v.tax.examId || null,
      isPremium: v.isPremium,
      durationSec: v.durationMin ? Number(v.durationMin) * 60 : null,
      negativeMark: v.negativeMark ? Number(v.negativeMark) : null,
      maxAttempts: v.maxAttempts ? Number(v.maxAttempts) : null,
      opensAt: v.opensAt ? new Date(v.opensAt).toISOString() : null,
      closesAt: v.closesAt ? new Date(v.closesAt).toISOString() : null,
    };
    if (kind === 'quizzes') Object.assign(body, { subjectId: v.tax.subjectId || null, topicId: v.tax.topicId || null, quizType: v.quizType, isDaily: v.quizType === 'DAILY', dailyDate: ['DAILY', 'CURRENT_AFFAIRS'].includes(v.quizType) ? v.dailyDate : null });
    else Object.assign(body, { paperType: v.paperType || null, paperYear: v.paperYear ? Number(v.paperYear) : null });
    if (!id) Object.keys(body).forEach((k) => body[k] === null && delete body[k]);
    try {
      const saved = await save.mutateAsync({ id, body });
      toast.success(id ? 'Settings saved' : `Draft ${l.one} created; now add questions`);
      if (!id) navigate(`${l.path}/${saved.id}?tab=questions`, { replace: true });
      else a.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
      throw e;
    }
  };

  const settings = (
    <FormShell form={form} draftKey={`${kind}:${id ?? 'new'}`} onSubmit={onSubmit} submitLabel={id ? 'Save settings' : `Create ${l.one}`}>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="grid gap-4 p-5">
          <LocalizedTabs filled={{ en: Boolean(w.title.en), ml: Boolean(w.title.ml), hi: Boolean(w.title.hi) }}>
            {(lc) => (
              <div className="grid gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor={`atitle-${lc}`}>Title</Label>
                  <Input id={`atitle-${lc}`} {...form.register(`title.${lc}`)} />
                  {errors.title?.[lc] ? <p className="text-xs text-destructive">{errors.title[lc]?.message}</p> : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`adesc-${lc}`}>Instructions for learners</Label>
                  <Textarea id={`adesc-${lc}`} rows={3} {...form.register(`description.${lc}`)} />
                </div>
              </div>
            )}
          </LocalizedTabs>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="durationMin">Time limit (minutes)</Label>
              <Input id="durationMin" inputMode="numeric" placeholder={kind === 'quizzes' ? 'No limit' : ''} {...form.register('durationMin')} />
              {errors.durationMin ? <p className="text-xs text-destructive">{errors.durationMin.message}</p> : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="negativeMark">Negative mark per wrong answer</Label>
              <Input id="negativeMark" inputMode="decimal" placeholder="0" {...form.register('negativeMark')} />
              {errors.negativeMark ? <p className="text-xs text-destructive">{errors.negativeMark.message}</p> : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="maxAttempts">Attempts allowed</Label>
              <Input id="maxAttempts" inputMode="numeric" placeholder="Unlimited" {...form.register('maxAttempts')} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="opensAt">Opens</Label>
              <Input id="opensAt" type="datetime-local" {...form.register('opensAt')} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="closesAt">Closes</Label>
              <Input id="closesAt" type="datetime-local" {...form.register('closesAt')} />
              {errors.closesAt ? <p className="text-xs text-destructive">{errors.closesAt.message}</p> : null}
            </div>
          </div>
        </Card>
        <Card className="grid content-start gap-3 p-5">
          <p className="font-semibold">Settings</p>
          <div className="grid gap-1.5">
            <Label htmlFor="aslug">Slug</Label>
            <Input id="aslug" {...form.register('slug')} />
            {errors.slug ? <p className="text-xs text-destructive">{errors.slug.message}</p> : null}
          </div>
          {kind === 'quizzes' ? (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="quizType">Type</Label>
                <Controller control={form.control} name="quizType" render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="quizType"><SelectValue /></SelectTrigger>
                    <SelectContent>{QUIZ_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                )} />
              </div>
              {['DAILY', 'CURRENT_AFFAIRS'].includes(w.quizType) ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="dailyDate">Quiz date</Label>
                  <Input id="dailyDate" type="date" aria-invalid={Boolean(errors.dailyDate)} {...form.register('dailyDate')} />
                  {errors.dailyDate ? <p className="text-xs text-destructive">{errors.dailyDate.message}</p> : <p className="text-xs text-muted-foreground">{w.quizType === 'DAILY' ? 'The app shows it as the daily quiz on this day only.' : 'The app shows it from this day for a week, until a newer one.'}</p>}
                </div>
              ) : null}
              <Controller control={form.control} name="tax" render={({ field }) => <TaxonomyPicker value={field.value} onChange={field.onChange} error={errors.tax?.message} />} />
            </>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="mexam">Exam</Label>
              <Controller control={form.control} name="tax" render={({ field }) => (
                <Select value={field.value.examId || undefined} onValueChange={(examId) => field.onChange({ examId, subjectId: '', topicId: '' })}>
                  <SelectTrigger id="mexam" aria-invalid={Boolean(errors.tax)}><SelectValue placeholder="Choose the exam" /></SelectTrigger>
                  <SelectContent>{(exams.data ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{localized(e.name)}</SelectItem>)}</SelectContent>
                </Select>
              )} />
              {errors.tax ? <p className="text-xs text-destructive">{errors.tax.message}</p> : null}
              <Label htmlFor="paperType">Exam paper</Label>
              <select id="paperType" className="h-9 rounded-md border bg-background px-2 text-sm" {...form.register('paperType')}>
                <option value="">Not a paper (ordinary mock test)</option>
                <option value="PREVIOUS">Previous year paper</option>
                <option value="MODEL">Model paper</option>
              </select>
              <Label htmlFor="paperYear">Paper year</Label>
              <Input id="paperYear" inputMode="numeric" placeholder="2025" {...form.register('paperYear')} />
              {errors.paperYear ? <p className="text-xs text-destructive">{errors.paperYear.message}</p> : null}
            </div>
          )}
          <Controller control={form.control} name="isPremium" render={({ field }) => (
            <label className="flex items-center gap-2 text-sm font-semibold">
              <Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(Boolean(c))} /> Premium only
            </label>
          )} />
        </Card>
      </div>
    </FormShell>
  );

  return (
    <PermissionGate permission={id ? 'question.read' : 'quiz.create'} page>
      <Link to={l.path} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All {l.many.toLowerCase()}
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{id ? w.title.en || 'Untitled' : `New ${l.one}`}</h1>
        {d ? <ContentStatusBadge status={d.status} scheduledAt={d.scheduledAt} /> : null}
        {d ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button variant="outline" size="sm" onClick={async () => {
                try {
                  const copy = await duplicateAssessment(kind, d.id);
                  toast.success('Copied as a new draft');
                  navigate(`${l.path}/${copy.id}?tab=settings`);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Could not duplicate');
                }
              }}>
                <CopyIcon /> Duplicate
              </Button>
            ) : null}
            <VersionHistory kind={kind} id={d.id} />
            <WorkflowActions kind={kind} item={d} disabled={form.formState.isDirty} />
          </div>
        ) : null}
      </div>
      {d ? (
        <Tabs value={tab} onValueChange={(t) => setSp((p) => { const n = new URLSearchParams(p); n.set('tab', t); return n; }, { replace: true })}>
          <TabsList>
            <TabsTrigger value="questions">Questions</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="results">Results</TabsTrigger>
            <TabsTrigger value="analytics">Question analytics</TabsTrigger>
          </TabsList>
          <TabsContent value="questions">
            <Builder kind={kind} a={d} onRules={(rules) => save.mutate({ id: d.id, body: { buildRules: rules } })} />
          </TabsContent>
          <TabsContent value="settings">{settings}</TabsContent>
          <TabsContent value="results">
            <ResultsTab kind={kind} id={d.id} />
          </TabsContent>
          <TabsContent value="analytics">
            <AnalyticsTab kind={kind} id={d.id} />
          </TabsContent>
        </Tabs>
      ) : (
        settings
      )}
    </PermissionGate>
  );
}
