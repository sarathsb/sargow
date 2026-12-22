import {
  ArrowLeftIcon,
  BanIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  PauseCircleIcon,
  ShieldCheckIcon,
  PlayCircleIcon,
  Trash2Icon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PermissionGate } from '@/components/common/PermissionGate';
import { EmptyState, ErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/menus';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Paged } from '@/lib/api';
import { initials, useMe, usePermission } from '@/lib/session';
import { formatDate, formatDateTime, timeAgo } from '@/lib/utils';
import {
  type UserAction,
  type UserNote,
  useNoteMutations,
  useRevokeSessions,
  useUnlockUser,
  useUser,
  useUserAction,
  useUserTab,
} from '../api';
import { UserActionDialog, UserStatusBadge } from '../components';

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm">{children ?? '—'}</dd>
    </div>
  );
}

/** Loading / error / empty wrapper for a tab's query. */
function TabBody<T>({
  q,
  empty,
  children,
}: {
  q: { data: T | undefined; isPending: boolean; error: unknown; refetch: () => void };
  empty: (d: T) => boolean;
  children: (d: T) => ReactNode;
}) {
  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.isPending || q.data === undefined) return <Skeleton className="h-40" />;
  if (empty(q.data)) return <EmptyState title="Nothing here yet" />;
  return <>{children(q.data)}</>;
}

type Sub = { id: string; status: string; startsAt: string; endsAt: string; autoRenew: boolean; cancelledAt: string | null; plan: { name: string | null; priceInPaise: number } };
type Pay = { id: string; purpose: string; provider: string; providerPaymentId: string | null; amountInPaise: number; status: string; method: string | null; paidAt: string | null; createdAt: string };
type Progress = {
  topicsPracticed: number;
  questionsAttempted: number;
  accuracy: number | null;
  timeSpentMin: number;
  attemptsByType: Array<{ type: string; count: number; avgAccuracy: number | null }>;
  recentTopics: Array<{ topicId: string; topic: string; subject: string | null; questionsAttempted: number; accuracy: number; lastPracticedAt: string | null }>;
};
type AttemptRow = { id: string; type: string; status: string; title: string; startedAt: string; score: number | null; maxScore: number | null; accuracy: number | null; durationSec: number | null };
type Devices = {
  devices: Array<{ id: string; platform: string; isActive: boolean; updatedAt: string }>;
  sessions: Array<{ id: string; deviceInfo: string | null; ipAddress: string | null; createdAt: string; lastUsedAt: string | null; active: boolean }>;
};
type AuditRow = { id: string; action: string; createdAt: string; actor: { displayName: string | null; email: string | null } | null };

const PAY_VARIANT: Record<string, 'success' | 'destructive' | 'warning' | 'secondary'> = {
  SUCCESS: 'success',
  FAILED: 'destructive',
  REFUNDED: 'warning',
};

