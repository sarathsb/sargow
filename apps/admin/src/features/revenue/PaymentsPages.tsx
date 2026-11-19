import type { ColumnDef } from '@tanstack/react-table';
import { DownloadIcon, Loader2Icon, RotateCcwIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { DataTable } from '@/components/common/data-table/DataTable';
import { useListParams } from '@/components/common/data-table/useListParams';
import { PermissionGate } from '@/components/common/PermissionGate';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/menus';
import { Badge, Skeleton } from '@/components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/overlays';
import { downloadFile } from '@/lib/api';
import { usePermission } from '@/lib/session';
import { formatDateTime, localized } from '@/lib/utils';
import { FilterSelect } from '../content-admin/ContentListPage';
import { inr, type PaymentRow, type SubscriptionRow, usePayment, usePayments, usePlans, useRefund, useSubscriptionActions, useSubscriptions } from './api';

const PAY_STATUS: Record<PaymentRow['status'], { label: string; v: 'success' | 'destructive' | 'warning' | 'secondary' }> = {
  SUCCESS: { label: 'Paid', v: 'success' },
  FAILED: { label: 'Failed', v: 'destructive' },
  REFUNDED: { label: 'Refunded', v: 'warning' },
  CREATED: { label: 'Not paid', v: 'secondary' },
  PENDING: { label: 'Pending', v: 'secondary' },
};

async function receipt(id: string, number: string | null) {
  try {
    await downloadFile(`/admin/payments/${id}/receipt.pdf`, `${number ?? 'receipt'}.pdf`);
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Could not download the receipt');
  }
}

function PaymentDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const p = usePayment(id);
  const refund = useRefund();
  const canRefund = usePermission('payment.refund');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [revoke, setRevoke] = useState(true);
  const [open, setOpen] = useState(false);
  const d = p.data;
  const rupees = Number(amount);
  const max = d ? d.refundableInPaise / 100 : 0;
  const amountError = amount && !(rupees >= 1 && rupees <= max) ? `Between ₹1 and ${inr(d?.refundableInPaise ?? 0)}` : '';
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        {p.isError ? (
          <ErrorState error={p.error} onRetry={() => p.refetch()} />
        ) : !d ? (
          <Skeleton className="h-64" />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {inr(d.amountInPaise)} <Badge variant={PAY_STATUS[d.status].v}>{PAY_STATUS[d.status].label}</Badge>
              </DialogTitle>
              <DialogDescription>
                <Link to={`/users/${d.user.id}`} className="font-semibold text-foreground hover:underline" onClick={onClose}>{d.user.displayName || d.user.email}</Link>
                {' · '}{d.purpose === 'LIVE_CLASS' ? 'Live class' : `Plan ${d.planCode ?? d.subscription?.plan.code ?? ''}`}
                {d.subscription?.mode === 'AUTOPAY' ? ' · auto-pay' : ''}
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {[
                ['Receipt', d.receiptNumber ?? '—'],
                ['Paid', d.paidAt ? formatDateTime(d.paidAt) : '—'],
                ['Gateway payment', d.providerPaymentId ?? '—'],
                ['Gateway order', d.providerOrderId ?? '—'],
                ['Method', d.method ?? '—'],
                ['Coupon', d.couponRedemption?.coupon.code ?? '—'],
              ].map(([k, v]) => (
                <div key={k}><dt className="text-xs font-semibold text-muted-foreground">{k}</dt><dd className="truncate font-mono text-xs">{v}</dd></div>
              ))}
            </dl>
            {d.platformRefunds.length ? (
              <div className="rounded-md border">
                <p className="border-b px-3 py-1.5 text-xs font-semibold text-muted-foreground">Refunds</p>
                {d.platformRefunds.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="font-semibold tabular">{inr(r.amountInPaise)}</span>
                    <Badge variant={r.status === 'SUCCESS' ? 'success' : r.status === 'FAILED' ? 'destructive' : 'secondary'}>{r.status.toLowerCase()}</Badge>
                    {r.revokedAccess ? <Badge variant="outline">access ended</Badge> : null}
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.reason}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)} · {r.createdBy?.displayName || r.createdBy?.email}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {open ? (
              <div className="grid gap-3 rounded-md border p-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="rf-amount">Refund amount (₹, up to {inr(d.refundableInPaise)})</Label>
                  <Input id="rf-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  {amountError ? <p className="text-xs text-destructive">{amountError}</p> : null}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="rf-reason">Reason</Label>
                  <Textarea id="rf-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Charged twice" />
                </div>
                <label className="flex items-center gap-2 text-sm"><Checkbox checked={revoke} onCheckedChange={(c) => setRevoke(Boolean(c))} /> End the learner's premium access now</label>
              </div>
            ) : null}
            <DialogFooter>
              {d.receiptNumber ? <Button variant="outline" onClick={() => receipt(d.id, d.receiptNumber)}><DownloadIcon /> Receipt PDF</Button> : null}
              {canRefund && d.purpose === 'SUBSCRIPTION' && d.refundableInPaise > 0 ? (
                open ? (
                  <Button
                    variant="destructive"
                    disabled={!amount || Boolean(amountError) || reason.trim().length < 3 || refund.isPending}
                    onClick={() => refund.mutate({ id: d.id, amountInPaise: Math.round(rupees * 100), reason: reason.trim(), revokeAccess: revoke }, { onSuccess: () => { setOpen(false); p.refetch(); } })}
                  >
                    {refund.isPending ? <Loader2Icon className="animate-spin" /> : null} Refund {amount ? `₹${amount}` : ''}
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => { setOpen(true); setAmount(String(max)); }}><RotateCcwIcon /> Refund</Button>
                )
              ) : null}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function TransactionsPage() {
  const list = useListParams({ limit: 25 });
  const payments = usePayments(list.params);
  const [open, setOpen] = useState<string | null>(null);
  const f = list.params.filters;
  const columns = useMemo<ColumnDef<PaymentRow, unknown>[]>(
    () => [
      { id: 'createdAt', accessorFn: (r) => r.createdAt, header: 'When', meta: { label: 'When', sortField: 'createdAt', csv: (r) => r.createdAt }, cell: ({ row }) => <span className="whitespace-nowrap tabular">{formatDateTime(row.original.paidAt ?? row.original.createdAt)}</span> },
      {
        id: 'user',
        accessorFn: (r) => r.user.email ?? '',
        header: 'Learner',
        meta: { label: 'Learner' },
        cell: ({ row }) => <span className="block max-w-52 truncate"><span className="font-semibold">{row.original.user.displayName || row.original.user.email}</span><span className="block truncate text-xs text-muted-foreground">{row.original.user.email}</span></span>,
      },
      { id: 'for', accessorFn: (r) => (r.purpose === 'LIVE_CLASS' ? 'Live class' : r.planCode ?? 'Plan'), header: 'For', meta: { label: 'For' } },
      {
        id: 'amountInPaise',
        accessorFn: (r) => r.amountInPaise / 100,
        header: 'Amount',
        meta: { label: 'Amount (₹)', sortField: 'amountInPaise', align: 'right' },
        cell: ({ row }) => (
          <span>
            {inr(row.original.amountInPaise)}
            {row.original.refundedInPaise ? <span className="block text-xs text-warning">−{inr(row.original.refundedInPaise)} refunded</span> : null}
          </span>
        ),
      },
      { id: 'status', accessorFn: (r) => r.status, header: 'Status', meta: { label: 'Status' }, cell: ({ row }) => <Badge variant={PAY_STATUS[row.original.status].v}>{PAY_STATUS[row.original.status].label}</Badge> },
      { id: 'method', accessorFn: (r) => r.method ?? '', header: 'Method', meta: { label: 'Method' } },
      { id: 'receiptNumber', accessorFn: (r) => r.receiptNumber ?? '', header: 'Receipt', meta: { label: 'Receipt' }, cell: ({ row }) => <span className="font-mono text-xs">{row.original.receiptNumber ?? '—'}</span> },
    ],
    [],
  );
  return (
    <PermissionGate permission="payment.read" page>
      <PageHeader
        title="Transactions"
        description={payments.data ? `${inr(payments.data.totals.successInPaise)} collected in this view. Institute fees are on each institute's Fees page.` : 'Every platform payment: plans and live classes.'}
      />
      <DataTable
        tableKey="payments"
        columns={columns}
        data={payments.data}
        isPending={payments.isPending}
        error={payments.error}
        onRetry={() => payments.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Email, name, receipt or gateway ID"
        onRowClick={(r) => setOpen(r.id)}
        savedViews
        empty={{ title: 'No payments yet', description: 'Payments appear here as learners buy plans and classes.' }}
        filters={
          <>
            <FilterSelect label="Status" value={f.status} onChange={(v) => list.setFilter('status', v)} options={Object.entries(PAY_STATUS).map(([value, s]) => ({ value, label: s.label }))} />
            <FilterSelect label="For" value={f.purpose} onChange={(v) => list.setFilter('purpose', v)} options={[{ value: 'SUBSCRIPTION', label: 'Plans' }, { value: 'LIVE_CLASS', label: 'Live classes' }]} />
            <Input type="date" aria-label="From date" className="h-8 w-36" value={f.from ?? ''} onChange={(e) => list.setFilter('from', e.target.value || null)} />
            <Input type="date" aria-label="To date" className="h-8 w-36" value={f.to ?? ''} onChange={(e) => list.setFilter('to', e.target.value || null)} />
          </>
        }
      />
      {open ? <PaymentDialog id={open} onClose={() => setOpen(null)} /> : null}
    </PermissionGate>
  );
}

const SUB_STATUS: Record<SubscriptionRow['status'], { label: string; v: 'success' | 'destructive' | 'warning' | 'secondary' | 'outline' }> = {
  ACTIVE: { label: 'Active', v: 'success' },
  PENDING: { label: 'Waiting for first charge', v: 'secondary' },
  TRIAL: { label: 'Trial', v: 'secondary' },
  PAST_DUE: { label: 'Payment failing', v: 'destructive' },
  CANCELLED: { label: 'Cancelled', v: 'outline' },
  EXPIRED: { label: 'Expired', v: 'outline' },
};

function SubscriptionAction({ sub, kind, onClose }: { sub: SubscriptionRow; kind: 'cancel' | 'extend'; onClose: () => void }) {
  const { cancel, extend } = useSubscriptionActions();
  const [reason, setReason] = useState('');
  const [days, setDays] = useState('7');
  const [atEnd, setAtEnd] = useState(true);
  const busy = cancel.isPending || extend.isPending;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{kind === 'cancel' ? 'Cancel subscription' : 'Add free days'}</DialogTitle>
          <DialogDescription>{sub.user.displayName || sub.user.email} · {localized(sub.plan.name)}{sub.mode === 'AUTOPAY' ? ' · auto-pay' : ''}</DialogDescription>
        </DialogHeader>
        {kind === 'cancel' ? (
          <div className="grid gap-2 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={atEnd} onChange={() => setAtEnd(true)} /> Stop renewing; keep access until {formatDateTime(sub.endsAt).split(',')[0]}</label>
            <label className="flex items-center gap-2"><input type="radio" checked={!atEnd} onChange={() => setAtEnd(false)} /> End access now (refund separately under Transactions)</label>
          </div>
        ) : (
          <div className="grid gap-1.5"><Label htmlFor="ext-days">Days to add</Label><Input id="ext-days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} /></div>
        )}
        <div className="grid gap-1.5"><Label htmlFor="sub-reason">Reason (kept in the audit log)</Label><Textarea id="sub-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Back</Button>
          <Button
            variant={kind === 'cancel' ? 'destructive' : 'default'}
            disabled={busy || reason.trim().length < 3 || (kind === 'extend' && !(Number(days) >= 1 && Number(days) <= 365))}
            onClick={() =>
              kind === 'cancel'
                ? cancel.mutate({ id: sub.id, atPeriodEnd: atEnd, reason: reason.trim() }, { onSuccess: onClose })
                : extend.mutate({ id: sub.id, days: Number(days), reason: reason.trim() }, { onSuccess: onClose })
            }
          >
            {kind === 'cancel' ? 'Cancel subscription' : `Add ${days || 0} days`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SubscriptionsPage() {
  const list = useListParams({ limit: 25 });
  const subs = useSubscriptions(list.params);
  const plans = usePlans();
  const canManage = usePermission('subscription.manage');
  const [action, setAction] = useState<{ sub: SubscriptionRow; kind: 'cancel' | 'extend' } | null>(null);
  const f = list.params.filters;
  const columns = useMemo<ColumnDef<SubscriptionRow, unknown>[]>(
    () => [
      {
        id: 'user',
        accessorFn: (r) => r.user.email ?? '',
        header: 'Learner',
        meta: { label: 'Learner' },
        cell: ({ row }) => <Link to={`/users/${row.original.user.id}`} className="block max-w-52 truncate font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>{row.original.user.displayName || row.original.user.email}</Link>,
      },
      { id: 'plan', accessorFn: (r) => localized(r.plan.name), header: 'Plan', meta: { label: 'Plan' } },
      { id: 'mode', accessorFn: (r) => r.mode, header: 'Billing', meta: { label: 'Billing' }, cell: ({ row }) => (row.original.mode === 'AUTOPAY' ? <Badge>Auto-pay{row.original.autoRenew ? '' : ' (stopped)'}</Badge> : <Badge variant="outline">One-time</Badge>) },
      { id: 'status', accessorFn: (r) => r.status, header: 'Status', meta: { label: 'Status' }, cell: ({ row }) => <Badge variant={SUB_STATUS[row.original.status].v}>{SUB_STATUS[row.original.status].label}</Badge> },
      { id: 'endsAt', accessorFn: (r) => r.endsAt, header: 'Access until', meta: { label: 'Access until', sortField: 'endsAt' }, cell: ({ row }) => <span className="tabular">{formatDateTime(row.original.endsAt)}</span> },
      { id: 'payments', accessorFn: (r) => r._count.payments, header: 'Payments', meta: { label: 'Payments', align: 'right' } },
      {
        id: 'actions',
        header: '',
        enableHiding: false,
        meta: { label: 'Actions' },
        cell: ({ row }) =>
          canManage ? (
            <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" variant="ghost" onClick={() => setAction({ sub: row.original, kind: 'extend' })}>Add days</Button>
              {row.original.status !== 'CANCELLED' && row.original.status !== 'EXPIRED' ? <Button size="sm" variant="ghost" onClick={() => setAction({ sub: row.original, kind: 'cancel' })}>Cancel</Button> : null}
            </span>
          ) : null,
      },
    ],
    [canManage],
  );
  return (
    <PermissionGate permission="subscription.read" page>
      <PageHeader title="Subscriptions" description="Who has premium, until when, and how they pay. Payment failing means an auto-pay charge didn't go through." />
      <DataTable
        tableKey="subscriptions"
        columns={columns}
        data={subs.data}
        isPending={subs.isPending}
        error={subs.error}
        onRetry={() => subs.refetch()}
        list={list}
        getRowId={(r) => r.id}
        searchPlaceholder="Learner email or name"
        savedViews
        empty={{ title: 'No subscriptions yet' }}
        filters={
          <>
            <FilterSelect label="Status" value={f.status} onChange={(v) => list.setFilter('status', v)} options={Object.entries(SUB_STATUS).map(([value, s]) => ({ value, label: s.label }))} />
            <FilterSelect label="Billing" value={f.mode} onChange={(v) => list.setFilter('mode', v)} options={[{ value: 'AUTOPAY', label: 'Auto-pay' }, { value: 'ONE_TIME', label: 'One-time' }]} />
            <FilterSelect label="Plan" value={f.planId} onChange={(v) => list.setFilter('planId', v)} options={(plans.data ?? []).map((p) => ({ value: p.id, label: localized(p.name) }))} />
            <FilterSelect label="Ending" value={f.endingInDays} onChange={(v) => list.setFilter('endingInDays', v)} options={[{ value: '7', label: 'In 7 days' }, { value: '30', label: 'In 30 days' }]} />
          </>
        }
      />
      {action ? <SubscriptionAction sub={action.sub} kind={action.kind} onClose={() => setAction(null)} /> : null}
    </PermissionGate>
  );
}

