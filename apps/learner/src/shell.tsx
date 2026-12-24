import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bell, BookOpen, Bookmark, Building2, CalendarDays, ChartNoAxesCombined, ChevronRight, CircleUserRound, Compass, Download,
  GraduationCap, House, LogIn, LogOut, Menu, Newspaper, NotebookPen, Search, Settings, Sparkles, Sprout, Trophy, UsersRound, Video, X, Zap,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useData, useProfile, useResource } from './data';
import { Brand } from './ui';
import { StudyCompanion } from './study-companion';
import { useRoles } from './family-views';
import { useInstitutes } from './institute';
import { Avatar } from './avatar';
import { useNotificationUpdates } from './notification-preferences';

const mainLinks = [
  { to: '/', title: 'Overview', icon: House, aliases: [] },
  { to: '/learn', title: 'Learn', icon: BookOpen, aliases: ['/chapter', '/materials'] },
  { to: '/practice', title: 'Practice', icon: Zap, aliases: [] },
  { to: '/classes', title: 'Classes', icon: Video, aliases: [] },
  { to: '/progress', title: 'My progress', icon: ChartNoAxesCombined, aliases: ['/certificates', '/badges'] },
];
const workspaceLinks = [
  { to: '/tools', title: 'Study tools', icon: Compass, aliases: ['/exam-prep', '/exam-notices', '/exam-dates', '/revision', '/mithru', '/dictionary', '/coach', '/mistakes', '/written', '/arcade'] },
  { to: '/downloads', title: 'Downloads', icon: Download, aliases: [] },
  { to: '/planner', title: 'Study planner', icon: CalendarDays, aliases: ['/study-plan'] },
  { to: '/bookmarks', title: 'Bookmarks', icon: Bookmark, aliases: [] },
  { to: '/leaderboard', title: 'Leaderboard', icon: Trophy, aliases: ['/league', '/battles'] },
  { to: '/feed', title: 'Study feed', icon: Newspaper, aliases: [] },
];

function within(path: string, section: string) {
  return path === section || (section !== '/' && path.startsWith(`${section}/`));
}

