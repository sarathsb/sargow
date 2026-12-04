import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BuildingIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  GlobeIcon,
  LogOutIcon,
  MoonIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SunIcon,
  UserCogIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '@/components/BrandMark';
import { ErrorBoundary } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/menus';
import { Kbd } from '@/components/ui/misc';
import { Tooltip, TooltipProvider } from '@/components/ui/overlays';
import { listMyOrganizations } from '@/features/organizations/api';
import {
  clearTokens,
  getActiveOrganizationId,
  ORG_CHANGED_EVENT,
  setActiveOrganizationId,
} from '@/lib/api';
import {
  isPresentationMode,
  isPresentationModeAllowed,
  togglePresentationMode,
} from '@/lib/presentationMode';
import { initials, isPlatformAdmin, useMe } from '@/lib/session';
import { toggleTheme, useTheme } from '@/lib/theme';
import { cn, readStorage, writeStorage } from '@/lib/utils';
import { CommandPalette } from './CommandPalette';
import { breadcrumbsFor } from './nav';
import { NotificationsBell } from './NotificationsBell';
import { visibleGroups } from './visibleNav';

const COLLAPSED_KEY = 'sargow_nav_collapsed';
const FOLDED_KEY = 'sargow_nav_folded';
const INSTITUTE_CHOSEN_KEY = 'vm_institute_chosen';

function readFolded(): Record<string, boolean> {
  try {
    return JSON.parse(readStorage(FOLDED_KEY) ?? '') as Record<string, boolean>;
  } catch {
    return { crm: true };
  }
}

