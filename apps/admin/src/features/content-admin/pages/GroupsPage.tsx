import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, EyeOffIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { ContentSectionTabs } from '../ContentSectionTabs';
import { GROUP_COLORS, GROUPS_KEY, useGroups, type Group, type Tab } from '../groups';

const TAB_LABEL: Record<Tab, string> = { CLASSES: 'Classes tab', EXAMS: 'Exams tab' };

/** One mutation for every change to the list: it reloads the groups and reports errors. */
function useGroupAction(done?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { path: string; method: string; body?: unknown }) =>
      api(`/admin/taxonomy/groups${a.path}`, { method: a.method, body: a.body ? JSON.stringify(a.body) : undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: GROUPS_KEY });
      done?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not save'),
  });
}

function GroupDialog({ group, onClose }: { group?: Group; onClose: () => void }) {
  const [en, setEn] = useState(group?.name.en ?? '');
  const [ml, setMl] = useState(group?.name.ml ?? '');
  const [caption, setCaption] = useState(group?.caption ?? '');
  const [color, setColor] = useState<string>(group?.color ?? 'blue');
  const [tab, setTab] = useState<Tab>(group?.tab ?? 'CLASSES');
  const save = useGroupAction(() => {
    toast.success('Saved');
    onClose();
  });
  const submit = () =>
    save.mutate({
      path: group ? `/${group.code}` : '',
      method: group ? 'PATCH' : 'POST',
      body: { name: { en: en.trim(), ...(ml.trim() ? { ml: ml.trim() } : {}) }, caption: caption.trim(), color, tab },
    });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{group ? 'Edit group' : 'Add group'}</DialogTitle>
          <DialogDescription>Learners see a group once a class or exam inside it is live.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="g-en">Name in English (required)</Label>
            <Input id="g-en" autoFocus maxLength={80} value={en} onChange={(e) => setEn(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-ml">Name in Malayalam (optional)</Label>
            <Input id="g-ml" lang="ml" maxLength={80} value={ml} onChange={(e) => setMl(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-caption">Short caption (optional)</Label>
            <Input id="g-caption" maxLength={40} placeholder="For example: Class 1–4" value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-tab">Show under</Label>
            <Select value={tab} onValueChange={(v) => setTab(v as Tab)}>
              <SelectTrigger id="g-tab">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CLASSES">{TAB_LABEL.CLASSES}</SelectItem>
                <SelectItem value="EXAMS">{TAB_LABEL.EXAMS}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-color">Colour in the app</Label>
            <Select value={color} onValueChange={setColor}>
              <SelectTrigger id="g-color">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GROUP_COLORS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c[0].toUpperCase() + c.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!en.trim() || save.isPending} onClick={submit}>
            {group ? 'Save' : 'Add'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GroupsPage() {
  const groups = useGroups();
  const canEdit = usePermission('question.update');
  const [dialog, setDialog] = useState<{ group?: Group } | null>(null);
  const [deleting, setDeleting] = useState<Group | null>(null);
  const action = useGroupAction();
  const list = groups.data ?? [];
  const move = (at: number, d: -1 | 1) => {
    const codes = list.map((g) => g.code);
    [codes[at], codes[at + d]] = [codes[at + d], codes[at]];
    action.mutate({ path: '/order', method: 'PUT', body: { codes } });
  };
  return (
    <PermissionGate permission="question.read" page>
      <ContentSectionTabs />
      <PageHeader
        title="Groups"
        description="The headings classes and exams are listed under, in the order learners see them."
        actions={
          canEdit ? (
            <Button onClick={() => setDialog({})}>
              <PlusIcon /> Add group
            </Button>
          ) : undefined
        }
      />
      {groups.isError ? (
        <ErrorState error={groups.error} onRetry={() => groups.refetch()} />
      ) : groups.isPending ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="overflow-hidden">
          <ul>
            {list.map((g, i) => (
              <li key={g.code} className="flex flex-wrap items-center gap-2 border-b px-3 py-2 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {g.name.en} {g.isActive ? null : <Badge variant="outline">Hidden</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[g.caption, g.name.ml || 'no Malayalam name', TAB_LABEL[g.tab]].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {canEdit ? (
                  <>
                    <Button
                      variant={g.isActive ? 'secondary' : 'outline'}
                      size="sm"
                      aria-label={`${g.isActive ? 'Hide' : 'Show'} ${g.name.en}`}
                      disabled={action.isPending}
                      onClick={() => action.mutate({ path: `/${g.code}`, method: 'PATCH', body: { isActive: !g.isActive } })}
                    >
                      {g.isActive ? <EyeIcon /> : <EyeOffIcon />} {g.isActive ? 'Shown' : 'Hidden'}
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${g.name.en}`} onClick={() => setDialog({ group: g })}>
                      <PencilIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Move ${g.name.en} up`} disabled={i === 0 || action.isPending} onClick={() => move(i, -1)}>
                      <ArrowUpIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Move ${g.name.en} down`} disabled={i === list.length - 1 || action.isPending} onClick={() => move(i, 1)}>
                      <ArrowDownIcon />
                    </Button>
                    {g.isSystem ? null : (
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${g.name.en}`} onClick={() => setDeleting(g)}>
                        <Trash2Icon />
                      </Button>
                    )}
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {dialog ? <GroupDialog group={dialog.group} onClose={() => setDialog(null)} /> : null}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name.en ?? 'group'}?`}
        description="Only a group with no classes, exams or teachers can be deleted."
        actionLabel="Delete"
        onConfirm={() => {
          if (deleting) action.mutate({ path: `/${deleting.code}`, method: 'DELETE' });
          setDeleting(null);
        }}
      />
    </PermissionGate>
  );
}
