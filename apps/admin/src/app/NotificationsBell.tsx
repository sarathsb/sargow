import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellIcon, CheckCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/overlays';
import { api } from '@/lib/api';
import { cn, localized, timeAgo } from '@/lib/utils';

type InboxItem = {
  id: string;
  title: unknown;
  body: unknown;
  readAt: string | null;
  createdAt: string;
};

const opts = { skipOrgHeader: true } as const;

/** The signed-in staff member's own in-app notifications (users/me/notifications). */
export function NotificationsBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const count = useQuery({
    queryKey: ['me', 'notifications', 'unread'],
    queryFn: () => api<{ unreadCount: number }>('/users/me/notifications/unread-count', {}, opts),
    refetchInterval: 60_000,
  });
  const inbox = useQuery({
    queryKey: ['me', 'notifications', 'inbox'],
    queryFn: () => api<InboxItem[]>('/users/me/notifications', {}, opts),
    enabled: open,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['me', 'notifications'] });
  const markAll = useMutation({
    mutationFn: () => api('/users/me/notifications/read-all', { method: 'POST' }, opts),
    onSuccess: refresh,
  });
  const markOne = useMutation({
    mutationFn: (id: string) => api(`/users/me/notifications/${id}/read`, { method: 'PATCH' }, opts),
    onSuccess: refresh,
  });
  const unread = count.data?.unreadCount ?? 0;
  const items = (inbox.data ?? []).slice(0, 20);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative">
          <BellIcon />
          {unread ? (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-bold text-destructive-foreground">
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          <Button
            variant="ghost"
            size="sm"
            disabled={!unread || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheckIcon /> Mark all read
          </Button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {inbox.isPending ? (
            <div className="space-y-2 p-3">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : inbox.isError ? (
            <p className="p-4 text-sm text-destructive">Couldn't load notifications.</p>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">You're all caught up.</p>
          ) : (
            <ul>
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={cn(
                      'flex w-full gap-2 border-b px-3 py-2.5 text-left last:border-b-0 hover:bg-muted/60',
                      !n.readAt && 'bg-info-soft/40',
                    )}
                    onClick={() => !n.readAt && markOne.mutate(n.id)}
                  >
                    <span
                      aria-hidden
                      className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{localized(n.title) || 'Notification'}</span>
                      <span className="line-clamp-2 text-xs text-muted-foreground">{localized(n.body)}</span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
