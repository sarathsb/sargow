import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SelectField, TextField } from '@/components/common/Field';
import { QueryList } from '@/components/common/QueryList';
import { StatCard } from '@/components/common/StatCard';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Badge, Card, Skeleton } from '@/components/ui/misc';
import { listStudents } from '../../organizations/people-academic-api';
import { useInstitute, useInstituteWrite } from '../../organizations/useInstitute';
import {
  assignFeePlan,
  createFeeCheckout,
  createFeePlan,
  feeReport,
  listFeeAssignments,
  listFeePlans,
  listFeeReceipts,
  recordManualPayment,
} from '../api';

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const NEW_PLAN = { code: '', name: '', total: '', installments: '1' };

const submit = (write: () => void) => (e: FormEvent) => {
  e.preventDefault();
  write();
};

export function FeesPage() {
  const { orgId } = useInstitute();
  const key = (name: string) => ['institute', orgId, name];
  const report = useQuery({ queryKey: key('fee-report'), queryFn: () => feeReport(orgId) });
  const plans = useQuery({ queryKey: key('fee-plans'), queryFn: () => listFeePlans(orgId) });
  const assignments = useQuery({ queryKey: key('fee-assignments'), queryFn: () => listFeeAssignments(orgId) });
  const receipts = useQuery({ queryKey: key('fee-receipts'), queryFn: () => listFeeReceipts(orgId) });
  const students = useQuery({ queryKey: key('students'), queryFn: () => listStudents(orgId) });

  const [plan, setPlan] = useState(NEW_PLAN);
  const [assign, setAssign] = useState({ feePlanId: '', studentProfileId: '' });
  const [pay, setPay] = useState({ installmentId: '', amount: '' });
  const [confirmPay, setConfirmPay] = useState(false);

  const due = (assignments.data ?? []).flatMap((a) =>
    (a.installments ?? [])
      .filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED')
      .map((i) => ({
        id: i.id,
        left: i.amountInPaise - i.paidAmountInPaise,
        label: `${a.studentProfile?.user?.displayName ?? a.studentProfile?.user?.email} · #${i.sequence}`,
      })),
  );
  const paying = due.find((d) => d.id === pay.installmentId);

  const createPlan = useInstituteWrite(
    () =>
      createFeePlan(orgId, {
        code: plan.code,
        name: plan.name,
        totalAmountInPaise: Math.round(Number(plan.total) * 100),
        installmentCount: Number(plan.installments) || 1,
      }),
    'Fee plan created',
    () => setPlan(NEW_PLAN),
  );
  const assignPlan = useInstituteWrite(() => assignFeePlan(orgId, assign), 'Fee plan assigned');
  const recordCash = useInstituteWrite(
    () => recordManualPayment(orgId, pay.installmentId, { amountInPaise: Math.round(Number(pay.amount) * 100), method: 'CASH' }),
    'Payment recorded',
    () => setPay({ installmentId: '', amount: '' }),
  );
  const checkout = useInstituteWrite(
    (installmentId: string) => createFeeCheckout(orgId, installmentId),
    'Checkout order created',
    (order) => toast.info(`Order ${order.providerOrderId} for ${inr(order.amountInPaise)}`, { duration: 15000 }),
  );

  const totals = report.data?.totals;

  return (
    <>
      <PageHeader title="Fees" description="Plans, installments, payments and receipts." />
      <div className="grid gap-4">
        {report.isError ? (
          <ErrorState error={report.error} onRetry={() => void report.refetch()} />
        ) : !totals ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Assigned" value={inr(totals.assignedInPaise)} />
            <StatCard label="Collected" value={inr(totals.collectedInPaise)} />
            <StatCard label="Pending" value={inr(totals.pendingInPaise)} />
            <StatCard label="Overdue" value={inr(totals.overdueInPaise)} hint={`${report.data?.overdueCount ?? 0} installments`} />
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Card className="p-4">
            <h2 className="text-lg font-bold">New fee plan</h2>
            <form className="mt-3 grid gap-3" onSubmit={submit(() => createPlan.mutate())}>
              <TextField label="Code" required value={plan.code} onValue={(code) => setPlan({ ...plan, code })} />
              <TextField label="Name" required value={plan.name} onValue={(name) => setPlan({ ...plan, name })} />
              <TextField label="Total (₹)" type="number" min={1} step="0.01" required value={plan.total} onValue={(total) => setPlan({ ...plan, total })} />
              <TextField label="Installments" type="number" min={1} max={24} required value={plan.installments} onValue={(installments) => setPlan({ ...plan, installments })} />
              <Button type="submit" className="justify-self-start" disabled={createPlan.isPending}>
                Create plan
              </Button>
            </form>
          </Card>
          <Card className="p-4">
            <h2 className="text-lg font-bold">Assign a plan</h2>
            <form className="mt-3 grid gap-3" onSubmit={submit(() => assignPlan.mutate())}>
              <SelectField
                label="Plan"
                required
                empty="Choose a plan"
                options={(plans.data ?? []).map((p) => [p.id, `${p.code}: ${p.name}`])}
                value={assign.feePlanId}
                onValue={(feePlanId) => setAssign({ ...assign, feePlanId })}
              />
              <SelectField
                label="Student"
                required
                empty="Choose a student"
                options={(students.data ?? []).map((s) => [s.id, s.user.displayName ?? s.user.email ?? s.id])}
                value={assign.studentProfileId}
                onValue={(studentProfileId) => setAssign({ ...assign, studentProfileId })}
              />
              <Button type="submit" className="justify-self-start" disabled={assignPlan.isPending}>
                Assign plan
              </Button>
            </form>
          </Card>
          <Card className="p-4">
            <h2 className="text-lg font-bold">Record cash payment</h2>
            <form className="mt-3 grid gap-3" onSubmit={submit(() => setConfirmPay(true))}>
              <SelectField
                label="Installment"
                required
                empty="Choose an installment"
                options={due.map((d) => [d.id, `${d.label} · ${inr(d.left)} left`])}
                value={pay.installmentId}
                onValue={(installmentId) => setPay({ ...pay, installmentId })}
              />
              <TextField label="Amount (₹)" type="number" min="0.01" step="0.01" required value={pay.amount} onValue={(amount) => setPay({ ...pay, amount })} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={recordCash.isPending}>
                  Record payment
                </Button>
                <Button variant="outline" disabled={!pay.installmentId || checkout.isPending} onClick={() => checkout.mutate(pay.installmentId)}>
                  Create online checkout
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Card className="p-4">
            <h2 className="text-lg font-bold">Plans</h2>
            <QueryList query={plans} empty="No fee plans yet">
              {(rows) => (
                <ul className="mt-2 divide-y text-sm">
                  {rows.map((p) => (
                    <li key={p.id} className="py-2">
                      <div className="font-medium">
                        {p.code}: {p.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {inr(p.totalAmountInPaise)} · {p.installmentCount} installments
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </QueryList>
          </Card>
          <Card className="p-4">
            <h2 className="text-lg font-bold">Assignments</h2>
            <QueryList query={assignments} empty="No plans assigned yet">
              {(rows) => (
                <ul className="mt-2 divide-y text-sm">
                  {rows.map((a) => (
                    <li key={a.id} className="py-2">
                      <div className="flex justify-between gap-2 font-medium">
                        {a.studentProfile?.user?.displayName ?? a.studentProfile?.user?.email}
                        <Badge variant="secondary">{a.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {a.feePlan?.name} · {inr(a.paidAmountInPaise)} of {inr(a.netAmountInPaise)} paid
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </QueryList>
          </Card>
          <Card className="p-4">
            <h2 className="text-lg font-bold">Recent receipts</h2>
            <QueryList query={receipts} empty="No receipts yet">
              {(rows) => (
                <ul className="mt-2 divide-y text-sm">
                  {rows.map((r) => (
                    <li key={r.id} className="flex justify-between gap-2 py-2">
                      <span className="font-medium">{r.receiptNumber}</span>
                      <span className="tabular">
                        {inr(r.amountInPaise)} · {r.method || '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </QueryList>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={confirmPay}
        onOpenChange={setConfirmPay}
        title={`Record ${inr(Math.round(Number(pay.amount) * 100))} in cash?`}
        description={`${paying?.label ?? 'This installment'}. A receipt is issued.`}
        actionLabel="Record"
        destructive={false}
        onConfirm={() => recordCash.mutate()}
      />
    </>
  );
}
