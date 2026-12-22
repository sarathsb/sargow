import { useQuery } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, ExternalLinkIcon, Loader2Icon, LockIcon, PlusIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Checkbox, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { localized } from '@/lib/utils';
import { taxonomy } from '../content/api';
import { type Assessment, type AssessmentKind, generate, type Item, type PickQuestion, type Rule, type Section, usePicker, useSaveItems } from './api';

const ANY = '__any';
const DIFF: Record<string, 'success' | 'warning' | 'destructive'> = { EASY: 'success', MEDIUM: 'warning', HARD: 'destructive' };

function QuestionLine({ q }: { q: PickQuestion }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="line-clamp-2 text-sm">{localized(q.stem)}</span>
      <span className="mt-0.5 flex flex-wrap gap-1 text-xs text-muted-foreground">
        <Badge variant={DIFF[q.difficulty]}>{q.difficulty.toLowerCase()}</Badge>
        {q.topic ? <span>{localized(q.topic.name)}</span> : q.subject ? <span>{localized(q.subject.name)}</span> : null}
        {q.year ? <span>· {q.year}</span> : null}
      </span>
    </span>
  );
}

function useSubjectsTopics(examId: string | null, subjectId?: string) {
  const subjects = useQuery({ queryKey: ['admin', 'taxonomy', 'subjects', examId], queryFn: () => taxonomy.subjects(examId!), enabled: Boolean(examId) });
  const topics = useQuery({ queryKey: ['admin', 'taxonomy', 'topics', subjectId], queryFn: () => taxonomy.topics(subjectId!), enabled: Boolean(subjectId) });
  return { subjects: subjects.data ?? [], topics: topics.data ?? [] };
}

