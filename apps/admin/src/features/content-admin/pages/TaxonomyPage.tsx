import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, EyeIcon, EyeOffIcon, PencilIcon, PlusIcon, UploadIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { cn, localized } from '@/lib/utils';
import { taxonomy } from '../../content/api';
import { ContentSectionTabs } from '../ContentSectionTabs';

type Kind = 'exams' | 'subjects' | 'topics';
type Node = {
  id: string;
  name: unknown;
  status: string;
  level?: string | null;
  _count?: { questions?: number; subjects?: number; topics?: number };
};

/** The education levels, in the order the app shows them, in plain words. */
const LEVELS: Array<{ code: string; label: string; hint: string }> = [
  { code: 'KG', label: 'Kindergarten', hint: 'LKG, UKG' },
  { code: 'LP', label: 'Lower Primary', hint: 'Classes 1 to 4' },
  { code: 'UP', label: 'Upper Primary', hint: 'Classes 5 to 7' },
  { code: 'HS', label: 'High School', hint: 'Classes 8 to 10' },
  { code: 'HSS', label: 'Higher Secondary', hint: 'Plus One and Plus Two' },
  { code: 'VHSE', label: 'Vocational Higher Secondary', hint: 'VHSE' },
  { code: 'UG', label: 'Undergraduate', hint: 'Degree courses' },
  { code: 'PG', label: 'Postgraduate', hint: 'Master courses' },
  { code: 'COMPETITIVE', label: 'Competitive exams', hint: 'PSC, SSC, banking and others' },
  { code: 'SKILL', label: 'Skills and languages', hint: 'English, German and others' },
];

const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

const WHAT: Record<Kind, { one: string; add: string }> = {
  exams: { one: 'class or exam', add: 'Add class or exam' },
  subjects: { one: 'subject', add: 'Add subject' },
  topics: { one: 'chapter', add: 'Add chapter' },
};

