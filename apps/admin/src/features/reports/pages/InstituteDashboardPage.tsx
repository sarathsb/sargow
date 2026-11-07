import { useEffect, useState } from 'react';
import {
  getActiveOrganizationId,
  setActiveOrganizationId,
} from '../../../lib/api';
import {
  MOCK_EXAM_ANALYTICS,
  MOCK_INSTITUTE_DASHBOARD,
  MOCK_ORGS,
  MOCK_TOP_BATCHES,
} from '../../../lib/mockData';
import { isPresentationMode } from '../../../lib/presentationMode';
import {
  listMyOrganizations,
  type Organization,
} from '../../organizations/api';
import { exportReport } from '../../ops/api';
import {
  getExamAnalytics,
  getInstituteDashboard,
  type ExamAnalyticsRow,
  type InstituteDashboard,
} from '../api';

function inr(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function InstituteDashboardPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [activeId, setActiveId] = useState(getActiveOrganizationId());
  const [dash, setDash] = useState<InstituteDashboard | null>(null);
  const [exams, setExams] = useState<ExamAnalyticsRow[]>([]);
  const [usingMock, setUsingMock] = useState(false);
  const [error, setError] = useState('');

  async function load(orgId: string) {
    setError('');
    if (isPresentationMode()) {
      setDash(MOCK_INSTITUTE_DASHBOARD);
      setExams(MOCK_EXAM_ANALYTICS);
      setUsingMock(true);
      return;
    }
    try {
      const [d, e] = await Promise.all([
        getInstituteDashboard(orgId),
        getExamAnalytics(orgId),
      ]);
      setDash(d);
      setExams(e);
      setUsingMock(false);
    } catch (err) {
      setDash(null);
      setExams([]);
      setUsingMock(false);
      setError(err instanceof Error ? err.message : 'Failed to load institute dashboard');
    }
  }

  useEffect(() => {
    if (isPresentationMode()) {
      setOrgs(MOCK_ORGS as Organization[]);
      setActiveOrganizationId(MOCK_ORGS[0].id);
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
        setDash(null);
        setExams([]);
      })
      .catch((err) => {
        setOrgs([]);
        setError(err instanceof Error ? err.message : 'Failed to load orgs');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const view = usingMock ? MOCK_INSTITUTE_DASHBOARD : dash;
  const batchRows = usingMock ? MOCK_TOP_BATCHES : [];
  const examRows = usingMock ? MOCK_EXAM_ANALYTICS : exams;

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            {usingMock ? 'Presentation mode · mock ops' : 'Live institute snapshot'}
          </div>
          <h1>Institute operations</h1>
          <p>
            People, fees, attendance, and classroom exams — one calm view for
            coaching centre operators.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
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
          {!usingMock && activeId ? (
            <>
              <button
                type="button"
                className="btn btn-inline"
                onClick={() => void exportReport('dashboard')}
              >
                Export dashboard CSV
              </button>
              <button
                type="button"
                className="btn btn-inline"
                onClick={() => void exportReport('students')}
              >
                Export students CSV
              </button>
            </>
          ) : null}
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}

      {!view ? (
        <section className="panel">
          <p className="muted">
            {orgs.length === 0
              ? 'No institutes available. Join or create an organization to see ops data.'
              : 'Institute dashboard data is unavailable.'}
          </p>
        </section>
      ) : (
        <>
      <div className="card-grid">
        <div className="stat-card">
          <h3>Students</h3>
          <p>{view.counts.students.toLocaleString('en-IN')}</p>
          <div className="delta">{view.counts.staff} staff · {view.counts.batches} batches</div>
        </div>
        <div className="stat-card">
          <h3>Fee pending</h3>
          <p>{inr(view.fees.pendingInPaise)}</p>
          <div className="delta">Overdue {inr(view.fees.overdueInPaise)}</div>
        </div>
        <div className="stat-card">
          <h3>Collected today</h3>
          <p>{inr(view.fees.todayCollectedInPaise)}</p>
          <div className="delta">{view.fees.todayPaymentCount} payments</div>
        </div>
        <div className="stat-card">
          <h3>Upcoming exams</h3>
          <p>{view.counts.upcomingExams}</p>
          <div className="delta">{view.counts.openAttendanceSessions} open attendance</div>
        </div>
      </div>

      <div className="layout-2">
        <section className="panel">
          <h2>Batch health</h2>
          <p className="muted">Attendance and fee pressure by cohort.</p>
          {batchRows.length === 0 ? (
            <p className="muted" style={{ marginTop: '0.75rem' }}>
              No batch breakdown in this view yet.
            </p>
          ) : (
          <table className="data-table" style={{ marginTop: '0.75rem' }}>
            <thead>
              <tr>
                <th>Batch</th>
                <th>Attendance</th>
                <th>Pending fees</th>
              </tr>
            </thead>
            <tbody>
              {batchRows.map((b) => (
                <tr key={b.code}>
                  <td>
                    <div className="cell-title">{b.name}</div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>{b.code}</div>
                  </td>
                  <td>
                    <div className="pipeline-track" style={{ width: 120, display: 'inline-block', verticalAlign: 'middle' }}>
                      <div className="pipeline-fill" style={{ width: `${b.attendance}%` }} />
                    </div>
                    <span style={{ marginLeft: 8 }}>{b.attendance}%</span>
                  </td>
                  <td>₹{b.pendingFees.toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
        </section>

        <section className="panel">
          <h2>Needs attention</h2>
          <p className="muted">Attendance below 75%.</p>
          <ul className="activity-list">
            {view.lowAttendanceStudents.length === 0 ? (
              <li className="muted">No low-attendance alerts.</li>
            ) : (
            view.lowAttendanceStudents.map((s) => (
              <li key={s.studentProfileId} className="activity-item">
                <span className="tone-dot tone-warn" />
                <div>
                  <strong>{s.user?.displayName || s.user?.email || s.studentProfileId}</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {s.percentage}% across {s.totalSessions} sessions
                  </div>
                </div>
              </li>
            ))
            )}
          </ul>
        </section>
      </div>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>Exam analytics</h2>
        <p className="muted">Recent classroom assessments and attempt quality.</p>
        {examRows.length === 0 ? (
          <p className="muted" style={{ marginTop: '0.75rem' }}>No exam analytics yet.</p>
        ) : (
        <table className="data-table" style={{ marginTop: '0.75rem' }}>
          <thead>
            <tr>
              <th>Exam</th>
              <th>Batch</th>
              <th>Attempts</th>
              <th>Avg score</th>
            </tr>
          </thead>
          <tbody>
            {examRows.map((e) => (
              <tr key={e.id}>
                <td>
                  <div className="cell-title">{e.title}</div>
                  <div className="muted" style={{ fontSize: '0.8rem' }}>{e.status}</div>
                </td>
                <td>{e.batch?.code ?? '—'}</td>
                <td>{e.attemptCount}</td>
                <td>
                  {e.averageScore != null
                    ? `${e.averageScore} / ${e.totalMarks}`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </section>
        </>
      )}
    </>
  );
}
