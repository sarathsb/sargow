import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { Icon, type IconName } from '../components/Icon';
import { api } from '../lib/api';
import { MOCK_DASHBOARD, MOCK_PIPELINE } from '../lib/mockData';
import { isPresentationMode } from '../lib/presentationMode';
import { Donut, GrowthChart, Sparkline, type GrowthPoint } from './dashboard/charts';
import { compact } from './dashboard/format';

type Dashboard = {
  totalUsers: number;
  premiumUsers: number;
  quizAttempts: number;
  revenueInPaise: number;
  questionPipeline?: Array<{ status: string; count: number }>;
  growth?: GrowthPoint[];
  contentMix?: Array<{ kind: string; count: number }>;
};

type RecentUser = {
  id: string;
  email: string | null;
  displayName: string | null;
  isActive: boolean;
  isSuspended: boolean;
  createdAt: string;
  planName: string | null;
};

const PIPELINE_ORDER: Array<[string, string]> = [
  ['DRAFT', 'Draft'],
  ['REVIEW', 'In review'],
  ['APPROVED', 'Approved'],
  ['PUBLISHED', 'Published'],
];

const PIPELINE_COLOR: Record<string, string> = {
  Draft: '#D3DAE5',
  'In review': '#16BDE0',
  Approved: '#6A2FB3',
  Published: '#1255A5',
};

const MIX: Record<string, { label: string; color: string }> = {
  STUDY_MATERIAL: { label: 'Study materials', color: '#1255A5' },
  BLOG: { label: 'Blogs', color: '#6A2FB3' },
  QUIZ: { label: 'Quizzes', color: '#16BDE0' },
  MOCK_TEST: { label: 'Mock tests', color: '#F59E0B' },
};

const QUICK: Array<{ to: string; label: string; icon: IconName; tone: string }> = [
  { to: '/content/blogs', label: 'Add blog', icon: 'pen', tone: '' },
  { to: '/content/questions/new', label: 'Create question', icon: 'quiz', tone: 'purple' },
  { to: '/content/materials', label: 'Upload notes', icon: 'book', tone: 'cyan' },
  { to: '/live/classes', label: 'Schedule class', icon: 'video', tone: 'orange' },
  { to: '/marketing', label: 'Send campaign', icon: 'megaphone', tone: 'purple' },
  { to: '/analytics', label: 'View analytics', icon: 'chart', tone: '' },
];

