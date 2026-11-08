import { useEffect, useMemo, useState } from 'react';
import {
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import {
  api,
  clearTokens,
  getActiveOrganizationId,
  ORG_CHANGED_EVENT,
  setActiveOrganizationId,
} from './lib/api';
import {
  MOCK_COMMANDS,
  MOCK_NOTIFICATIONS_BELL,
  MOCK_ORGS,
} from './lib/mockData';
import {
  isPresentationMode,
  isPresentationModeAllowed,
  togglePresentationMode,
} from './lib/presentationMode';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import {
  AnalyticsPage,
  BlogsPage,
  LeaderboardPage,
  MarketingPage,
  MaterialsPage,
  MonetizationPage,
  ParentPortalPage,
  RolesPage,
  SystemPage,
  TimetablePage,
  UsersPage,
} from './pages/FeaturePages';
import { QuestionFormPage } from './features/questions/pages/QuestionFormPage';
import { QuestionListPage } from './features/questions/pages/QuestionListPage';
import { QuestionPreviewPage } from './features/questions/pages/QuestionPreviewPage';
import { QuestionReviewPage } from './features/questions/pages/QuestionReviewPage';
import { ClassesExamsPage } from './features/content/pages/ClassesExamsPage';
import { CommentsPage } from './features/content/pages/CommentsPage';
import { FeedDeskPage } from './features/content/pages/FeedDeskPage';
import { LeadsPage } from './features/leads/pages/LeadsPage';
import { LiveClassesPage } from './features/live/pages/LiveClassesPage';
import { TeachersPage } from './features/live/pages/TeachersPage';
import { InstituteRoute } from './features/platform/InstituteRoute';
import { AllInstitutesPage } from './features/platform/pages/AllInstitutesPage';
import { InstitutePage } from './features/organizations/pages/InstitutePage';
import { PeopleAcademicPage } from './features/organizations/pages/PeopleAcademicPage';
import { LmsPage } from './features/lms/pages/LmsPage';
import { ExamsAttendancePage } from './features/exams-attendance/pages/ExamsAttendancePage';
import { FeesPage } from './features/fees/pages/FeesPage';
import { NotificationsPage } from './features/notifications/pages/NotificationsPage';
import { InstituteDashboardPage } from './features/reports/pages/InstituteDashboardPage';
import {
  listMyOrganizations,
  type Organization,
} from './features/organizations/api';

// Learners come first: the institute CRM is one add-on group at the end.
const CRM_GROUP = 'Institute CRM (add-on)';

const navGroups: Array<{ label: string; items: Array<[string, string]> }> = [
  {
    label: 'Overview',
    items: [
      ['/', 'Dashboard'],
      ['/analytics', 'Learner analytics'],
      ['/leaderboard', 'Leaderboard'],
    ],
  },
  {
    label: 'Learning content',
    items: [
      ['/content/classes', 'Classes & exams'],
      ['/content/materials', 'Notes & materials'],
      ['/content/questions', 'Question bank'],
      ['/content/feed', 'News, CA & GK'],
      ['/content/blogs', 'Blogs'],
      ['/content/comments', 'Comments'],
    ],
  },
  {
    label: 'Online classes',
    items: [
      ['/live/classes', 'Classes & bookings'],
      ['/live/teachers', 'Teachers'],
    ],
  },
  {
    label: 'Learners & growth',
    items: [
      ['/users', 'Learners & users'],
      ['/monetization', 'Plans & coupons'],
      ['/marketing', 'Campaigns'],
    ],
  },
  {
    label: CRM_GROUP,
    items: [
      ['/institute-dashboard', 'Institute ops'],
      ['/leads', 'Enquiries'],
      ['/institute', 'Organization'],
      ['/people', 'People & batches'],
      ['/lms', 'Institute learning'],
      ['/exams-attendance', 'Exams & attendance'],
      ['/timetable', 'Timetable'],
      ['/fees', 'Fees'],
      ['/notifications', 'Announcements'],
      ['/parents', 'Parent portal'],
    ],
  },
  {
    label: 'Settings',
    items: [
      ['/roles', 'Roles'],
      ['/system', 'System'],
    ],
  },
];

const INSTITUTE_CHOSEN_KEY = 'vm_institute_chosen';

function hasPlatformRole(me: { roles?: Array<{ role?: { code?: string } }> }) {
  return (me.roles ?? []).some((r) =>
    ['SUPER_ADMIN', 'ADMIN'].includes(r.role?.code ?? ''),
  );
}

function Shell() {
  const navigate = useNavigate();
  const token = localStorage.getItem('vm_access_token');
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [orgId, setOrgId] = useState(getActiveOrganizationId());
  const [navOpen, setNavOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [presentation, setPresentation] = useState(isPresentationMode());
  const [platformAdmin, setPlatformAdmin] = useState(false);

  const filteredCommands = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MOCK_COMMANDS;
    return MOCK_COMMANDS.filter((c) => c.label.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    if (isPresentationMode()) {
      setOrgs(MOCK_ORGS as Organization[]);
      if (!orgId) {
        setActiveOrganizationId(MOCK_ORGS[0].id);
        setOrgId(MOCK_ORGS[0].id);
      }
      return;
    }
    Promise.all([
      listMyOrganizations(),
      api<{ roles?: Array<{ role?: { code?: string } }> }>(
        '/users/me',
        {},
        { skipOrgHeader: true },
      ),
    ])
      .then(([items, me]) => {
        setOrgs(items);
        if (hasPlatformRole(me)) {
          // Super admins work across all institutes until they pick one.
          setPlatformAdmin(true);
          if (!localStorage.getItem(INSTITUTE_CHOSEN_KEY)) {
            setActiveOrganizationId(null);
          }
          return;
        }
        if (!orgId && items[0]) {
          setActiveOrganizationId(items[0].id);
          setOrgId(items[0].id);
        }
      })
      .catch(() => {
        setOrgs([]);
      });

    const onOrgChanged = (event: Event) => {
      const next = (event as CustomEvent<string | null>).detail ?? null;
      if (next) localStorage.setItem(INSTITUTE_CHOSEN_KEY, '1');
      else localStorage.removeItem(INSTITUTE_CHOSEN_KEY);
      setOrgId(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'vm_organization_id') setOrgId(event.newValue);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCmdOpen(true);
      }
      if (event.key === 'Escape') {
        setCmdOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener(ORG_CHANGED_EVENT, onOrgChanged);
    window.addEventListener('storage', onStorage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(ORG_CHANGED_EVENT, onOrgChanged);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!token) return <Navigate to="/login" replace />;

  return (
    <div className={`app-shell${navOpen ? ' nav-open' : ''}`}>
      <div
        className="nav-backdrop"
        onClick={() => setNavOpen(false)}
        aria-hidden={!navOpen}
      />
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">Vidhyamithru</div>
          <div className="brand-sub">Admin panel</div>
        </div>

        <label className="field" style={{ marginBottom: '0.35rem' }}>
          <span style={{ color: 'rgba(243,251,247,0.65)' }}>Active institute</span>
          <select
            className="sidebar-select"
            value={orgId ?? ''}
            onChange={(e) => {
              const next = e.target.value || null;
              setActiveOrganizationId(next);
              setOrgId(next);
              if (!next) navigate('/institutes');
            }}
          >
            {platformAdmin ? <option value="">All institutes</option> : null}
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </label>

        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="nav-group">{group.label}</div>
            {(group.label === CRM_GROUP && platformAdmin
              ? ([['/institutes', 'All institutes'], ...group.items] as Array<
                  [string, string]
                >)
              : group.items
            ).map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setNavOpen(false)}
                className={({ isActive }) =>
                  `nav-link${isActive ? ' active' : ''}`
                }
              >
                <span className="nav-dot" />
                {label}
              </NavLink>
            ))}
          </div>
        ))}

        <div className="sidebar-foot">
          <button
            className="btn btn-sidebar"
            onClick={() => {
              clearTokens();
              navigate('/login');
            }}
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="app-topbar">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label="Open navigation"
            onClick={() => setNavOpen(true)}
          >
            ☰
          </button>
          <button
            type="button"
            className="search-trigger"
            onClick={() => setCmdOpen(true)}
          >
            <span>Search or jump…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="topbar-actions">
            {isPresentationModeAllowed() ? (
              <button
                type="button"
                className={`chip${presentation ? ' chip-accent' : ''}`}
                style={{ border: 0, cursor: 'pointer' }}
                onClick={() => {
                  const next = togglePresentationMode();
                  setPresentation(next);
                  window.location.reload();
                }}
                title="Explicit demo data only — never auto-enabled by API errors"
              >
                {presentation ? 'Presentation ON' : 'Live API'}
              </button>
            ) : (
              <span className="chip" title="Presentation mode disabled in production builds">
                Live API
              </span>
            )}
            <div className="bell-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notifications"
                onClick={() => setBellOpen((v) => !v)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
                  <path d="M10 21h4" />
                </svg>
              </button>
              {bellOpen ? (
                <div className="popover">
                  <strong>Notifications</strong>
                  <ul>
                    {presentation ? (
                      MOCK_NOTIFICATIONS_BELL.map((n) => (
                        <li key={n.id}>
                          <div>{n.title}</div>
                          <small>{n.time}</small>
                        </li>
                      ))
                    ) : (
                      <li>
                        <div className="muted">No notifications</div>
                        <small>Live alerts will appear here</small>
                      </li>
                    )}
                  </ul>
                </div>
              ) : null}
            </div>
            <div className="avatar-chip">AD</div>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>

      {cmdOpen ? (
        <div className="cmd-overlay" onClick={() => setCmdOpen(false)}>
          <div className="cmd-modal" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              placeholder="Jump to a workspace…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <ul>
              {filteredCommands.map((c) => (
                <li key={c.to}>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(c.to);
                      setCmdOpen(false);
                      setQuery('');
                      setNavOpen(false);
                    }}
                  >
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<Shell />}>
        <Route index element={<DashboardPage />} />
        <Route path="institutes" element={<AllInstitutesPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="leaderboard" element={<LeaderboardPage />} />
        <Route element={<InstituteRoute />}>
          <Route path="institute-dashboard" element={<InstituteDashboardPage />} />
          <Route path="institute" element={<InstitutePage />} />
          <Route path="people" element={<PeopleAcademicPage />} />
          <Route path="lms" element={<LmsPage />} />
          <Route path="exams-attendance" element={<ExamsAttendancePage />} />
          <Route path="timetable" element={<TimetablePage />} />
          <Route path="fees" element={<FeesPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="parents" element={<ParentPortalPage />} />
          <Route path="leads" element={<LeadsPage />} />
        </Route>
        <Route path="marketing" element={<MarketingPage />} />
        <Route path="content/questions" element={<QuestionListPage />} />
        <Route path="content/questions/new" element={<QuestionFormPage />} />
        <Route path="content/questions/:id" element={<QuestionPreviewPage />} />
        <Route path="content/questions/:id/edit" element={<QuestionFormPage />} />
        <Route
          path="content/questions/:id/review"
          element={<QuestionReviewPage />}
        />
        <Route path="content/classes" element={<ClassesExamsPage />} />
        <Route path="content/exams" element={<Navigate to="/content/classes" replace />} />
        <Route path="content/feed" element={<FeedDeskPage />} />
        <Route path="content/comments" element={<CommentsPage />} />
        <Route path="live/classes" element={<LiveClassesPage />} />
        <Route path="live/teachers" element={<TeachersPage />} />
        <Route path="content/blogs" element={<BlogsPage />} />
        <Route path="content/materials" element={<MaterialsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="monetization" element={<MonetizationPage />} />
        <Route path="system" element={<SystemPage />} />
      </Route>
    </Routes>
  );
}
