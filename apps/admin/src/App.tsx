import { MaterialsPage } from './features/content/pages/MaterialsPage';
import { useEffect, useMemo, useState } from 'react';
import {
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { BrandMark } from './components/BrandMark';
import { Icon, type IconName } from './components/Icon';
import {
  api,
  clearTokens,
  getActiveOrganizationId,
  ORG_CHANGED_EVENT,
  setActiveOrganizationId,
} from './lib/api';
import { MOCK_NOTIFICATIONS_BELL, MOCK_ORGS } from './lib/mockData';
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
  MonetizationPage,
  ParentPortalPage,
  RolesPage,
  SystemPage,
  TimetablePage,
  UsersPage,
} from './pages/FeaturePages';
import { QuestionFormPage } from './features/questions/pages/QuestionFormPage';
import { QuestionImportPage } from './features/questions/pages/QuestionImportPage';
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

type NavItem = { to: string; label: string; icon: IconName };
type NavGroup = { label: string; items: NavItem[]; addon?: boolean };

// Learners come first: the institute CRM is one collapsible add-on group near the end.
const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: 'home' },
      { to: '/analytics', label: 'Learner analytics', icon: 'chart' },
      { to: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
    ],
  },
  {
    label: 'Learning content',
    items: [
      { to: '/content/classes', label: 'Classes & exams', icon: 'layers' },
      { to: '/content/materials', label: 'Notes & materials', icon: 'book' },
      { to: '/content/questions', label: 'Question bank', icon: 'quiz' },
      { to: '/content/feed', label: 'News, CA & GK', icon: 'news' },
      { to: '/content/blogs', label: 'Blogs', icon: 'pen' },
      { to: '/content/comments', label: 'Comments', icon: 'message' },
    ],
  },
  {
    label: 'Online classes',
    items: [
      { to: '/live/classes', label: 'Classes & bookings', icon: 'video' },
      { to: '/live/teachers', label: 'Teachers', icon: 'teacher' },
    ],
  },
  {
    label: 'Learners & growth',
    items: [
      { to: '/users', label: 'Learners & users', icon: 'users' },
      { to: '/monetization', label: 'Plans & coupons', icon: 'tag' },
      { to: '/marketing', label: 'Campaigns', icon: 'megaphone' },
    ],
  },
  {
    label: 'Institute CRM',
    addon: true,
    items: [
      { to: '/institute-dashboard', label: 'Institute ops', icon: 'building' },
      { to: '/leads', label: 'Enquiries', icon: 'inbox' },
      { to: '/institute', label: 'Organization', icon: 'building' },
      { to: '/people', label: 'People & batches', icon: 'users' },
      { to: '/lms', label: 'Institute learning', icon: 'book' },
      { to: '/exams-attendance', label: 'Exams & attendance', icon: 'clipboard' },
      { to: '/timetable', label: 'Timetable', icon: 'calendar' },
      { to: '/fees', label: 'Fees', icon: 'wallet' },
      { to: '/notifications', label: 'Announcements', icon: 'bell' },
      { to: '/parents', label: 'Parent portal', icon: 'heart' },
    ],
  },
  {
    label: 'Settings',
    items: [
      { to: '/roles', label: 'Roles', icon: 'shield' },
      { to: '/system', label: 'System', icon: 'sliders' },
    ],
  },
];

const ALL_INSTITUTES: NavItem = { to: '/institutes', label: 'All institutes', icon: 'globe' };
const INSTITUTE_CHOSEN_KEY = 'vm_institute_chosen';
const CRM_OPEN_KEY = 'vm_crm_nav_open';

type Me = {
  displayName?: string | null;
  email?: string | null;
  roles?: Array<{ role?: { code?: string; name?: string } }>;
};

function hasPlatformRole(me: Me) {
  return (me.roles ?? []).some((r) =>
    ['SUPER_ADMIN', 'ADMIN'].includes(r.role?.code ?? ''),
  );
}