function initials(name: string) {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function timeAgo(iso: string, now: number) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days} d ago` : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [usingMock, setUsingMock] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [recent, setRecent] = useState<RecentUser[] | null>(null);
  const [recentError, setRecentError] = useState('');
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (isPresentationMode()) {
      setData(MOCK_DASHBOARD);
      setUsingMock(true);
      setLoading(false);
      setRecent([]);
      return;
    }
    setLoading(true);
    api<Dashboard>('/admin/dashboard')
      .then((live) => {
        setData(live);
        setError('');
      })
      .catch((err: Error) => {
        setData(null);
        setError(err.message || 'Failed to load dashboard');
      })
      .finally(() => setLoading(false));
    api<{ items: RecentUser[] }>('/admin/users?limit=5')
      .then((res) => setRecent(res.items))
      .catch((err: Error) => setRecentError(err.message || 'Could not load learners'));
    api<{ displayName?: string | null }>('/users/me', {}, { skipOrgHeader: true })
      .then((me) => setFirstName((me.displayName ?? '').trim().split(/\s+/)[0] ?? ''))
      .catch(() => setFirstName(''));
  }, []);

  const view = data ?? (usingMock ? MOCK_DASHBOARD : null);

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading dashboard">
        <div className="skeleton" style={{ height: 34, width: 240, marginBottom: 28 }} />
        <div className="card-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton" style={{ height: 96, borderRadius: 16 }} />
          ))}
        </div>
        <div className="skeleton" style={{ height: 300, borderRadius: 16, marginTop: 16 }} />
      </div>
    );
  }

  if (!view) {
    return (
      <section className="panel">
        <div className="empty-state">
          <span className="tile-icon"><Icon name="chart" /></span>
          <strong>We couldn't load the dashboard</strong>
          <span>{error || 'The server did not answer.'} If it was idle, give it a minute and try again.</span>
          <button className="btn btn-inline" type="button" onClick={() => window.location.reload()} style={{ marginTop: '0.75rem' }}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const growth = (data?.growth ?? []) as GrowthPoint[];
  const thisMonth = growth[growth.length - 1];
  const pipeline = usingMock
    ? MOCK_PIPELINE
    : PIPELINE_ORDER.map(([status, label]) => ({
        label,
        value: data?.questionPipeline?.find((row) => row.status === status)?.count ?? 0,
      }));
  const maxPipeline = Math.max(1, ...pipeline.map((p) => p.value));
  const inReview = pipeline.find((p) => p.label === 'In review')?.value ?? 0;
  const approved = pipeline.find((p) => p.label === 'Approved')?.value ?? 0;
  const mix = (data?.contentMix ?? []).map((m) => ({
    label: MIX[m.kind]?.label ?? m.kind,
    color: MIX[m.kind]?.color ?? '#8C96A8',
    value: m.count,
  }));
  const mixTotal = mix.reduce((s, m) => s + m.value, 0);
  const conversion = Math.round((view.premiumUsers / Math.max(view.totalUsers, 1)) * 100);
  const hasGrowth = growth.some((g) => g.totalUsers > 0);

  return (
    <>
      <div className="page-hero">
        <div>
          {usingMock ? <div className="chip chip-accent">Demo data</div> : null}
          <h1>Dashboard</h1>
          <p>
            Welcome back{firstName ? `, ${firstName}` : ''}! Here's what's happening with Sargow.
          </p>
        </div>
        <div className="page-actions">
          <Link className="btn btn-ghost" to="/live/classes">
            <Icon name="video" />
            Schedule a class
          </Link>
          <Link className="btn btn-inline" to="/content/questions/new">
            <Icon name="plus" />
            New question
          </Link>
        </div>
      </div>

      <div className="card-grid">
        <div className="stat-card rich">
          <span className="stat-icon"><Icon name="users" size={24} /></span>
          <div className="stat-body">
            <h3>Total learners</h3>
            <p>{view.totalUsers.toLocaleString('en-IN')}</p>
            <div className={`delta${thisMonth?.newUsers ? ' up' : ' flat'}`}>
              {thisMonth ? `${thisMonth.newUsers.toLocaleString('en-IN')} joined this month` : 'All accounts'}
            </div>
          </div>
          <Sparkline values={growth.map((g) => g.totalUsers)} color="#1255A5" />
        </div>
        <div className="stat-card rich">
          <span className="stat-icon cyan"><Icon name="spark" size={24} /></span>
          <div className="stat-body">
            <h3>Premium learners</h3>
            <p>{view.premiumUsers.toLocaleString('en-IN')}</p>
            <div className={`delta${thisMonth?.newPremium ? ' up' : ' flat'}`}>
              {thisMonth?.newPremium ? `${thisMonth.newPremium} new this month` : `${conversion}% of learners`}
            </div>
          </div>
          <Sparkline values={growth.map((g) => g.totalPremium)} color="#16BDE0" />
        </div>
        <div className="stat-card rich">
          <span className="stat-icon purple"><Icon name="rupee" size={24} /></span>
          <div className="stat-body">
            <h3>Total revenue</h3>
            <p>₹{(view.revenueInPaise / 100).toLocaleString('en-IN')}</p>
            <div className="delta flat">Plans, classes and institutes</div>
          </div>
        </div>
        <div className="stat-card rich">
          <span className="stat-icon orange"><Icon name="quiz" size={24} /></span>
          <div className="stat-body">
            <h3>Quiz attempts</h3>
            <p>{view.quizAttempts.toLocaleString('en-IN')}</p>
            <div className="delta flat">Submitted, all time</div>
          </div>
        </div>
      </div>

      <div className="dash-grid dash-row-2">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><Icon name="chart" /> Learner growth</h2>
            <div className="legend">
              <span><i style={{ background: '#1255A5' }} />Total learners</span>
              <span><i style={{ background: '#6A2FB3' }} />Premium subscriptions</span>
            </div>
          </div>
          {hasGrowth ? (
            <GrowthChart points={growth} />
          ) : (
            <div className="chart-empty">Growth over the last 6 months shows here once learners sign up.</div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><Icon name="quiz" /> Question pipeline</h2>
            <Link className="link" to="/content/questions" style={{ fontSize: '0.8rem' }}>View all →</Link>
          </div>
          <div className="pipeline">
            {pipeline.map((row) => (
              <div key={row.label} className="pipeline-row">
                <span>{row.label}</span>
                <div className="pipeline-track" role="presentation">
                  <div
                    className="pipeline-fill"
                    style={{
                      width: `${row.value ? Math.max(4, (row.value / maxPipeline) * 100) : 0}%`,
                      background: PIPELINE_COLOR[row.label] ?? '#1255A5',
                    }}
                  />
                </div>
                <strong>{row.value.toLocaleString('en-IN')}</strong>
              </div>
            ))}
          </div>
          <div className="attention" style={{ marginTop: '1.1rem' }}>
            <Link to="/content/questions" className={inReview ? 'warn' : 'ok'}>
              <strong>{inReview} in review</strong>
              <span>Waiting for a reviewer</span>
              <Icon name="arrow" size={16} />
            </Link>
            <Link to="/content/questions" className={approved ? 'info' : 'ok'}>
              <strong>{approved} approved</strong>
              <span>Ready to publish</span>
              <Icon name="arrow" size={16} />
            </Link>
          </div>
        </section>
      </div>

      <div className="dash-grid dash-row-3">
        <section className="panel">
          <h2 className="panel-title"><Icon name="layers" /> Published content</h2>
          {mix.length ? (
            <div className="donut-wrap">
              <Donut slices={mix} center={compact(mixTotal)} sub="published" />
              <ul className="donut-legend">
                {mix.map((m) => (
                  <li key={m.label}>
                    <i style={{ background: m.color }} />
                    {m.label}
                    <b>{mixTotal ? Math.round((m.value / mixTotal) * 100) : 0}%</b>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="chart-empty">Shows once content is published.</div>
          )}
        </section>

        <section className="panel">
          <div className="panel-head" style={{ marginBottom: 0 }}>
            <h2 className="panel-title"><Icon name="users" /> New sign-ups</h2>
            <Link className="link" to="/users" style={{ fontSize: '0.8rem' }}>View all →</Link>
          </div>
          {recentError ? (
            <p className="muted" style={{ marginTop: '0.9rem' }}>{recentError}</p>
          ) : recent === null ? (
            <div className="skeleton" style={{ height: 160, marginTop: 14 }} />
          ) : recent.length === 0 ? (
            <p className="muted" style={{ marginTop: '0.9rem' }}>No sign-ups yet.</p>
          ) : (
            <ul className="people">
              {recent.slice(0, 4).map((u, i) => {
                const name = u.displayName || u.email || 'Learner';
                return (
                  <li key={u.id}>
                    <span className={`mini-avatar v${i % 4}`}>{initials(name)}</span>
                    <span className="who">
                      <strong>{name}</strong>
                      <span>{u.planName ? `${u.planName} plan` : 'Free'}</span>
                    </span>
                    <time dateTime={u.createdAt}>{timeAgo(u.createdAt, now)}</time>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title"><Icon name="spark" /> Quick actions</h2>
          <div className="quick-grid">
            {QUICK.map((q) => (
              <Link key={q.label} to={q.to} className="quick-action">
                <span className={`qa-icon ${q.tone}`}><Icon name={q.icon} size={20} /></span>
                {q.label}
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="dash-grid dash-row-2">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title"><Icon name="users" /> Recent users</h2>
            <Link className="link" to="/users" style={{ fontSize: '0.8rem' }}>View all →</Link>
          </div>
          {recent && recent.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Joined</th>
                    <th>Plan</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((u, i) => {
                    const name = u.displayName || 'Learner';
                    const active = u.isActive && !u.isSuspended;
                    return (
                      <tr key={u.id}>
                        <td>
                          <span className="row" style={{ gap: '0.6rem', flexWrap: 'nowrap' }}>
                            <span className={`mini-avatar v${i % 4}`}>{initials(name)}</span>
                            <strong>{name}</strong>
                          </span>
                        </td>
                        <td className="muted">{u.email ?? '—'}</td>
                        <td>{new Date(u.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                        <td>
                          <span className={`badge ${u.planName ? 'badge-premium' : 'badge-free'}`}>
                            {u.planName ?? 'Free'}
                          </span>
                        </td>
                        <td>
                          <span className={`status-dot ${active ? 'ok' : 'off'}`}>
                            {u.isSuspended ? 'Suspended' : u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">{recentError || 'New accounts show here.'}</p>
          )}
        </section>

        <section className="brand-banner">
          <div>
            <h2>SARGOW</h2>
            <p className="tag">Learn today. Lead tomorrow.</p>
            <p>Help every learner from KG to career with quality classes, notes and practice.</p>
          </div>
          <Link className="btn" to="/analytics">
            View reports
            <Icon name="arrow" size={16} />
          </Link>
          <span className="mark"><BrandMark size={150} onDark /></span>
        </section>
      </div>
    </>
  );
}