export function Shell({ signOut }: { signOut: () => Promise<void> }) {
  const { preview } = useData();
  const profile = useProfile();
  const roles = useRoles();
  const institutes = useInstitutes();
  const unread = useResource<{ unreadCount: number }>('/users/me/notifications/unread-count');
  useNotificationUpdates();
  const location = useLocation();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [out, setOut] = useState(false);
  const [term, setTerm] = useState('');
  const query = new URLSearchParams(location.search).get('q');

  useEffect(() => {
    dialog.current?.close();
    const content = top.current;
    const anchor = location.hash && document.getElementById(location.hash.slice(1));
    if (anchor && content?.contains(anchor)) {
      anchor.scrollIntoView();
      anchor.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      content?.focus({ preventScroll: true });
    }
    if (!content || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const transition = content.animate(
      [{ opacity: 0.75, translate: '0 6px' }, { opacity: 1, translate: '0 0' }],
      { duration: 260, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    );
    return () => transition.cancel();
  }, [location.pathname, location.hash]);

  useEffect(() => {
    setTerm(query ?? '');
  }, [query]);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      const input = searchInput.current;
      if (!input || input.getClientRects().length === 0 || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (term.trim()) navigate(`/search?q=${encodeURIComponent(term.trim())}`);
  }

  const name = profile.data?.displayName?.trim() || 'Learner';
  const initials = name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
  const additionalLinks = [
    { to: '/partner', title: 'Study partner', icon: Sprout, aliases: ['/garden', '/room'] },
    { to: '/diary', title: 'Daily diary', icon: NotebookPen, aliases: [] },
    ...((roles.data?.parentOf.length || roles.data?.pendingConfirmations.length)
      ? [{ to: '/parent', title: 'Parent overview', icon: UsersRound, aliases: [] }] : []),
    ...(institutes.data?.some((org) => org.membershipRole === 'STUDENT' || org.membershipRole === 'PARENT')
      ? [{ to: '/institute', title: 'My institutes', icon: Building2, aliases: [] }] : []),
    ...(roles.data?.teacherIn.length ? [{ to: '/teach-today', title: 'Teacher Today', icon: GraduationCap, aliases: [] }] : []),
  ];
  const section = [...mainLinks, ...workspaceLinks, ...additionalLinks].find(({ to, aliases }) => (
    within(location.pathname, to) || aliases.some((alias) => within(location.pathname, alias))
  ))?.title ?? (location.pathname === '/search' ? 'Search' : 'Study space');

  function navigation() {
    return <>
      <span className="nav-label">Learning</span>
      <nav className="nav-group" aria-label="Learning">{mainLinks.map(({ to, title, icon: Icon, aliases }) => (
        <NavLink className={({ isActive }) => `nav-link ${isActive || aliases.some((alias) => within(location.pathname, alias)) ? 'active' : ''}`}
          to={to} end={to === '/'} key={to}><Icon size={19} aria-hidden />{title}</NavLink>
      ))}</nav>
      <span className="nav-label">Workspace</span>
      <nav className="nav-group" aria-label="Workspace">{[...workspaceLinks, ...additionalLinks].map(({ to, title, icon: Icon, aliases }) => (
        <NavLink className={({ isActive }) => `nav-link ${isActive || aliases.some((alias) => within(location.pathname, alias)) ? 'active' : ''}`}
          to={to} key={to}><Icon size={19} aria-hidden />{title}</NavLink>
      ))}</nav>
      <div className="sidebar-bottom">
        {preview ? <div className="preview-card">
          <span className="preview-card-icon"><Compass size={18} aria-hidden /></span>
          <div><strong>Preview mode</strong><p>Explore with sample data.</p></div>
          <Link to="/sign-in" className="button secondary">Sign in</Link>
        </div> : <Link to="/premium" className="nav-link"><Sparkles size={19} />Premium</Link>}
        <NavLink className="nav-link" to="/settings"><Settings size={19} />Settings</NavLink>
        {roles.data?.managed ? <Link className="nav-link" to="/back-to-parent"><LogOut size={19} />Back to parent</Link>
          : !preview && <button className="nav-link" type="button" disabled={out} onClick={async () => {
          setOut(true);
          await signOut();
        }}><LogOut size={19} />{out ? 'Signing out…' : 'Sign out'}</button>}
      </div>
    </>;
  }

  return <div className="shell">
    <a className="skip-link" href="#main-content" onClick={(event) => {
      event.preventDefault();
      top.current?.focus();
    }}>Skip to content</a>
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand /></div>
      {navigation()}
    </aside>
    <dialog className="mobile-drawer" ref={dialog} onClick={(event) => {
      if (event.target === event.currentTarget) dialog.current?.close();
    }} aria-label="Navigation menu">
      <div className="drawer-inner">
        <div className="drawer-header"><Brand /><button className="icon-button" type="button" aria-label="Close menu"
          onClick={() => dialog.current?.close()}><X size={22} /></button></div>
        {navigation()}
      </div>
    </dialog>
    <div className="shell-content">
      <header className="topbar">
        <div className="top-location">
          <div className="mobile-brand"><Brand /></div>
          <span className="breadcrumb"><span>Study space</span><span aria-hidden>/</span><strong>{section}</strong></span>
        </div>
        <form className="top-search" role="search" onSubmit={search}>
          <Search size={19} aria-hidden />
          <input aria-label="Search study content" aria-keyshortcuts="Control+K Meta+K" ref={searchInput} value={term} onChange={(event) => setTerm(event.target.value)}
            placeholder="Search lessons, quizzes, and more" maxLength={100} />
          {term.trim() ? <button type="submit" className="search-submit" aria-label="Run search"><Search size={17} /></button>
            : <kbd className="search-shortcut" aria-hidden>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>}
        </form>
        <div className="top-actions">
          <Link to="/search" className="icon-button mobile-search" aria-label="Search"><Search size={20} /></Link>
          <Link to="/notifications" className="icon-button notification-button" aria-label={unread.data?.unreadCount ? `Notifications, ${unread.data.unreadCount} unread` : 'Notifications'}>
            <Bell size={22} />{Boolean(unread.data?.unreadCount) && <span aria-hidden />}
          </Link>
          <Link to="/settings" className="profile-link" aria-label="Profile and settings">
            <Avatar id={profile.data?.preference?.avatar} fallback={initials || <CircleUserRound size={20} />} />
            <span className="profile-name"><strong>{name}</strong><small>{preview ? 'Preview account' : roles.data?.managed ? 'Child profile' : 'Learner account'}</small></span>
            <ChevronRight size={15} className="profile-chevron" aria-hidden />
          </Link>
          {preview && <Link to="/sign-in" className="icon-button mobile-sign-in" aria-label="Sign in"><LogIn size={20} /></Link>}
        </div>
      </header>
      <main id="main-content" className="main-content" tabIndex={-1} ref={top}>
        <Outlet />
      </main>
    </div>
    <StudyCompanion />
    <nav className="mobile-nav" aria-label="Main navigation">
      {mainLinks.slice(0, 4).map(({ to, title, icon: Icon, aliases }) => (
        <NavLink to={to} end={to === '/'} key={to} className={({ isActive }) => isActive || aliases.some((alias) => within(location.pathname, alias)) ? 'active' : ''}>
          <Icon size={21} />{to === '/' ? 'Home' : title}
        </NavLink>
      ))}
      <button type="button" onClick={() => dialog.current?.showModal()}><Menu size={21} />More</button>
    </nav>
  </div>;
}
