import { ClockIcon, HistoryIcon, LanguagesIcon, Loader2Icon } from 'lucide-react';
import { toast } from 'sonner';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { usePermission } from '@/lib/session';
import { cn, formatDateTime, localized, timeAgo } from '@/lib/utils';
import {
  type ContentItem,
  type ContentKind,
  type ContentStatus,
  useDeletePermanently,
  useRestoreVersion,
  useTransition,
  translateText,
  useVersions,
  type WorkflowAction,
} from './api';

const STATUS: Record<ContentStatus, { label: string; variant: 'secondary' | 'warning' | 'default' | 'success' | 'outline' }> = {
  DRAFT: { label: 'Draft', variant: 'secondary' },
  REVIEW: { label: 'In review', variant: 'warning' },
  APPROVED: { label: 'Approved', variant: 'default' },
  PUBLISHED: { label: 'Published', variant: 'success' },
  ARCHIVED: { label: 'Archived', variant: 'outline' },
};

export function ContentStatusBadge({ status, scheduledAt }: { status: ContentStatus; scheduledAt?: string | null }) {
  // A scheduled item is waiting for its time; once published the schedule is cleared.
  if (scheduledAt && status !== 'PUBLISHED' && status !== 'ARCHIVED') {
    return (
      <Badge variant="warning" title={`Goes live ${formatDateTime(scheduledAt)}`}>
        <ClockIcon className="size-3" /> Scheduled · {formatDateTime(scheduledAt)}
      </Badge>
    );
  }
  const s = STATUS[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

export const ACTION_LABEL: Record<WorkflowAction, string> = {
  submit: 'Send for review',
  approve: 'Approve',
  reject: 'Send back',
  publish: 'Publish now',
  schedule: 'Schedule',
  unschedule: 'Remove schedule',
  unpublish: 'Unpublish',
  archive: 'Archive',
  restore: 'Restore to draft',
};

const PRIMARY: WorkflowAction[] = ['submit', 'approve', 'publish', 'restore'];

/** Local datetime input value → ISO, and back. */
function toLocalInput(d: Date) {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

/**
 * Lifecycle controls for one item. `actions` comes from the API, so only
 * steps this staff member may take from the current status are shown.
 */
export function WorkflowActions({
  kind,
  item,
  size = 'sm',
  disabled,
  onDeleted,
}: {
  kind: ContentKind;
  item: Pick<ContentItem, 'id' | 'actions' | 'title'> & { status?: ContentStatus };
  size?: 'sm' | 'default';
  disabled?: boolean;
  /** Called after an archived item is deleted forever (an editor goes back to its list). */
  onDeleted?: () => void;
}) {
  const t = useTransition(kind);
  const del = useDeletePermanently(kind);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [dialog, setDialog] = useState<WorkflowAction | null>(null);
  const [note, setNote] = useState('');
  const [when, setWhen] = useState(() => toLocalInput(new Date(Date.now() + 3600_000)));
  const run = (action: WorkflowAction, extra: { note?: string; scheduledAt?: string } = {}) =>
    t.mutate({ id: item.id, action, ...extra }, { onSuccess: () => setDialog(null) });
  const name = localized(item.title) || 'this item';

  return (
    <>
      <div className={cn('flex items-center gap-1.5', size === 'sm' ? 'flex-nowrap' : 'flex-wrap')} onClick={(e) => e.stopPropagation()}>
        {item.actions.map((a) => (
          <Button
            key={a}
            size={size}
            disabled={disabled || t.isPending}
            variant={PRIMARY.includes(a) ? 'default' : a === 'archive' || a === 'reject' ? 'outline' : 'secondary'}
            onClick={() => (a === 'reject' || a === 'schedule' || a === 'archive' || a === 'unpublish' ? setDialog(a) : run(a))}
          >
            {t.isPending && t.variables?.action === a ? <Loader2Icon className="animate-spin" /> : null}
            {ACTION_LABEL[a]}
          </Button>
        ))}
        {item.status === 'ARCHIVED' && item.actions.length ? (
          <Button size={size} variant="destructive" disabled={disabled || del.isPending} onClick={() => { setTyped(''); setDeleting(true); }}>
            Delete forever
          </Button>
        ) : null}
      </div>

      <Dialog open={deleting} onOpenChange={(o) => !o && setDeleting(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete “{name}” forever?</DialogTitle>
            <DialogDescription>This cannot be undone. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <Input aria-label="Type DELETE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={typed !== 'DELETE' || del.isPending}
              onClick={() => del.mutate(item.id, { onSuccess: () => { setDeleting(false); onDeleted?.(); } })}
            >
              {del.isPending ? <Loader2Icon className="animate-spin" /> : null} Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'reject' || dialog === 'schedule'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === 'reject' ? `Send “${name}” back to draft?` : `Schedule “${name}”`}</DialogTitle>
            <DialogDescription>
              {dialog === 'reject'
                ? 'Tell the author what to fix. The note is kept in the history.'
                : 'It goes live automatically at this time (your local time).'}
            </DialogDescription>
          </DialogHeader>
          {dialog === 'reject' ? (
            <div className="grid gap-1.5">
              <Label htmlFor="reject-note">What needs fixing</Label>
              <Textarea id="reject-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="schedule-at">Publish at</Label>
              <Input id="schedule-at" type="datetime-local" value={when} min={toLocalInput(new Date())} onChange={(e) => setWhen(e.target.value)} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={t.isPending || (dialog === 'reject' ? note.trim().length < 3 : !when)}
              onClick={() =>
                dialog === 'reject'
                  ? run('reject', { note: note.trim() })
                  : run('schedule', { scheduledAt: new Date(when).toISOString() })
              }
            >
              {dialog === 'reject' ? 'Send back' : 'Schedule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === 'archive' || dialog === 'unpublish'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === 'archive' ? `Archive “${name}”?` : `Unpublish “${name}”?`}
        description={
          dialog === 'archive'
            ? 'Learners stop seeing it. You can restore it to draft later.'
            : 'Learners stop seeing it now. It stays approved, so you can publish it again.'
        }
        actionLabel={dialog === 'archive' ? 'Archive' : 'Unpublish'}
        onConfirm={() => dialog && run(dialog)}
      />
    </>
  );
}

/** Saved versions of an item with one-click restore. */
export function VersionHistory({ kind, id, describe }: { kind: ContentKind; id: string; describe?: (snap: Record<string, unknown>) => string }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const versions = useVersions(kind, id, open);
  const restore = useRestoreVersion(kind, id);
  const canRestore = usePermission('content.update');
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <HistoryIcon /> History
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Version history</DialogTitle>
            <DialogDescription>Every save is kept. Restoring copies that version back as a new change.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {versions.isError ? (
              <ErrorState error={versions.error} onRetry={() => versions.refetch()} />
            ) : versions.isPending ? (
              <Skeleton className="h-40" />
            ) : !versions.data.length ? (
              <EmptyState title="No saved versions yet" />
            ) : (
              <ol className="divide-y">
                {versions.data.map((v, i) => (
                  <li key={v.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {describe?.(v.snapshot) ?? (localized(v.snapshot.title) || 'Untitled')}
                        {i === 0 ? <Badge variant="secondary" className="ml-2">Latest</Badge> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {v.action.endsWith('CREATED') ? 'Created' : v.action.endsWith('RESTORED') ? 'Restored' : 'Edited'} by{' '}
                        {v.actor?.displayName || v.actor?.email || 'System'} · <span title={formatDateTime(v.createdAt)}>{timeAgo(v.createdAt)}</span>
                      </p>
                    </div>
                    {i > 0 && canRestore ? (
                      <Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => setPick(v.id)}>
                        Restore
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(pick)}
        onOpenChange={(o) => !o && setPick(null)}
        title="Restore this version?"
        description="Its text and settings replace the current ones. The current version stays in the history."
        actionLabel="Restore"
        destructive={false}
        onConfirm={() => {
          if (pick) restore.mutate(pick, { onSuccess: () => setOpen(false) });
          setPick(null);
        }}
      />
    </>
  );
}

/**
 * Fills the Malayalam or Hindi fields from the English ones with a free machine
 * translation. Staff review and edit the result before saving.
 */
export function AutoTranslateButton({
  to,
  fields,
  hasExisting,
}: {
  to: 'ml' | 'hi';
  /** English text and where the translation goes. Empty English is skipped. */
  fields: Array<{ english: string; fill: (translated: string) => void }>;
  hasExisting: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const name = to === 'ml' ? 'Malayalam' : 'Hindi';
  const run = async () => {
    setBusy(true);
    try {
      let done = 0;
      for (const f of fields) {
        if (!f.english.replace(/<[^>]+>/g, '').trim()) continue;
        f.fill(await translateText(f.english, to));
        done++;
      }
      if (done) toast.success(`Translated to ${name}. Please read it over before saving.`);
      else toast.error('Write the English first');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not translate');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => (hasExisting ? setConfirm(true) : void run())}>
        {busy ? <Loader2Icon className="animate-spin" /> : <LanguagesIcon />} Auto-translate from English
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Replace the ${name} text?`}
        description="The machine translation will overwrite what is written here."
        actionLabel="Translate"
        onConfirm={() => void run()}
      />
    </>
  );
}
