import { Loader2Icon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import type { UserAction, UserStatus } from './api';

const STATUS: Record<UserStatus, { label: string; variant: 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  active: { label: 'Active', variant: 'success' },
  suspended: { label: 'Suspended', variant: 'warning' },
  banned: { label: 'Banned', variant: 'destructive' },
  inactive: { label: 'Inactive', variant: 'secondary' },
};

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const s = STATUS[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

const COPY: Record<UserAction, { title: string; body: string; button: string; destructive: boolean }> = {
  activate: {
    title: 'Reactivate',
    body: 'They can sign in and use the app again.',
    button: 'Reactivate',
    destructive: false,
  },
  suspend: {
    title: 'Suspend',
    body: 'They are signed out everywhere and cannot sign in until reactivated.',
    button: 'Suspend',
    destructive: true,
  },
  ban: {
    title: 'Ban',
    body: 'Permanent block for abuse or fraud. They are signed out everywhere. Only reactivate after review.',
    button: 'Ban',
    destructive: true,
  },
};

/** Confirm a status change with a reason (stored on the account and in the audit log). */
export function UserActionDialog({
  action,
  count,
  name,
  pending,
  onClose,
  onConfirm,
}: {
  action: UserAction | null;
  count?: number;
  name?: string;
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  if (!action) return null;
  const c = COPY[action];
  const who = count && count > 1 ? `${count} users` : (name ?? 'this user');
  const needsReason = action !== 'activate';
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) {
          setReason('');
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {c.title} {who}?
          </DialogTitle>
          <DialogDescription>{c.body}</DialogDescription>
        </DialogHeader>
        {needsReason ? (
          <div className="grid gap-1.5">
            <Label htmlFor="status-reason">Reason (staff only)</Label>
            <Textarea
              id="status-reason"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Sharing paid content publicly"
            />
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={c.destructive ? 'destructive' : 'default'}
            disabled={pending || (needsReason && reason.trim().length < 3)}
            onClick={() => onConfirm(reason.trim())}
          >
            {pending ? <Loader2Icon className="animate-spin" /> : null}
            {c.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
