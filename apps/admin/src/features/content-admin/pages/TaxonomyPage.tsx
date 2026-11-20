import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, PencilIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { cn, localized } from '@/lib/utils';
import { taxonomy } from '../../content/api';
import { AppClassesPanel } from '../components/AppClassesPanel';

type Level = 'exams' | 'subjects' | 'topics';
type Node = { id: string; name: unknown; status: string; _count?: { questions?: number; subjects?: number; topics?: number } };
const LEVELS = ['KG', 'LP', 'UP', 'HS', 'HSS', 'VHSE', 'UG', 'PG', 'COMPETITIVE', 'SKILL'];
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

function AddDialog({ level, parentId, node, onClose }: { level: Level; parentId?: string; node?: Node; onClose: () => void }) {
  const qc = useQueryClient();
  const init = (node?.name ?? {}) as Record<string, string>;
  const [name, setName] = useState({ en: init.en ?? '', ml: init.ml ?? '', hi: init.hi ?? '' });
  const [status, setStatus] = useState(node?.status ?? 'PUBLISHED');
  const [slug, setSlug] = useState('');
  const [code, setCode] = useState('');
  const [edu, setEdu] = useState('COMPETITIVE');
  const create = useMutation({
    mutationFn: () => {
      const n = Object.fromEntries(Object.entries(name).filter(([, v]) => v.trim())) as Record<string, string>;
      if (node) return api(`/admin/taxonomy/${level}/${node.id}`, { method: 'PATCH', body: JSON.stringify({ name: n, status }) });
      const s = slug || slugify(name.en);
      if (level === 'exams') return taxonomy.createExam({ slug: s, code: code || s.toUpperCase().slice(0, 20), level: edu, name: n });
      if (level === 'subjects') return taxonomy.createSubject({ examId: parentId!, slug: s, name: n });
      return taxonomy.createTopic({ subjectId: parentId!, slug: s, name: n });
    },
    onSuccess: () => {
      toast.success(node ? 'Saved' : 'Added');
      qc.invalidateQueries({ queryKey: ['admin', 'taxonomy'] });
      onClose();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not add'),
  });
  const title = node ? 'Edit names' : level === 'exams' ? 'Add class or exam' : level === 'subjects' ? 'Add subject' : 'Add chapter';
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          {(['en', 'ml', 'hi'] as const).map((l) => (
            <div key={l} className="grid gap-1.5">
              <Label htmlFor={`tx-${l}`}>Name ({l === 'en' ? 'English, required' : l === 'ml' ? 'Malayalam' : 'Hindi'})</Label>
              <Input id={`tx-${l}`} lang={l} value={name[l]} onChange={(e) => setName({ ...name, [l]: e.target.value })} />
            </div>
          ))}
          {node ? (
            <div className="grid gap-1.5">
              <Label htmlFor="tx-status">Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger id="tx-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((v) => <SelectItem key={v} value={v}>{v.toLowerCase()}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          {node ? null : <div className="grid gap-1.5">
            <Label htmlFor="tx-slug">Slug</Label>
            <Input id="tx-slug" placeholder={slugify(name.en) || 'auto from English name'} value={slug} onChange={(e) => setSlug(slugify(e.target.value))} />
          </div>}
          {level === 'exams' && !node ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="tx-code">Code</Label>
                <Input id="tx-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="tx-level">Level</Label>
                <Select value={edu} onValueChange={setEdu}>
                  <SelectTrigger id="tx-level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEVELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.en.trim() || create.isPending} onClick={() => create.mutate()}>
            {node ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Column({
  title,
  level,
  items,
  isPending,
  error,
  selected,
  onSelect,
  parentId,
  disabled,
}: {
  title: string;
  level: Level;
  items: Node[] | undefined;
  isPending: boolean;
  error: unknown;
  selected?: string;
  onSelect?: (id: string) => void;
  parentId?: string;
  disabled?: boolean;
}) {
  const qc = useQueryClient();
  const canEdit = usePermission('question.update');
  const canCreate = usePermission('question.create');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Node | null>(null);
  const order = useMutation({
    mutationFn: (ids: string[]) => api('/admin/taxonomy/order', { method: 'PUT', body: JSON.stringify({ level, ids }) }, { skipOrgHeader: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'taxonomy', level] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not reorder'),
  });
  const move = (i: number, d: -1 | 1) => {
    if (!items) return;
    const ids = items.map((x) => x.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    // Optimistic: show the new order immediately.
    qc.setQueriesData<Node[]>({ queryKey: ['admin', 'taxonomy', level] }, (prev) =>
      prev ? ids.map((id) => prev.find((p) => p.id === id)!).filter(Boolean) : prev,
    );
    order.mutate(ids);
  };
  return (
    <Card className="flex min-h-80 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <p className="text-sm font-semibold">{title}</p>
        {canCreate && !disabled ? (
          <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon /> Add
          </Button>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto">
        {disabled ? (
          <p className="p-4 text-sm text-muted-foreground">Choose one on the left.</p>
        ) : error ? (
          <ErrorState error={error} />
        ) : isPending ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-8" />
            <Skeleton className="h-8" />
          </div>
        ) : !items?.length ? (
          <EmptyState title="Nothing yet" />
        ) : (
          <ul>
            {items.map((n, i) => {
              const name = n.name as Record<string, string>;
              return (
                <li key={n.id} className={cn('group flex items-center gap-1 border-b px-2 py-1.5 last:border-b-0', selected === n.id && 'bg-sidebar-active')}>
                  <button type="button" className="min-w-0 flex-1 rounded px-1 py-0.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-ring" onClick={() => onSelect?.(n.id)} disabled={!onSelect}>
                    <span className="block truncate text-sm font-semibold">{localized(n.name) || 'Untitled'}</span>
                    <span className="flex gap-1.5 text-[11px] text-muted-foreground">
                      {(['ml', 'hi'] as const).map((l) => (
                        <span key={l} className={name?.[l] ? '' : 'line-through opacity-50'} title={name?.[l] ?? `No ${l === 'ml' ? 'Malayalam' : 'Hindi'} name`}>
                          {l.toUpperCase()}
                        </span>
                      ))}
                      {n._count?.questions !== undefined ? <span>· {n._count.questions} questions</span> : null}
                    </span>
                  </button>
                  {n.status !== 'PUBLISHED' ? <Badge variant="secondary">{n.status.toLowerCase()}</Badge> : null}
                  {canEdit ? (
                    <span className="flex opacity-60 group-hover:opacity-100">
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${localized(n.name)}`} onClick={() => setEditing(n)}>
                        <PencilIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${localized(n.name)} up`} disabled={i === 0 || order.isPending} onClick={() => move(i, -1)}>
                        <ArrowUpIcon />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={`Move ${localized(n.name)} down`} disabled={i === items.length - 1 || order.isPending} onClick={() => move(i, 1)}>
                        <ArrowDownIcon />
                      </Button>
                    </span>
                  ) : null}
                  {onSelect ? <ChevronRightIcon className="size-4 text-muted-foreground" /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {adding ? <AddDialog level={level} parentId={parentId} onClose={() => setAdding(false)} /> : null}
      {editing ? <AddDialog level={level} node={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  );
}

/** The shared content tree: class/exam → subject → chapter, in English, Malayalam and Hindi. */
export function TaxonomyPage() {
  const [examId, setExamId] = useState<string>();
  const [subjectId, setSubjectId] = useState<string>();
  const exams = useQuery({ queryKey: ['admin', 'taxonomy', 'exams'], queryFn: taxonomy.exams });
  const subjects = useQuery({ queryKey: ['admin', 'taxonomy', 'subjects', examId], queryFn: () => taxonomy.subjects(examId!), enabled: Boolean(examId) });
  const topics = useQuery({ queryKey: ['admin', 'taxonomy', 'topics', subjectId], queryFn: () => taxonomy.topics(subjectId!), enabled: Boolean(subjectId) });
  return (
    <PermissionGate permission="question.read" page>
      <PageHeader title="Classes & exams" description="The content tree learners browse. Use the arrows to set the order they see." />
      <AppClassesPanel onOpen={(id) => { setExamId(id); setSubjectId(undefined); }} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Column title="Classes & exams" level="exams" items={exams.data as Node[] | undefined} isPending={exams.isPending} error={exams.error} selected={examId} onSelect={(id) => { setExamId(id); setSubjectId(undefined); }} />
        <Column title="Subjects" level="subjects" items={subjects.data as Node[] | undefined} isPending={subjects.isPending} error={subjects.error} selected={subjectId} onSelect={setSubjectId} parentId={examId} disabled={!examId} />
        <Column title="Chapters" level="topics" items={topics.data as Node[] | undefined} isPending={topics.isPending} error={topics.error} parentId={subjectId} disabled={!subjectId} />
      </div>
    </PermissionGate>
  );
}
