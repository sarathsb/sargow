import { useEffect, useState, type FormEvent } from 'react';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';
import {
  MOCK_FEE_PLANS,
  MOCK_FEE_REPORT,
  MOCK_ORGS,
  MOCK_RECEIPTS,
} from '../../../lib/mockData';
import {
  listMyOrganizations,
  type Organization,
} from '../../organizations/api';
import {
  listStudents,
  type Student,
} from '../../organizations/people-academic-api';
import {
  assignFeePlan,
  createFeeCheckout,
  createFeePlan,
  feeReport,
  listFeeAssignments,
  listFeePlans,
  listFeeReceipts,
  recordManualPayment,
  type FeeAssignment,
  type FeePlan,
  type FeeReceipt,
  type FeeReport,
} from '../api';
import { isPresentationMode } from '../../../lib/presentationMode';

function paiseToInr(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function FeesPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [plans, setPlans] = useState<FeePlan[]>([]);
  const [assignments, setAssignments] = useState<FeeAssignment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [report, setReport] = useState<FeeReport | null>(null);
  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [usingMock, setUsingMock] = useState(false);
  const [planCode, setPlanCode] = useState('ANNUAL');
  const [planName, setPlanName] = useState('Annual Tuition');
  const [planAmount, setPlanAmount] = useState('50000');
  const [installments, setInstallments] = useState('2');
  const [assignPlanId, setAssignPlanId] = useState('');
  const [assignStudentId, setAssignStudentId] = useState('');
  const [manualInstallmentId, setManualInstallmentId] = useState('');
  const [manualAmount, setManualAmount] = useState('');

  async function load(orgId: string) {
    setError('');
    if (isPresentationMode()) {
      setPlans(MOCK_FEE_PLANS as FeePlan[]);
      setReport(MOCK_FEE_REPORT as FeeReport);
      setReceipts(MOCK_RECEIPTS as FeeReceipt[]);
      setAssignments([]);
      setStudents([]);
      setUsingMock(true);
      setAssignPlanId(MOCK_FEE_PLANS[0].id);
      return;
    }
    try {
      const [planList, assignmentList, studentList, summary, receiptList] =
        await Promise.all([
          listFeePlans(orgId),
          listFeeAssignments(orgId),
          listStudents(orgId),
          feeReport(orgId),
          listFeeReceipts(orgId),
        ]);
      setPlans(planList);
      setAssignments(assignmentList);
      setStudents(studentList);
      setReport(summary);
      setReceipts(receiptList);
      setUsingMock(false);
      setAssignPlanId((id) => id || planList[0]?.id || '');
      setAssignStudentId((id) => id || studentList[0]?.id || '');
    } catch (err) {
      setPlans([]);
      setAssignments([]);
      setStudents([]);
      setReport(null);
      setReceipts([]);
      setUsingMock(false);
      setError(err instanceof Error ? err.message : 'Failed to load fees');
    }
  }

  useEffect(() => {
    if (isPresentationMode()) {
      setOrgs(MOCK_ORGS as Organization[]);
      setActiveId(MOCK_ORGS[0].id);
      void load(MOCK_ORGS[0].id);
      return;
    }
    listMyOrganizations()
      .then((mine) => {
        setOrgs(mine);
        const selected =
          activeId && mine.some((o) => o.id === activeId)
            ? activeId
            : mine[0]?.id ?? null;
        if (selected) {
          setActiveOrganizationId(selected);
          setActiveId(selected);
          return load(selected);
        }
      })
      .catch((err) => {
        setOrgs([]);
        setError(err instanceof Error ? err.message : 'Failed to load orgs');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCreatePlan(e: FormEvent) {
    e.preventDefault();
    if (!activeId || usingMock) {
      setMessage('Presentation mode — connect API to create plans.');
      return;
    }
    setMessage('');
    try {
      await createFeePlan(activeId, {
        code: planCode,
        name: planName,
        totalAmountInPaise: Math.round(Number(planAmount) * 100),
        installmentCount: Number(installments) || 1,
      });
      setMessage('Fee plan created');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create plan failed');
    }
  }

  async function onAssign(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !assignPlanId || !assignStudentId || usingMock) {
      setMessage('Presentation mode — connect API to assign plans.');
      return;
    }
    setMessage('');
    try {
      await assignFeePlan(activeId, {
        feePlanId: assignPlanId,
        studentProfileId: assignStudentId,
      });
      setMessage('Fee plan assigned');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assign failed');
    }
  }

  async function onManualPay(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !manualInstallmentId || !manualAmount || usingMock) {
      setMessage('Presentation mode — connect API to record payments.');
      return;
    }
    setMessage('');
    try {
      await recordManualPayment(activeId, manualInstallmentId, {
        amountInPaise: Math.round(Number(manualAmount) * 100),
        method: 'CASH',
      });
      setMessage('Manual payment recorded');
      setManualAmount('');
      await load(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    }
  }

  async function onCheckout(installmentId: string) {
    if (!activeId || usingMock) {
      setMessage('Presentation mode — checkout requires live fee installments.');
      return;
    }
    setMessage('');
    try {
      const checkout = await createFeeCheckout(activeId, installmentId);
      setMessage(
        `Checkout ready: order ${checkout.providerOrderId} (${paiseToInr(checkout.amountInPaise)})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    }
  }

  const summary = usingMock ? (MOCK_FEE_REPORT as FeeReport) : report;

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            {usingMock ? 'Presentation mode · sample fees' : 'Live fee desk'}
          </div>
          <h1>Fee desk</h1>
          <p>Plans, installments, receipts, and reminders for institute collections.</p>
        </div>
        {orgs.length > 0 ? (
          <label className="field" style={{ margin: 0, minWidth: 220 }}>
            <span>Institute</span>
            <select
              value={activeId ?? ''}
              onChange={(e) => {
                setActiveOrganizationId(e.target.value);
                setActiveId(e.target.value);
                void load(e.target.value);
              }}
            >
              {orgs.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {error ? <div className="error">{error}</div> : null}
      {message ? <p className="chip chip-accent">{message}</p> : null}

      {!summary ? (
        <section className="panel">
          <p className="muted">No fee summary available for this institute.</p>
        </section>
      ) : (
      <>
      <div className="card-grid">
        <div className="stat-card">
          <h3>Assigned</h3>
          <p>{paiseToInr(summary.totals.assignedInPaise)}</p>
        </div>
        <div className="stat-card">
          <h3>Collected</h3>
          <p>{paiseToInr(summary.totals.collectedInPaise)}</p>
        </div>
        <div className="stat-card">
          <h3>Pending</h3>
          <p>{paiseToInr(summary.totals.pendingInPaise)}</p>
        </div>
        <div className="stat-card">
          <h3>Overdue</h3>
          <p>{paiseToInr(summary.totals.overdueInPaise)}</p>
          <div className="delta">{summary.overdueCount} installments</div>
        </div>
      </div>

      <div className="layout-2" style={{ marginTop: '1rem' }}>
        <section className="panel">
          <h2>Create fee plan</h2>
          <form onSubmit={onCreatePlan} className="form-grid" style={{ marginTop: '0.85rem' }}>
            <label className="field">
              <span>Code</span>
              <input value={planCode} onChange={(e) => setPlanCode(e.target.value)} required />
            </label>
            <label className="field">
              <span>Name</span>
              <input value={planName} onChange={(e) => setPlanName(e.target.value)} required />
            </label>
            <label className="field">
              <span>Total (INR)</span>
              <input
                type="number"
                min="1"
                step="0.01"
                value={planAmount}
                onChange={(e) => setPlanAmount(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span>Installments</span>
              <input
                type="number"
                min="1"
                max="24"
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
              />
            </label>
            <div className="full">
              <button className="btn btn-inline" type="submit">
                Create plan
              </button>
            </div>
          </form>

          <h2 style={{ marginTop: '1.5rem' }}>Plans</h2>
          <ul className="activity-list">
            {plans.map((p) => (
              <li key={p.id} className="activity-item">
                <span className="tone-dot tone-ok" />
                <div>
                  <strong>
                    {p.code} — {p.name}
                  </strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {paiseToInr(p.totalAmountInPaise)} · {p.installmentCount} installment(s)
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2>Recent receipts</h2>
          <ul className="activity-list">
            {receipts.length === 0 ? (
              <li className="muted">No receipts yet.</li>
            ) : (
              receipts.map((r) => (
                <li key={r.id} className="activity-item">
                  <span className="tone-dot tone-info" />
                  <div>
                    <strong>{r.receiptNumber}</strong>
                    <div className="muted" style={{ fontSize: '0.85rem' }}>
                      {paiseToInr(r.amountInPaise)} · {r.method || '—'}
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>

          <h2 style={{ marginTop: '1.5rem' }}>Assign / collect</h2>
          <form onSubmit={onAssign} style={{ display: 'grid', gap: 10, marginTop: 12 }}>
            <label className="field">
              <span>Plan</span>
              <select
                value={assignPlanId}
                onChange={(e) => setAssignPlanId(e.target.value)}
                required
              >
                <option value="">Select plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Student</span>
              <select
                value={assignStudentId}
                onChange={(e) => setAssignStudentId(e.target.value)}
                required={!usingMock}
              >
                <option value="">Select student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user?.displayName || s.user?.email || s.id}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn btn-inline" type="submit">
              Assign plan
            </button>
          </form>

          <form onSubmit={onManualPay} style={{ display: 'grid', gap: 10, marginTop: 20 }}>
            <label className="field">
              <span>Installment</span>
              <select
                value={manualInstallmentId}
                onChange={(e) => setManualInstallmentId(e.target.value)}
                required={!usingMock}
              >
                <option value="">Select installment</option>
                {assignments.flatMap((a) =>
                  (a.installments ?? [])
                    .filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED')
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {a.studentProfile?.user?.displayName ||
                          a.studentProfile?.user?.email}{' '}
                        — #{i.sequence} remaining{' '}
                        {paiseToInr(i.amountInPaise - i.paidAmountInPaise)}
                      </option>
                    )),
                )}
              </select>
            </label>
            <label className="field">
              <span>Amount (INR)</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={manualAmount}
                onChange={(e) => setManualAmount(e.target.value)}
                required={!usingMock}
              />
            </label>
            <button className="btn btn-inline" type="submit">
              Record cash payment
            </button>
          </form>
        </section>
      </div>

      {assignments.length > 0 ? (
        <section className="panel" style={{ marginTop: '1rem' }}>
          <h2>Assignments</h2>
          <ul className="activity-list">
            {assignments.map((a) => (
              <li key={a.id} className="activity-item">
                <span className="tone-dot tone-ok" />
                <div style={{ width: '100%' }}>
                  <strong>
                    {a.studentProfile?.user?.displayName ||
                      a.studentProfile?.user?.email}{' '}
                    — {a.feePlan?.name}
                  </strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {a.status} · net {paiseToInr(a.netAmountInPaise)} · paid{' '}
                    {paiseToInr(a.paidAmountInPaise)}
                  </div>
                  <div className="actions" style={{ marginTop: 8 }}>
                    {(a.installments ?? [])
                      .filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED')
                      .map((i) => (
                        <button
                          key={i.id}
                          type="button"
                          className="btn-ghost"
                          onClick={() => void onCheckout(i.id)}
                        >
                          Checkout #{i.sequence}
                        </button>
                      ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </>
      )}
    </>
  );
}