export function AppShell() {
  const token = readStorage('vm_access_token');
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const theme = useTheme();
  const me = useMe();
  const [collapsed, setCollapsed] = useState(readStorage(COLLAPSED_KEY) === '1');
  const [folded, setFolded] = useState(readFolded);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [orgId, setOrgId] = useState(getActiveOrganizationId());
  const platform = isPlatformAdmin(me.data);

  const orgs = useQuery({ queryKey: ['organizations', 'mine'], queryFn: listMyOrganizations, enabled: Boolean(token) });

  // Pick an institute: platform admins work across all until they choose one.
  useEffect(() => {
    if (!me.data || !orgs.data) return;
    if (platform) {
      if (!readStorage(INSTITUTE_CHOSEN_KEY)) setActiveOrganizationId(null);
    } else if (!getActiveOrganizationId() && orgs.data[0]) {
      setActiveOrganizationId(orgs.data[0].id);
    }
  }, [me.data, orgs.data, platform]);

  useEffect(() => {
    const onOrg = (e: Event) => {
      const next = (e as CustomEvent<string | null>).detail ?? null;
      writeStorage(INSTITUTE_CHOSEN_KEY, next ? '1' : null);
      setOrgId(next);
      // Tenant data changes with the institute; drop cached org-scoped queries.
      qc.invalidateQueries();
    };
    window.addEventListener(ORG_CHANGED_EVENT, onOrg);
    return () => window.removeEventListener(ORG_CHANGED_EVENT, onOrg);
  }, [qc]);

  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const signOut = () => {
    clearTokens();
    qc.clear();
    navigate('/login');
  };
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      writeStorage(COLLAPSED_KEY, c ? '0' : '1');
      return !c;
    });
  };
  const toggleGroup = (id: string) => {
    setFolded((f) => {
      const next = { ...f, [id]: !f[id] };
      writeStorage(FOLDED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const groups = visibleGroups(me.data);
  const crumbs = breadcrumbsFor(location.pathname);
  const name = me.data?.displayName || me.data?.email || 'Admin';
  const roleLabel = me.data?.roles?.[0]?.role?.name ?? (platform ? 'Platform admin' : 'Team member');
  const orgList = orgs.data ?? [];

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen overflow-hidden">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </a>

        {/* ── Sidebar ─────────────────────────────────────────────── */}
        <aside
          aria-label="Sidebar"
          className={cn(
            'app-sidebar flex shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-150',
            collapsed ? 'w-16' : 'w-60',
          )}
        >
          <div className={cn('flex h-14 items-center gap-2 border-b px-3', collapsed && 'justify-center px-0')}>
            <Link to="/" className="flex items-center gap-2" aria-label="Sargow admin home">
              <BrandMark size={30} onDark />
              {collapsed ? null : (
                <span className="leading-tight">
                  <span className="block text-sm font-extrabold tracking-wide text-foreground">SARGOW</span>
                  <span className="block text-[11px] text-muted-foreground">Admin console</span>
                </span>
              )}
            </Link>
          </div>

          <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2 py-3">
            {me.isPending ? (
              <div className="space-y-2 px-1">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="h-7 animate-pulse rounded-md bg-muted" />
                ))}
              </div>
            ) : (
              groups.map((group) => {
                const active = group.items.some((i) =>
                  i.to === '/' ? location.pathname === '/' : [i.to, ...(i.also ?? [])].some((to) => location.pathname.startsWith(to)),
                );
                const isFolded = Boolean(folded[group.id]) && !active && !collapsed;
                return (
                  <div key={group.id} className="mb-3">
                    {collapsed ? (
                      <div className="mx-auto mb-1 h-px w-6 bg-border" aria-hidden />
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={!isFolded}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[11px] font-bold tracking-wider text-muted-foreground uppercase hover:text-foreground"
                      >
                        <span className="flex items-center gap-1.5">
                          {group.label}
                          {group.addon ? (
                            <span className="rounded bg-muted px-1 py-px text-[9px] tracking-normal">ADD-ON</span>
                          ) : null}
                        </span>
                        {isFolded ? <ChevronRightIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}
                      </button>
                    )}
                    {isFolded
                      ? null
                      : group.items.map((item) => {
                          const link = (
                            <NavLink
                              key={item.to}
                              to={item.to}
                              end={item.to === '/'}
                              aria-label={collapsed ? item.label : undefined}
                              className={({ isActive }) =>
                                cn(
                                  'mt-0.5 flex h-8 items-center gap-2.5 rounded-md px-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground',
                                  collapsed && 'justify-center px-0',
                                  (isActive || item.also?.some((to) => location.pathname.startsWith(to))) && 'bg-sidebar-active font-semibold text-sidebar-active-foreground',
                                )
                              }
                            >
                              <item.icon className="size-4 shrink-0" />
                              {collapsed ? null : <span className="truncate">{item.label}</span>}
                            </NavLink>
                          );
                          return collapsed ? (
                            <Tooltip key={item.to} content={item.label} side="right">
                              {link}
                            </Tooltip>
                          ) : (
                            link
                          );
                        })}
                  </div>
                );
              })
            )}
          </nav>

          <div className={cn('border-t p-2', collapsed && 'flex justify-center')}>
            <Button
              variant="ghost"
              size={collapsed ? 'icon-sm' : 'sm'}
              className={cn(!collapsed && 'w-full justify-start text-muted-foreground')}
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
              {collapsed ? null : 'Collapse'}
            </Button>
          </div>
        </aside>

        {/* ── Main column ─────────────────────────────────────────── */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4">
            <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
              <ol className="flex items-center gap-1.5 text-sm">
                {crumbs.map((c, i) => (
                  <li key={`${c}-${i}`} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 ? <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                    <span
                      className={cn('truncate', i === crumbs.length - 1 ? 'font-semibold' : 'text-muted-foreground')}
                      aria-current={i === crumbs.length - 1 ? 'page' : undefined}
                    >
                      {c}
                    </span>
                  </li>
                ))}
              </ol>
            </nav>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-8 w-64 items-center gap-2 rounded-md border bg-background px-2.5 text-sm text-muted-foreground hover:bg-accent"
            >
              <SearchIcon className="size-4" />
              <span className="flex-1 text-left">Jump to…</span>
              <Kbd>Ctrl K</Kbd>
            </button>

            {orgList.length > 0 || platform ? (
              <label className="flex h-8 items-center gap-1.5 rounded-md border bg-background px-2 text-sm">
                {orgId ? <BuildingIcon className="size-4 text-muted-foreground" /> : <GlobeIcon className="size-4 text-muted-foreground" />}
                <span className="sr-only">Active institute</span>
                <select
                  className="max-w-40 bg-transparent font-medium outline-none"
                  value={orgId ?? ''}
                  onChange={(e) => {
                    const next = e.target.value || null;
                    setActiveOrganizationId(next);
                    if (!next) navigate('/institutes');
                  }}
                >
                  {platform ? <option value="">All institutes</option> : null}
                  {orgList.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <Tooltip content={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
              <Button variant="ghost" size="icon-sm" onClick={toggleTheme} aria-label="Toggle dark mode">
                {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
              </Button>
            </Tooltip>
            <NotificationsBell />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {initials(name)}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-foreground">
                  <span className="block truncate text-sm">{name}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">{roleLabel}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/settings/profile')}>
                  <UserCogIcon /> My profile
                </DropdownMenuItem>
                {isPresentationModeAllowed() ? (
                  <DropdownMenuItem
                    onSelect={() => {
                      togglePresentationMode();
                      window.location.reload();
                    }}
                  >
                    <GlobeIcon /> {isPresentationMode() ? 'Turn off demo data' : 'Turn on demo data'}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={signOut} destructive>
                  <LogOutIcon /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          {isPresentationMode() ? (
            <div className="border-b bg-warning-soft px-4 py-1.5 text-xs font-semibold text-warning">
              Demo data is on. Numbers on some pages are samples, not live data.
            </div>
          ) : null}

          <main id="main" className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1400px] px-6 py-6">
              <ErrorBoundary key={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </main>
        </div>
      </div>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} onSignOut={signOut} />
    </TooltipProvider>
  );
}