/** Add or rename a class, subject or chapter. New ones are published right away unless you untick it. */
function AddDialog({
  kind,
  parentId,
  node,
  defaultLevel,
  onClose,
}: {
  kind: Kind;
  parentId?: string;
  node?: Node;
  defaultLevel?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const init = (node?.name ?? {}) as Record<string, string>;
  const [name, setName] = useState({ en: init.en ?? '', ml: init.ml ?? '' });
  const [status, setStatus] = useState(node?.status ?? 'PUBLISHED');
  const [publishNow, setPublishNow] = useState(true);
  const [level, setLevel] = useState(defaultLevel ?? 'HS');
  const [slug, setSlug] = useState('');
  const save = useMutation({
    mutationFn: async () => {
      const names = Object.fromEntries(Object.entries(name).filter(([, v]) => v.trim())) as Record<string, string>;
      if (node) {
        return api(`/admin/taxonomy/${kind}/${node.id}`, { method: 'PATCH', body: JSON.stringify({ name: names, status }) });
      }
      const base = slug || slugify(name.en);
      let created: { id: string };
      if (kind === 'exams') {
        const s = slug || `${level.toLowerCase()}-${base}`.slice(0, 80);
        created = await taxonomy.createExam({ slug: s, code: s.toUpperCase().slice(0, 20), level, name: names });
      } else if (kind === 'subjects') {
        created = await taxonomy.createSubject({ examId: parentId!, slug: base, name: names });
      } else {
        created = await taxonomy.createTopic({ subjectId: parentId!, slug: base, name: names });
      }
      if (publishNow) await taxonomy.setStatus(kind, created.id, 'PUBLISHED');
      return created;
    },
    onSuccess: () => {
      toast.success(node ? 'Saved' : publishNow ? 'Added and live in the app' : 'Added as a draft');
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
  const title = node ? `Edit ${WHAT[kind].one}` : WHAT[kind].add;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {node ? 'Change the names, or hide it from the app.' : 'Learners see it in the app as soon as it is live.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {kind === 'exams' && !node ? (
            <div className="grid gap-1.5">
              <Label htmlFor="tx-level">Which level is it under?</Label>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger id="tx-level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((l) => (
                    <SelectItem key={l.code} value={l.code}>
                      {l.label} ({l.hint})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="tx-en">Name in English (required)</Label>
            <Input id="tx-en" autoFocus placeholder={kind === 'exams' ? 'For example: Class 5' : undefined} value={name.en} onChange={(e) => setName({ ...name, en: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tx-ml">Name in Malayalam (optional)</Label>
            <Input id="tx-ml" lang="ml" value={name.ml} onChange={(e) => setName({ ...name, ml: e.target.value })} />
          </div>
          {node ? (
            <div className="grid gap-1.5">
              <Label htmlFor="tx-status">Shown in the app?</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="tx-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLISHED">Yes, live</SelectItem>
                  <SelectItem value="DRAFT">No, keep as a draft</SelectItem>
                  <SelectItem value="ARCHIVED">No, archived</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={publishNow} onChange={(e) => setPublishNow(e.target.checked)} />
                Show it in the app right away
              </label>
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer">Advanced</summary>
                <div className="mt-2 grid gap-1.5">
                  <Label htmlFor="tx-slug">Web address name (made from the English name if empty)</Label>
                  <Input id="tx-slug" placeholder={slugify(name.en) || 'auto'} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} />
                </div>
              </details>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.en.trim() || save.isPending} onClick={() => save.mutate()}>
            {node ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One click to show or hide a class, subject or chapter in the app. */
function LiveToggle({ kind, node, disabled }: { kind: Kind; node: Node; disabled: boolean }) {
  const qc = useQueryClient();
  const live = node.status === 'PUBLISHED';
  const toggle = useMutation({
    mutationFn: () => taxonomy.setStatus(kind, node.id, live ? 'DRAFT' : 'PUBLISHED'),
    onSuccess: () => {
      toast.success(live ? 'Hidden from the app' : 'Live in the app');
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not change'),
  });
  return (
    <Button
      variant={live ? 'secondary' : 'outline'}
      size="sm"
      disabled={disabled || toggle.isPending}
      title={live ? 'Learners can see this. Click to hide it.' : 'Learners cannot see this yet. Click to show it.'}
      aria-label={`${live ? 'Hide' : 'Show'} ${localized(node.name)} in the app`}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate();
      }}
    >
      {live ? <EyeIcon /> : <EyeOffIcon />}
      {live ? 'Live' : 'Draft'}
    </Button>
  );
}

function Column({
  title,
  help,
  kind,
  items,
  isPending,
  error,
  selected,
  onSelect,
  parentId,
  disabled,
  disabledText,
  grouped,
  materialPath,
}: {
  title: string;
  help: string;
  kind: Kind;
  items: Node[] | undefined;
  isPending: boolean;
  error: unknown;
  selected?: string;
  onSelect?: (id: string) => void;
  parentId?: string;
  disabled?: boolean;
  disabledText?: string;
  /** Classes are shown under their level (Kindergarten, High School, ...). */
  grouped?: boolean;
  /** Where "Add material" on a row goes. */
  materialPath?: (id: string) => string;
}) {
  const qc = useQueryClient();
  const canEdit = usePermission('question.update');
  const canCreate = usePermission('question.create');
  const canAddMaterial = usePermission('content.create');
  const [adding, setAdding] = useState<{ level?: string } | null>(null);
  const [editing, setEditing] = useState<Node | null>(null);
  const order = useMutation({
    mutationFn: (ids: string[]) => api('/admin/taxonomy/order', { method: 'PUT', body: JSON.stringify({ level: kind, ids }) }, { skipOrgHeader: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'taxonomy', kind] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not reorder'),
  });
  /** Swap with the neighbour in the same group (or the whole list). */
  const move = (node: Node, d: -1 | 1, group: Node[]) => {
    if (!items) return;
    const at = group.findIndex((g) => g.id === node.id);
    const other = group[at + d];
    if (!other) return;
    const ids = items.map((x) => x.id);
    const a = ids.indexOf(node.id);
    const b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    qc.setQueriesData<Node[]>({ queryKey: ['admin', 'taxonomy', kind] }, (prev) =>
      prev ? ids.map((id) => prev.find((p) => p.id === id)!).filter(Boolean) : prev,
    );
    order.mutate(ids);
  };

  const row = (n: Node, group: Node[]) => {
    const name = n.name as Record<string, string>;
    const i = group.findIndex((g) => g.id === n.id);
    const counts =
      n._count?.subjects !== undefined
        ? `${n._count.subjects} subject${n._count.subjects === 1 ? '' : 's'}`
        : n._count?.topics !== undefined
          ? `${n._count.topics} chapter${n._count.topics === 1 ? '' : 's'}`
          : null;
    return (
      <li key={n.id} className={cn('group flex flex-wrap items-center gap-1 border-b px-2 py-1.5 last:border-b-0', selected === n.id && 'bg-sidebar-active')}>
        <button
          type="button"
          className="min-w-0 basis-full rounded px-1 py-0.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => onSelect?.(n.id)}
          disabled={!onSelect}
        >
          <span className="block text-sm font-semibold">{localized(n.name) || 'Untitled'}</span>
          <span className="flex flex-wrap gap-x-2 text-[11px] text-muted-foreground">
            {counts ? <span>{counts}</span> : null}
            {n._count?.questions ? <span>{n._count.questions} questions</span> : null}
            {!name?.ml ? <span title="No Malayalam name yet">no Malayalam name</span> : null}
          </span>
        </button>
        {materialPath && canAddMaterial ? (
          <Button asChild variant="outline" size="sm">
            <Link to={materialPath(n.id)} aria-label={`Add material to ${localized(n.name)}`}>
              <UploadIcon /> Material
            </Link>
          </Button>
        ) : null}
        {canEdit ? <LiveToggle kind={kind} node={n} disabled={false} /> : null}
        {canEdit ? (
          <span className="flex opacity-60 group-hover:opacity-100">
            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${localized(n.name)}`} onClick={() => setEditing(n)}>
              <PencilIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Move ${localized(n.name)} up`} disabled={i <= 0 || order.isPending} onClick={() => move(n, -1, group)}>
              <ArrowUpIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Move ${localized(n.name)} down`} disabled={i === group.length - 1 || order.isPending} onClick={() => move(n, 1, group)}>
              <ArrowDownIcon />
            </Button>
          </span>
        ) : null}
        {onSelect ? <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" /> : null}
      </li>
    );
  };

  let body;
  if (disabled) {
    body = <p className="p-4 text-sm text-muted-foreground">{disabledText}</p>;
  } else if (error) {
    body = <ErrorState error={error} />;
  } else if (isPending) {
    body = (
      <div className="space-y-2 p-3">
        <Skeleton className="h-8" />
        <Skeleton className="h-8" />
      </div>
    );
  } else if (grouped) {
    const list = items ?? [];
    const known = new Set(LEVELS.map((l) => l.code));
    const sections = [
      ...LEVELS.map((l) => ({ code: l.code, label: l.label, hint: l.hint })),
      ...(list.some((n) => !n.level || !known.has(n.level)) ? [{ code: '', label: 'No level set', hint: 'Set a level so the app can list them' }] : []),
    ];
    body = (
      <div>
        {sections.map((sec) => {
          const group = list.filter((n) => (sec.code ? n.level === sec.code : !n.level || !known.has(n.level)));
          return (
            <section key={sec.code || 'none'} className="border-b last:border-b-0">
              <div className="flex items-center justify-between bg-muted/40 px-3 py-1.5">
                <p className="text-xs font-semibold">
                  {sec.label} <span className="font-normal text-muted-foreground">· {sec.hint} · {group.length}</span>
                </p>
                {canCreate && sec.code ? (
                  <Button variant="ghost" size="sm" onClick={() => setAdding({ level: sec.code })}>
                    <PlusIcon /> Add
                  </Button>
                ) : null}
              </div>
              {group.length ? <ul>{group.map((n) => row(n, group))}</ul> : <p className="px-3 py-2 text-xs text-muted-foreground">Nothing here yet.</p>}
            </section>
          );
        })}
      </div>
    );
  } else if (!items?.length) {
    body = <EmptyState title="Nothing yet" description={canCreate ? `Use "Add" to create the first ${WHAT[kind].one}.` : undefined} />;
  } else {
    body = <ul>{items.map((n) => row(n, items))}</ul>;
  }

  return (
    <Card className="flex min-h-80 flex-col overflow-hidden">
      <div className="border-b px-3 py-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">{title}</h2>
          {canCreate && !disabled && !grouped ? (
            <Button variant="ghost" size="sm" onClick={() => setAdding({})}>
              <PlusIcon /> Add
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{help}</p>
      </div>
      <div className="flex-1 overflow-y-auto">{body}</div>
      {adding ? <AddDialog kind={kind} parentId={parentId} defaultLevel={adding.level} onClose={() => setAdding(null)} /> : null}
      {editing ? <AddDialog kind={kind} node={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  );
}

/** What learners browse in the app: level, class or exam, subject, chapter. All of it is set here. */
export function TaxonomyPage() {
  const [examId, setExamId] = useState<string>();
  const [subjectId, setSubjectId] = useState<string>();
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams });
  const subjects = useQuery({ queryKey: ['admin', 'taxonomy', 'subjects', examId], queryFn: () => taxonomy.subjects(examId!), enabled: Boolean(examId) });
  const topics = useQuery({ queryKey: ['admin', 'taxonomy', 'topics', subjectId], queryFn: () => taxonomy.topics(subjectId!), enabled: Boolean(subjectId) });
  const exam = (exams.data as Node[] | undefined)?.find((e) => e.id === examId);
  return (
    <PermissionGate permission="question.read" page>
      <ContentSectionTabs />
      <PageHeader
        title="Classes & exams"
        description="Everything learners can open in the app is set up here. Nothing is built into the app: add a class and it appears in the app once it is live."
      />
      <Card className="mb-4 px-4 py-3 text-sm">
        <p className="font-semibold">How it works</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted-foreground">
          <li>Pick the level and add a class or exam (for example Class 5 under Upper Primary).</li>
          <li>Open it and add its subjects, then open a subject and add its chapters.</li>
          <li>
            Press <strong>Material</strong> on a chapter to upload its notes, PDF or video. Everything uploaded is under the Study materials tab.
          </li>
          <li>
            Use the <strong>Live / Draft</strong> button on any row to show or hide it in the app. Levels with nothing live are not shown to learners.
          </li>
        </ol>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Column
          title="1. Classes & exams"
          help="Grouped by level, in the order learners see them."
          kind="exams"
          grouped
          items={exams.data as Node[] | undefined}
          isPending={exams.isPending}
          error={exams.error}
          selected={examId}
          onSelect={(id) => {
            setExamId(id);
            setSubjectId(undefined);
          }}
        />
        <Column
          title={exam ? `2. Subjects in ${localized(exam.name)}` : '2. Subjects'}
          help="The subjects inside the selected class or exam."
          kind="subjects"
          items={subjects.data as Node[] | undefined}
          isPending={subjects.isPending}
          error={subjects.error}
          selected={subjectId}
          onSelect={setSubjectId}
          parentId={examId}
          disabled={!examId}
          disabledText="Select a class or exam on the left first."
        />
        <Column
          title="3. Chapters"
          help="The chapters inside the selected subject."
          kind="topics"
          items={topics.data as Node[] | undefined}
          isPending={topics.isPending}
          error={topics.error}
          parentId={subjectId}
          materialPath={(topicId) => `/content/materials/new?${new URLSearchParams({ examId: examId!, subjectId: subjectId!, topicId })}`}
          disabled={!subjectId}
          disabledText="Select a subject first."
        />
      </div>
    </PermissionGate>
  );
}
