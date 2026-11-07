import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import {
  MOCK_ACTIVITY,
  MOCK_DASHBOARD,
  MOCK_PIPELINE,
} from '../lib/mockData';
import { isPresentationMode } from '../lib/presentationMode';

type Dashboard = {
  totalUsers: number;
  premiumUsers: number;
  quizAttempts: number;
  revenueInPaise: number;
  questionPipeline?: Array<{ status: string; count: number }>;
};

const PIPELINE_ORDER: Array<[string, string]> = [
  ['DRAFT', 'Draft'],
  ['REVIEW', 'In review'],
  ['APPROVED', 'Approved'],
  ['PUBLISHED', 'Published'],
];

const modules = [
  { to: '/leads', title: 'Enquiries', blurb: 'From first contact to admission' },
  { to: '/content/classes', title: 'Classes & exams', blurb: 'Levels, subjects, chapters' },
  { to: '/content/feed', title: 'News & GK', blurb: 'News, current affairs, facts' },
  { to: '/content/questions', title: 'Question Bank', blurb: 'Author, review, publish' },
  { to: '/institute-dashboard', title: 'Institute Ops', blurb: 'Attendance, fees, exams' },
  { to: '/analytics', title: 'Analytics', blurb: 'Attempts & quality signals' },
  { to: '/timetable', title: 'Timetable', blurb: 'Weekly batch schedules' },
  { to: '/leaderboard', title: 'Leaderboard', blurb: 'Streaks and ranks' },
  { to: '/fees', title: 'Fee Desk', blurb: 'Plans, receipts, reminders' },
  { to: '/content/materials', title: 'Materials', blurb: 'Notes & premium PDFs' },
  { to: '/monetization', title: 'Monetization', blurb: 'Plans & coupons' },
  { to: '/parents', title: 'Parent portal', blurb: 'Guardian visibility' },
  { to: '/marketing', title: 'Campaigns', blurb: 'Push, SMS, in-app' },
  { to: '/users', title: 'Users', blurb: 'Accounts & suspensions' },
  { to: '/roles', title: 'Roles', blurb: 'RBAC permission catalog' },
  { to: '/system', title: 'System', blurb: 'Flags & support' },
];

export function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [usingMock, setUsingMock] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isPresentationMode()) {
      setData(MOCK_DASHBOARD);
      setUsingMock(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    api<Dashboard>('/admin/dashboard')
      .then((live) => {
        setData(live);
        setUsingMock(false);
        setError('');
      })
      .catch((err: Error) => {
        setData(null);
        setUsingMock(false);
        setError(err.message || 'Failed to load dashboard');
      })
      .finally(() => setLoading(false));
  }, []);

  const view = data ?? (usingMock ? MOCK_DASHBOARD : null);
  const activity = usingMock ? MOCK_ACTIVITY : [];
  const pipeline = usingMock
    ? MOCK_PIPELINE
    : PIPELINE_ORDER.map(([status, label]) => ({
        label,
        value:
          data?.questionPipeline?.find((row) => row.status === status)?.count ?? 0,
      }));
  const maxPipeline = pipeline.length
    ? Math.max(...pipeline.map((p) => p.value))
    : 1;

  if (loading) {
    return <p className="muted">Loading dashboard…</p>;
  }

  if (!view) {
    return (
      <section className="panel">
        <h2>Dashboard unavailable</h2>
        <p className="muted">{error || 'API request failed.'}</p>
        <p className="muted">
          Enable <strong>Presentation ON</strong> in the top bar for explicit demo
          metrics, or retry after the API is up.
        </p>
        <button className="btn btn-inline" type="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </section>
    );
  }

  return (
    <>
      <div className="page-hero">
        <div>
          <div className="chip" style={{ marginBottom: '0.65rem' }}>
            {usingMock ? 'Presentation mode · mock metrics' : 'Live workspace'}
          </div>
          <h1>Operations overview</h1>
          <p>Learners, content and revenue at a glance.</p>
        </div>
        <Link className="btn btn-inline" to="/institute-dashboard">
          Open institute ops
        </Link>
      </div>

      <div className="card-grid">
        <div className="stat-card">
          <h3>Learners</h3>
          <p>{view.totalUsers.toLocaleString('en-IN')}</p>
          {usingMock ? (
            <div className="delta">
              +{MOCK_DASHBOARD.weeklyActive.toLocaleString('en-IN')} weekly active
            </div>
          ) : null}
        </div>
        <div className="stat-card">
          <h3>Premium</h3>
          <p>{view.premiumUsers.toLocaleString('en-IN')}</p>
          <div className="delta">
            {Math.round((view.premiumUsers / Math.max(view.totalUsers, 1)) * 100)}% conversion
          </div>
        </div>
        <div className="stat-card">
          <h3>Quiz attempts</h3>
          <p>{view.quizAttempts.toLocaleString('en-IN')}</p>
          {usingMock ? (
            <div className="delta">Avg score {MOCK_DASHBOARD.avgScore}%</div>
          ) : null}
        </div>
        <div className="stat-card">
          <h3>Revenue</h3>
          <p>₹{(view.revenueInPaise / 100).toLocaleString('en-IN')}</p>
          {usingMock ? (
            <div className="delta">{MOCK_DASHBOARD.institutes} institutes onboarded</div>
          ) : null}
        </div>
      </div>

      <div className="layout-2">
        <section className="panel">
          <h2>Today’s activity</h2>
          <p className="muted">Recent content and institute signals.</p>
          <ul className="activity-list">
            {activity.length === 0 ? (
              <li className="muted">No recent activity feed from the API yet.</li>
            ) : null}
            {activity.map((item) => (
              <li key={item.id} className="activity-item">
                <span className={`tone-dot tone-${item.tone}`} />
                <div>
                  <strong>{item.title}</strong>
                  <div className="muted" style={{ fontSize: '0.85rem' }}>
                    {item.meta}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <h2>Content pipeline</h2>
          <p className="muted">Question bank lifecycle at a glance.</p>
          <div className="pipeline">
            {pipeline.map((row) => (
              <div key={row.label} className="pipeline-row">
                <span>{row.label}</span>
                <div className="pipeline-track">
                  <div
                    className="pipeline-fill"
                    style={{ width: `${Math.max(8, (row.value / maxPipeline) * 100)}%` }}
                  />
                </div>
                <strong>{row.value.toLocaleString('en-IN')}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2>Jump into workspaces</h2>
        <p className="muted">Production-ready modules for institute SaaS and exam prep.</p>
        <div className="module-grid">
          {modules.map((m) => (
            <Link key={m.to} to={m.to} className="module-tile">
              <h3>{m.title}</h3>
              <p>{m.blurb}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