function initials(name: string) {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? 'A') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function readFlag(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem('vm_access_token');
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [orgId, setOrgId] = useState(getActiveOrganizationId());
  const [navOpen, setNavOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [presentation, setPresentation] = useState(isPresentationMode());
  const [platformAdmin, setPlatformAdmin] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [crmOpen, setCrmOpen] = useState(readFlag(CRM_OPEN_KEY) === '1');

  const groups = useMemo(
    () =>
      navGroups.map((g) =>
        g.addon && platformAdmin ? { ...g, items: [ALL_INSTITUTES, ...g.items] } : g,
      ),
    [platformAdmin],
  );

  const crmActive = groups
    .find((g) => g.addon)
    ?.items.some((i) => location.pathname.startsWith(i.to));

  const commands = useMemo(() => {
    const all = groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
  }, [groups, query]);

  useEffect(() => {
    setNavOpen(false);
    setBellOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isPresentationMode()) {
      setOrgs(MOCK_ORGS as Organization[]);
      if (!orgId) {
        setActiveOrganizationId(MOCK_ORGS[0].id);
        setOrgId(MOCK_ORGS[0].id);
      }
    } else {
      Promise.all([
        listMyOrganizations(),
        api<Me>('/users/me', {}, { skipOrgHeader: true }),
      ])
        .then(([items, profile]) => {
          setOrgs(items);
          setMe(profile);
          if (hasPlatformRole(profile)) {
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
    }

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
        setNavOpen(false);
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

  const name = me?.displayName || me?.email || (presentation ? 'Demo admin' : 'Admin');
  const roleLabel = me?.roles?.[0]?.role?.name ?? (platformAdmin ? 'Platform admin' : 'Team member');

  function toggleCrm() {
    const next = !crmOpen;
    setCrmOpen(next);
    try {
      localStorage.setItem(CRM_OPEN_KEY, next ? '1' : '0');
    } catch {
      /* storage blocked: keep in memory */
    }
  }

  function runCommand(to: string) {
    navigate(to);
    setCmdOpen(false);
    setQuery('');
  }

  return (
    <div className={`app-shell${navOpen ? ' nav-open' : ''}`}>
      <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <span className="brand-logo">
            <BrandMark size={42} onDark />
          </span>
          <span>
            <div className="brand-mark">SARGOW</div>
            <div className="brand-sub">Learn today. Lead tomorrow.</div>
          </span>
        </div>

        <nav className="sidebar-scroll">
          {groups.map((group) => {
            const open = !group.addon || crmOpen || crmActive;
            return (
              <div key={group.label} className="nav-section">
                {group.addon ? (
                  <button
                    type="button"
                    className="nav-group"
                    aria-expanded={Boolean(open)}
                    onClick={toggleCrm}
                  >
                    <span>
                      {group.label}
                      <span className="addon-tag">ADD-ON</span>
                    </span>
                    <Icon name="chevron" size={14} className="chev" />
                  </button>
                ) : (
                  <div className="nav-group">{group.label}</div>
                )}
                {open
                  ? group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                      >
                        <Icon name={item.icon} />
                        {item.label}
                      </NavLink>
                    ))
                  : null}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <span className="avatar-chip" aria-hidden="true">
            {initials(name)}
          </span>
          <span className="who">
            <strong title={name}>{name}</strong>
            <span>{roleLabel}</span>
          </span>
          <button
            type="button"
            className="sidebar-icon-btn"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => {
              clearTokens();
              navigate('/login');
            }}
          >
            <Icon name="logout" />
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
            <Icon name="menu" />
          </button>

          {orgs.length > 0 || platformAdmin ? (
            <label className="workspace-switch" title="Active institute">
              <Icon name={orgId ? 'building' : 'globe'} />
              <select
                aria-label="Active institute"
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
          ) : null}

          <button
            type="button"
            className="search-trigger"
            aria-label="Search pages"
            onClick={() => setCmdOpen(true)}
          >
            <Icon name="search" />
            <span>Search pages…</span>
            <kbd>Ctrl K</kbd>
          </button>

          <div className="topbar-actions">
            {isPresentationModeAllowed() ? (
              <button
                type="button"
                className={`mode-chip${presentation ? ' demo' : ''}`}
                onClick={() => {
                  const next = togglePresentationMode();
                  setPresentation(next);
                  window.location.reload();
                }}
                title="Demo data only when you switch it on; never used when the API fails"
              >
                {presentation ? 'Demo data' : 'Live data'}
              </button>
            ) : (
              <span className="mode-chip">Live data</span>
            )}
            <div className="bell-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label="Notifications"
                aria-expanded={bellOpen}
                onClick={() => setBellOpen((v) => !v)}
              >
                <Icon name="bell" />
                {presentation ? (
                  <span className="badge-count">{MOCK_NOTIFICATIONS_BELL.length}</span>
                ) : null}
              </button>
              {bellOpen ? (
                <div className="popover" role="dialog" aria-label="Notifications">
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
                        <div>You're all caught up</div>
                        <small>New alerts will show here.</small>
                      </li>
                    )}
                  </ul>
                </div>
              ) : null}
            </div>
            <div className="user-chip">
              <span className="avatar-chip" aria-hidden="true">
                {initials(name)}
              </span>
              <span className="who">
                <strong>{name}</strong>
                <span className="role">{roleLabel}</span>
              </span>
            </div>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>

      {cmdOpen ? (
        <div className="cmd-overlay" onClick={() => setCmdOpen(false)}>
          <div
            className="cmd-modal"
            role="dialog"
            aria-label="Search pages"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cmd-search">
              <Icon name="search" />
              <input
                autoFocus
                placeholder="Go to a page…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && commands[0]) runCommand(commands[0].to);
                }}
              />
              <kbd>Esc</kbd>
            </div>
            <ul>
              {commands.length === 0 ? <li className="cmd-empty">No page matches “{query}”.</li> : null}
              {commands.map((c) => (
                <li key={c.to}>
                  <button type="button" onClick={() => runCommand(c.to)}>
                    <span className="row" style={{ gap: '0.6rem' }}>
                      <Icon name={c.icon} />
                      {c.label}
                    </span>
                    <span className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {c.group}
                    </span>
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
        <Route path="content/questions/import" element={<QuestionImportPage />} />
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