function Pick({ label, value, items, onChange, disabled }: { label: string; value?: string; items: Array<{ id?: string; value?: string; name: unknown }>; onChange: (v?: string) => void; disabled?: boolean }) {
  return (
    <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? undefined : v)} disabled={disabled}>
      <SelectTrigger className="h-8 w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{label}: any</SelectItem>
        {items.map((i) => (
          <SelectItem key={i.id ?? i.value} value={(i.id ?? i.value)!}>
            {localized(i.name)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
const DIFFS = [{ value: 'EASY', name: 'Easy' }, { value: 'MEDIUM', name: 'Medium' }, { value: 'HARD', name: 'Hard' }];

/** Search published questions of the exam and add the ticked ones. */
function PickerDialog({ kind, a, taken, onAdd, onClose }: { kind: AssessmentKind; a: Assessment; taken: Set<string>; onAdd: (q: PickQuestion[]) => void; onClose: () => void }) {
  const [f, setF] = useState<{ search?: string; subjectId?: string; topicId?: string; difficulty?: string; page: number }>({ page: 1 });
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Map<string, PickQuestion>>(new Map());
  const { subjects, topics } = useSubjectsTopics(a.examId, f.subjectId);
  useEffect(() => {
    const t = window.setTimeout(() => setF((p) => ({ ...p, search: search || undefined, page: 1 })), 300);
    return () => window.clearTimeout(t);
  }, [search]);
  const q = usePicker(kind, a.id, { ...f, limit: 20 }, true);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add questions</DialogTitle>
          <DialogDescription>Published questions from this exam. Ones already in the test are greyed out.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Input className="h-8 w-56" placeholder="Search question text" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search questions" />
          <Pick label="Subject" value={f.subjectId} items={subjects} onChange={(v) => setF({ ...f, subjectId: v, topicId: undefined, page: 1 })} />
          <Pick label="Chapter" value={f.topicId} items={topics} onChange={(v) => setF({ ...f, topicId: v, page: 1 })} disabled={!f.subjectId} />
          <Pick label="Difficulty" value={f.difficulty} items={DIFFS} onChange={(v) => setF({ ...f, difficulty: v, page: 1 })} />
        </div>
        <div className="max-h-[50vh] overflow-y-auto rounded-md border">
          {q.isPending ? (
            <Skeleton className="m-3 h-40" />
          ) : !q.data?.items.length ? (
            <EmptyState title="No published questions match" />
          ) : (
            <ul className="divide-y">
              {q.data.items.map((qq) => {
                const already = taken.has(qq.id);
                return (
                  <li key={qq.id} className={already ? 'opacity-50' : ''}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2">
                      <Checkbox
                        className="mt-1"
                        disabled={already}
                        checked={already || picked.has(qq.id)}
                        onCheckedChange={(c) => {
                          const next = new Map(picked);
                          if (c) next.set(qq.id, qq);
                          else next.delete(qq.id);
                          setPicked(next);
                        }}
                        aria-label={`Select: ${localized(qq.stem).slice(0, 40)}`}
                      />
                      <QuestionLine q={qq} />
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <DialogFooter className="items-center">
          <span className="mr-auto text-xs text-muted-foreground">
            Page {q.data?.meta.page ?? 1} of {Math.max(q.data?.meta.totalPages ?? 1, 1)}
            <Button variant="ghost" size="sm" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>Previous</Button>
            <Button variant="ghost" size="sm" disabled={!q.data || f.page >= q.data.meta.totalPages} onClick={() => setF({ ...f, page: f.page + 1 })}>Next</Button>
          </span>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!picked.size} onClick={() => onAdd([...picked.values()])}>Add {picked.size || ''}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Topic and difficulty mix: rules pick random published questions as a proposal. */
function RulesDialog({ kind, a, taken, onAdd, onClose }: { kind: AssessmentKind; a: Assessment; taken: Set<string>; onAdd: (q: PickQuestion[], rules: Rule[]) => void; onClose: () => void }) {
  const [rules, setRules] = useState<Rule[]>(a.buildRules?.length ? a.buildRules : [{ count: 10 }]);
  const [result, setResult] = useState<Awaited<ReturnType<typeof generate>> | null>(null);
  const [busy, setBusy] = useState(false);
  const { subjects } = useSubjectsTopics(a.examId);
  const run = async () => {
    setBusy(true);
    try {
      setResult(await generate(kind, a.id, rules, [...taken]));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not pick questions');
    } finally {
      setBusy(false);
    }
  };
  const total = result?.groups.reduce((t, g) => t + g.questions.length, 0) ?? 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pick by rules</DialogTitle>
          <DialogDescription>Say how many questions to take from each subject and difficulty. You see the pick before anything is added.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {rules.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Input
                type="number"
                min={1}
                max={100}
                className="h-8 w-20"
                aria-label={`Rule ${i + 1} count`}
                value={r.count}
                onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, count: Math.max(1, Math.min(100, Number(e.target.value) || 1)) } : x)))}
              />
              <span className="text-sm text-muted-foreground">questions from</span>
              <Pick label="Subject" value={r.subjectId} items={subjects} onChange={(v) => setRules(rules.map((x, j) => (j === i ? { ...x, subjectId: v, topicId: undefined } : x)))} />
              <Pick label="Difficulty" value={r.difficulty} items={DIFFS} onChange={(v) => setRules(rules.map((x, j) => (j === i ? { ...x, difficulty: v as Rule['difficulty'] } : x)))} />
              <Input
                className="h-8 w-36"
                aria-label={`Rule ${i + 1} paper code`}
                placeholder="Paper code"
                maxLength={64}
                value={r.paperCode ?? ''}
                onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, paperCode: e.target.value.trim() || undefined } : x)))}
              />
              <Button variant="ghost" size="icon-sm" aria-label={`Remove rule ${i + 1}`} disabled={rules.length === 1} onClick={() => setRules(rules.filter((_, j) => j !== i))}>
                <Trash2Icon />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="justify-self-start" disabled={rules.length >= 20} onClick={() => setRules([...rules, { count: 5 }])}>
            <PlusIcon /> Add rule
          </Button>
        </div>
        {result ? (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            Picked {total} question{total === 1 ? '' : 's'}.
            {result.shortfall ? <span className="text-warning"> {result.shortfall} short: not enough published questions match.</span> : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" disabled={busy} onClick={run}>
            {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />} {result ? 'Pick again' : 'Pick questions'}
          </Button>
          <Button disabled={!total} onClick={() => result && onAdd(result.groups.flatMap((g) => g.questions), rules)}>Add {total || ''}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const newSection = (n: number): Section => ({ title: { en: `Section ${n}` }, durationSec: null, questions: [] });

/** Sections and questions of a quiz or mock test. */
export function Builder({ kind, a, onRules }: { kind: AssessmentKind; a: Assessment; onRules: (rules: Rule[]) => void }) {
  const initial = useMemo<Section[]>(() => {
    const s = a.sections.map((x) => ({ ...x }));
    if (a.unsectioned.length) s.push({ title: { en: 'Questions' }, durationSec: null, questions: a.unsectioned });
    return s.length ? s : [newSection(1)];
  }, [a]);
  const [sections, setSections] = useState<Section[]>(initial);
  const [dialog, setDialog] = useState<{ type: 'pick' | 'rules'; section: number } | null>(null);
  const save = useSaveItems(kind, a.id);
  // Take fresh server data, but never throw away unsaved local changes.
  const prevInitial = useRef(initial);
  useEffect(() => {
    setSections((cur) => (JSON.stringify(cur) === JSON.stringify(prevInitial.current) ? initial : cur));
    prevInitial.current = initial;
  }, [initial]);

  const dirty = JSON.stringify(sections) !== JSON.stringify(initial);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  const locked = a.status === 'PUBLISHED' ? 'Unpublish this test before changing its questions.' : a.attempts > 0 ? `${a.attempts} attempt${a.attempts === 1 ? '' : 's'} already made. Duplicate the test to change questions, so results stay comparable.` : null;
  const taken = new Set(sections.flatMap((s) => s.questions.map((q) => q.question.id)));
  const totalQ = taken.size;
  const totalMarks = sections.reduce((t, s) => t + s.questions.reduce((m, q) => m + q.marks, 0), 0);

  const patch = (i: number, fn: (s: Section) => Section) => setSections(sections.map((s, j) => (j === i ? fn(s) : s)));
  const moveQ = (si: number, qi: number, d: -1 | 1) =>
    patch(si, (s) => {
      const qs = [...s.questions];
      [qs[qi], qs[qi + d]] = [qs[qi + d], qs[qi]];
      return { ...s, questions: qs };
    });
  const add = (si: number, qs: PickQuestion[]) => patch(si, (s) => ({ ...s, questions: [...s.questions, ...qs.filter((q) => !taken.has(q.id)).map((q): Item => ({ question: q, marks: 1 }))] }));

  return (
    <div className="grid gap-4">
      {locked ? (
        <p className="flex items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          <LockIcon className="size-4" /> {locked}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground tabular">
          {totalQ} questions · {totalMarks} marks{a.negativeMark ? ` · −${a.negativeMark} per wrong answer` : ''}
        </span>
        <a href="/content/questions" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
          <ExternalLinkIcon className="size-3" /> Question bank
        </a>
        <a href="/content/questions/new" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" title="Write a new question with its answer, then come back and use Add questions">
          <PlusIcon className="size-3" /> New question
        </a>
        {!locked ? (
          <span className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setSections([...sections, newSection(sections.length + 1)])} disabled={sections.length >= 10}>
              <PlusIcon /> Section
            </Button>
            <Button size="sm" disabled={!dirty || save.isPending || totalQ === 0} onClick={() => save.mutate(sections)}>
              {save.isPending ? <Loader2Icon className="animate-spin" /> : null} Save questions
            </Button>
          </span>
        ) : null}
      </div>

      {sections.map((s, si) => (
        <Card key={si} className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
            <Input
              className="h-8 w-56 font-semibold"
              aria-label={`Section ${si + 1} title`}
              value={s.title.en ?? ''}
              disabled={Boolean(locked)}
              onChange={(e) => patch(si, (x) => ({ ...x, title: { ...x.title, en: e.target.value } }))}
            />
            <Label className="text-xs text-muted-foreground" htmlFor={`sec-time-${si}`}>Timer (min)</Label>
            <Input
              id={`sec-time-${si}`}
              className="h-8 w-20"
              inputMode="numeric"
              placeholder="—"
              disabled={Boolean(locked)}
              value={s.durationSec ? String(s.durationSec / 60) : ''}
              onChange={(e) => {
                const m = Number(e.target.value);
                patch(si, (x) => ({ ...x, durationSec: m >= 1 ? Math.round(m * 60) : null }));
              }}
            />
            <span className="text-xs text-muted-foreground">{s.questions.length} questions</span>
            {!locked ? (
              <span className="ml-auto flex gap-1">
                <Button variant="outline" size="sm" onClick={() => setDialog({ type: 'pick', section: si })}>
                  <PlusIcon /> Add questions
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDialog({ type: 'rules', section: si })}>
                  <SparklesIcon /> Pick by rules
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Remove section ${si + 1}`} disabled={sections.length === 1} onClick={() => setSections(sections.filter((_, j) => j !== si))}>
                  <Trash2Icon />
                </Button>
              </span>
            ) : null}
          </div>
          {s.questions.length ? (
            <ol className="divide-y">
              {s.questions.map((it, qi) => (
                <li key={it.question.id} className="flex items-start gap-2 px-3 py-2">
                  <span className="mt-0.5 w-6 text-right text-xs font-bold text-muted-foreground tabular">{qi + 1}</span>
                  <QuestionLine q={it.question} />
                  <a
                    href={`/content/questions/${it.question.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    title="Opens the question with its options and correct answer, in a new tab"
                  >
                    <ExternalLinkIcon className="size-3" /> View / edit answer
                  </a>
                  <Input
                    className="h-8 w-16"
                    type="number"
                    min={1}
                    max={10}
                    aria-label="Marks"
                    title="Marks"
                    disabled={Boolean(locked)}
                    value={it.marks}
                    onChange={(e) => patch(si, (x) => ({ ...x, questions: x.questions.map((q, j) => (j === qi ? { ...q, marks: Math.max(1, Math.min(10, Number(e.target.value) || 1)) } : q)) }))}
                  />
                  {!locked ? (
                    <span className="flex">
                      <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={qi === 0} onClick={() => moveQ(si, qi, -1)}><ArrowUpIcon /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={qi === s.questions.length - 1} onClick={() => moveQ(si, qi, 1)}><ArrowDownIcon /></Button>
                      <Button variant="ghost" size="icon-sm" aria-label="Remove question" onClick={() => patch(si, (x) => ({ ...x, questions: x.questions.filter((_, j) => j !== qi) }))}><Trash2Icon /></Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState title="No questions in this section" description="Add them one by one, or pick by rules." className="py-8" />
          )}
        </Card>
      ))}

      {dialog?.type === 'pick' ? <PickerDialog kind={kind} a={a} taken={taken} onClose={() => setDialog(null)} onAdd={(qs) => { add(dialog.section, qs); setDialog(null); }} /> : null}
      {dialog?.type === 'rules' ? (
        <RulesDialog
          kind={kind}
          a={a}
          taken={taken}
          onClose={() => setDialog(null)}
          onAdd={(qs, rules) => {
            add(dialog.section, qs);
            onRules(rules);
            setDialog(null);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.state === 'blocked' && blocker.reset()}
        title="Leave without saving questions?"
        description="Your question changes will be lost."
        actionLabel="Leave"
        onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
      />
    </div>
  );
}