function NotesTab({ id, enabled }: { id: string; enabled: boolean }) {
  const q = useUserTab<UserNote[]>(id, 'notes', enabled);
  const { add, remove } = useNoteMutations(id);
  const { data: me } = useMe();
  const [body, setBody] = useState('');
  const [toDelete, setToDelete] = useState<UserNote | null>(null);
  return (
    <div className="grid gap-4">
      <Card className="grid gap-2 p-4">
        <Textarea
          aria-label="New note"
          placeholder="Add an internal note (only staff can see it)"
          value={body}
          maxLength={4000}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!body.trim() || add.isPending}
            onClick={() => add.mutate(body.trim(), { onSuccess: () => setBody('') })}
          >
            Add note
          </Button>
        </div>
      </Card>
      <TabBody q={q} empty={(d) => d.length === 0}>
        {(notes) => (
          <ul className="grid gap-2">
            {notes.map((n) => (
              <li key={n.id}>
                <Card className="p-4">
                  <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{n.author?.displayName || n.author?.email || 'Former staff'}</span>
                    <span title={formatDateTime(n.createdAt)}>{timeAgo(n.createdAt)}</span>
                    {n.author?.id === me?.id ? (
                      <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Delete note" onClick={() => setToDelete(n)}>
                        <Trash2Icon />
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{n.body}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </TabBody>
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this note?"
        description="It is removed for all staff. The deletion is kept in the audit log."
        actionLabel="Delete"
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete.id);
          setToDelete(null);
        }}
      />
    </div>
  );
}

export function UserDetailPage() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') ?? 'profile';
  const user = useUser(id);
  const act = useUserAction(id);
  const revoke = useRevokeSessions(id);
  const unlock = useUnlockUser(id);
  const canAct = usePermission('user.suspend');
  const canBilling = usePermission('subscription.read');
  const canAudit = usePermission('audit.read');
  const [action, setAction] = useState<UserAction | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [attemptPage, setAttemptPage] = useState(1);

  const subs = useUserTab<Sub[]>(id, 'subscriptions', tab === 'subscription' && canBilling);
  const pays = useUserTab<Pay[]>(id, 'payments', tab === 'payments' && canBilling);
  const progress = useUserTab<Progress>(id, 'progress', tab === 'progress');
  const attempts = useUserTab<Paged<AttemptRow>>(id, 'attempts', tab === 'attempts', { page: attemptPage, limit: 20 });
  const devices = useUserTab<Devices>(id, 'devices', tab === 'devices');
  const audit = useUserTab<AuditRow[]>(id, 'audit', tab === 'activity' && canAudit);

  if (user.isPending) return <Skeleton className="h-64" />;
  if (user.isError) return <ErrorState error={user.error} onRetry={() => user.refetch()} />;
  const u = user.data;
  const name = u.displayName || u.email || u.phone || 'User';
  const isStaff = u.roles.some((r) => r.code !== 'USER' && r.code !== 'PREMIUM_USER');

  return (
    <PermissionGate permission="user.read" page>
      <Link to="/users" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" /> All users
      </Link>
      <div className="mb-4 flex flex-wrap items-start gap-4">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary text-base font-bold text-primary-foreground">
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
            {name} <UserStatusBadge status={u.status} />
            {u.activePlan ? <Badge>{u.activePlan.name}</Badge> : <Badge variant="secondary">Free</Badge>}
            {isStaff ? <Badge variant="outline">Staff</Badge> : null}
          </h1>
          <p className="text-sm text-muted-foreground">
            {[u.email, u.phone].filter(Boolean).join(' · ') || 'No contact details'} · Joined {formatDateTime(u.createdAt)}
          </p>
          {u.statusReason && u.status !== 'active' ? (
            <p className="mt-1 text-sm text-destructive">Reason: {u.statusReason}</p>
          ) : null}
        </div>
        {canAct ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <MoreHorizontalIcon /> Actions
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {u.status !== 'active' ? (
                <DropdownMenuItem onSelect={() => setAction('activate')}>
                  <PlayCircleIcon /> Reactivate
                </DropdownMenuItem>
              ) : null}
              {u.status !== 'suspended' ? (
                <DropdownMenuItem onSelect={() => setAction('suspend')}>
                  <PauseCircleIcon /> Suspend
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => unlock.mutate()}>
                  <ShieldCheckIcon /> Unlock sign-in
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setConfirmRevoke(true)}>
                <LogOutIcon /> Sign out everywhere
              </DropdownMenuItem>
              {u.status !== 'banned' ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setAction('ban')}>
                    <BanIcon /> Ban
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <Tabs
        value={tab}
        onValueChange={(t) =>
          setSp(
            (p) => {
              const n = new URLSearchParams(p);
              if (t === 'profile') n.delete('tab');
              else n.set('tab', t);
              return n;
            },
            { replace: true },
          )
        }
      >
        <TabsList className="overflow-x-auto">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          {canBilling ? <TabsTrigger value="subscription">Subscription</TabsTrigger> : null}
          {canBilling ? <TabsTrigger value="payments">Payments</TabsTrigger> : null}
          <TabsTrigger value="progress">Progress</TabsTrigger>
          <TabsTrigger value="attempts">Quiz history</TabsTrigger>
          <TabsTrigger value="devices">Devices</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
          {canAudit ? <TabsTrigger value="activity">Activity</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="profile">
          <Card className="p-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <Field label="Email">
                {u.email ?? '—'} {u.email ? (u.emailVerified ? <Badge variant="success">Verified</Badge> : <Badge variant="secondary">Unverified</Badge>) : null}
              </Field>
              <Field label="Phone">{u.phone ?? '—'}</Field>
              <Field label="Language">{({ en: 'English', ml: 'Malayalam', hi: 'Hindi' } as Record<string, string>)[u.locale] ?? u.locale}</Field>
              <Field label="Last login">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</Field>
              <Field label="Preparing for">
                {u.exams.length ? u.exams.map((e) => e.name).join(', ') : 'Not chosen'}
              </Field>
              <Field label="Level">{u.preparationLevel ?? '—'}</Field>
              <Field label="Streak">
                {u.streak ? `${u.streak.currentStreak} days (best ${u.streak.longestStreak})` : '—'}
              </Field>
              <Field label="XP">{u.xp.toLocaleString('en-IN')}</Field>
              <Field label="Plan">
                {u.activePlan ? `${u.activePlan.name} until ${formatDateTime(u.activePlan.endsAt)}` : 'Free'}
              </Field>
              <Field label="Roles">{u.roles.map((r) => r.name).join(', ') || '—'}</Field>
              <Field label="Onboarding">{u.onboardingCompleted ? 'Completed' : 'Not finished'}</Field>
              <Field label="Joined">{formatDateTime(u.createdAt)}</Field>
              <Field label="Phone verified">{u.phone ? (u.phoneVerified ? 'Yes' : 'No') : '—'}</Field>
              <Field label="Date of birth">
                {u.studentRecords.find((r) => r.dateOfBirth)?.dateOfBirth
                  ? formatDate(u.studentRecords.find((r) => r.dateOfBirth)!.dateOfBirth!)
                  : u.birthYear
                    ? `Born ${u.birthYear} (year only; full date not given)`
                    : '—'}
              </Field>
              <Field label="Age">{u.birthYear ? `${new Date().getFullYear() - u.birthYear} years` : '—'}</Field>
              <Field label="Daily study target">{u.dailyStudyTargetMin ? `${u.dailyStudyTargetMin} min` : '—'}</Field>
              <Field label="Prefers Malayalam">{u.preferMalayalam ? 'Yes' : 'No'}</Field>
              <Field label="District">{u.district ?? '—'}</Field>
              <Field label="Leaderboard nickname">{u.leaderboardNickname ?? '—'}</Field>
              <Field label="User ID">
                <span className="font-mono text-xs">{u.id}</span>
              </Field>
            </dl>
            {u.studentRecords.length ? (
              <div className="mt-6 border-t pt-4">
                <p className="mb-3 text-sm font-semibold">Institute student records</p>
                <div className="grid gap-4">
                  {u.studentRecords.map((r, i) => (
                    <dl key={i} className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
                      <Field label="Institute">{r.institute}</Field>
                      <Field label="Student code">{r.studentCode ?? '—'}</Field>
                      <Field label="Admission no.">{r.admissionNumber ?? '—'}</Field>
                      <Field label="Status">{r.status}</Field>
                      <Field label="Date of birth">{r.dateOfBirth ? formatDate(r.dateOfBirth) : '—'}</Field>
                      <Field label="Phone">{r.phone ?? '—'}</Field>
                      <Field label="Address">{r.address ?? '—'}</Field>
                    </dl>
                  ))}
                </div>
              </div>
            ) : null}
          </Card>
        </TabsContent>

        <TabsContent value="subscription">
          <TabBody q={subs} empty={(d) => d.length === 0}>
            {(rows) => (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plan</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Starts</TableHead>
                      <TableHead>Ends</TableHead>
                      <TableHead>Auto-pay</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-semibold">{s.plan.name}</TableCell>
                        <TableCell><Badge variant={s.status === 'ACTIVE' ? 'success' : 'secondary'}>{s.status}</Badge></TableCell>
                        <TableCell>{formatDateTime(s.startsAt)}</TableCell>
                        <TableCell>{formatDateTime(s.endsAt)}</TableCell>
                        <TableCell>{s.autoRenew ? 'On' : 'Off'}</TableCell>
                        <TableCell className="text-right tabular">{inr(s.plan.priceInPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabBody>
        </TabsContent>

        <TabsContent value="payments">
          <TabBody q={pays} empty={(d) => d.length === 0}>
            {(rows) => (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>For</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Gateway ID</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="tabular">{formatDateTime(p.paidAt ?? p.createdAt)}</TableCell>
                        <TableCell>{p.purpose === 'LIVE_CLASS' ? 'Live class' : 'Subscription'}</TableCell>
                        <TableCell><Badge variant={PAY_VARIANT[p.status] ?? 'secondary'}>{p.status}</Badge></TableCell>
                        <TableCell>{p.method ?? '—'}</TableCell>
                        <TableCell className="font-mono text-xs">{p.providerPaymentId ?? '—'}</TableCell>
                        <TableCell className="text-right tabular">{inr(p.amountInPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabBody>
        </TabsContent>

        <TabsContent value="progress">
          <TabBody q={progress} empty={(d) => d.questionsAttempted === 0 && d.attemptsByType.length === 0}>
            {(p) => (
              <div className="grid gap-4">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    ['Questions answered', p.questionsAttempted.toLocaleString('en-IN')],
                    ['Accuracy', p.accuracy === null ? '—' : `${p.accuracy}%`],
                    ['Chapters practised', p.topicsPracticed.toLocaleString('en-IN')],
                    ['Practice time', `${p.timeSpentMin.toLocaleString('en-IN')} min`],
                  ].map(([l, v]) => (
                    <Card key={l} className="p-4">
                      <p className="text-xs font-semibold text-muted-foreground">{l}</p>
                      <p className="mt-1 text-xl font-bold tabular">{v}</p>
                    </Card>
                  ))}
                </div>
                {p.recentTopics.length ? (
                  <Card className="overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Chapter</TableHead>
                          <TableHead>Subject</TableHead>
                          <TableHead className="text-right">Questions</TableHead>
                          <TableHead className="text-right">Accuracy</TableHead>
                          <TableHead>Last practised</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {p.recentTopics.map((t) => (
                          <TableRow key={t.topicId}>
                            <TableCell className="font-semibold">{t.topic}</TableCell>
                            <TableCell>{t.subject ?? '—'}</TableCell>
                            <TableCell className="text-right tabular">{t.questionsAttempted}</TableCell>
                            <TableCell className="text-right tabular">{t.accuracy}%</TableCell>
                            <TableCell>{t.lastPracticedAt ? timeAgo(t.lastPracticedAt) : '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Card>
                ) : null}
              </div>
            )}
          </TabBody>
        </TabsContent>

        <TabsContent value="attempts">
          <TabBody q={attempts} empty={(d) => d.items.length === 0}>
            {(d) => (
              <Card className="overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Started</TableHead>
                      <TableHead>Test</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Score</TableHead>
                      <TableHead className="text-right">Accuracy</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.items.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="tabular">{formatDateTime(a.startedAt)}</TableCell>
                        <TableCell className="font-semibold">{a.title}</TableCell>
                        <TableCell>{a.type === 'MOCK_TEST' ? 'Mock test' : a.type === 'QUIZ' ? 'Quiz' : 'Practice'}</TableCell>
                        <TableCell><Badge variant={a.status === 'IN_PROGRESS' ? 'warning' : 'secondary'}>{a.status.replace('_', ' ').toLowerCase()}</Badge></TableCell>
                        <TableCell className="text-right tabular">{a.score === null ? '—' : `${a.score} / ${a.maxScore ?? '?'}`}</TableCell>
                        <TableCell className="text-right tabular">{a.accuracy === null ? '—' : `${a.accuracy}%`}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-end gap-2 border-t px-3 py-2 text-sm text-muted-foreground">
                  Page {d.meta.page} of {Math.max(d.meta.totalPages, 1)}
                  <Button variant="outline" size="sm" disabled={attemptPage <= 1} onClick={() => setAttemptPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={attemptPage >= d.meta.totalPages} onClick={() => setAttemptPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              </Card>
            )}
          </TabBody>
        </TabsContent>

        <TabsContent value="devices">
          <TabBody q={devices} empty={(d) => d.devices.length === 0 && d.sessions.length === 0}>
            {(d) => (
              <div className="grid gap-4">
                <Card className="overflow-hidden">
                  <p className="border-b px-4 py-2.5 text-sm font-semibold">Sign-in sessions</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Signed in</TableHead>
                        <TableHead>Last used</TableHead>
                        <TableHead>Device</TableHead>
                        <TableHead>IP</TableHead>
                        <TableHead>State</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {d.sessions.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell className="tabular">{formatDateTime(s.createdAt)}</TableCell>
                          <TableCell>{s.lastUsedAt ? timeAgo(s.lastUsedAt) : '—'}</TableCell>
                          <TableCell className="max-w-64 truncate">{s.deviceInfo ?? 'Not recorded'}</TableCell>
                          <TableCell className="font-mono text-xs">{s.ipAddress ?? '—'}</TableCell>
                          <TableCell><Badge variant={s.active ? 'success' : 'secondary'}>{s.active ? 'Active' : 'Ended'}</Badge></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
                <Card className="overflow-hidden">
                  <p className="border-b px-4 py-2.5 text-sm font-semibold">Push devices</p>
                  {d.devices.length ? (
                    <ul className="divide-y">
                      {d.devices.map((dv) => (
                        <li key={dv.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                          <span className="font-semibold capitalize">{dv.platform}</span>
                          <Badge variant={dv.isActive ? 'success' : 'secondary'}>{dv.isActive ? 'Receiving' : 'Off'}</Badge>
                          <span className="ml-auto text-muted-foreground">updated {timeAgo(dv.updatedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-3 text-sm text-muted-foreground">No push devices registered.</p>
                  )}
                </Card>
              </div>
            )}
          </TabBody>
        </TabsContent>

        <TabsContent value="notes">
          <NotesTab id={id} enabled={tab === 'notes'} />
        </TabsContent>

        <TabsContent value="activity">
          <TabBody q={audit} empty={(d) => d.length === 0}>
            {(rows) => (
              <Card className="divide-y">
                {rows.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <Badge variant="secondary" className="font-mono">{a.action}</Badge>
                    <span className="text-muted-foreground">by {a.actor?.displayName || a.actor?.email || 'System'}</span>
                    <span className="ml-auto text-muted-foreground tabular">{formatDateTime(a.createdAt)}</span>
                  </div>
                ))}
              </Card>
            )}
          </TabBody>
        </TabsContent>
      </Tabs>

      <UserActionDialog
        action={action}
        name={name}
        pending={act.isPending}
        onClose={() => setAction(null)}
        onConfirm={(reason) =>
          action && act.mutate({ action, reason: reason || undefined }, { onSuccess: () => setAction(null) })
        }
      />
      <ConfirmDialog
        open={confirmRevoke}
        onOpenChange={setConfirmRevoke}
        title={`Sign ${name} out everywhere?`}
        description="All their sessions end now. They can sign in again unless suspended."
        actionLabel="Sign out"
        onConfirm={() => {
          revoke.mutate();
          setConfirmRevoke(false);
        }}
      />
    </PermissionGate>
  );
}
