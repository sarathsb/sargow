# Admin console

This document describes how the admin console is built. The phases and the scope of each one are in [admin-redesign-plan.md](admin-redesign-plan.md).

## Stack

- React 19 and Vite
- Tailwind CSS v4 with shadcn-style components built on Radix
- TanStack Query for server data, TanStack Table v8 for tables
- React Hook Form and Zod for forms
- cmdk for the command palette, sonner for toasts, lucide icons
- Playwright for end-to-end tests

## Where things live

| Path | What |
|---|---|
| `src/styles/globals.css` | Brand v2 tokens for light and dark (`:root` and `[data-theme="dark"]`), mapped into Tailwind through `@theme inline` |
| `src/styles/legacy.css` | The old stylesheet, nested under `.legacy`. P7 deletes it |
| `src/app/` | `AppShell` (sidebar, breadcrumbs, top bar), `CommandPalette`, `NotificationsBell`, `nav.ts` (navigation groups and the permission each page needs) |
| `src/components/ui/` | Basic UI components (button, input, menus, overlays, table, command) |
| `src/components/common/` | `DataTable` and `useListParams`, `FormShell` (autosaved drafts, unsaved-changes warning), `ConfirmDialog`, `PermissionGate`, page states (`PageHeader`, `EmptyState`, `ErrorState`, `ErrorBoundary`, `LegacyPage`) |
| `src/lib/session.ts` | `useMe()` and `hasPermission()`. Permissions come from `GET /users/me` → `access` |

## Rules

### Theme

- `data-theme` on `<html>` sets light or dark. A script in `index.html` sets it before the first paint.
- The choice is saved in `localStorage` under `sargow_theme`. If nothing is saved, the console follows the system setting.
- Components use only the tokens, never hex colours.

### Legacy pages

- A page that hasn't been rebuilt renders under the `LegacyLayout` route in `App.tsx`. That route wraps it in `.legacy`.
- When a page is rebuilt, move its route out of that block.
- Legacy pages keep their old light look in dark mode until they are rebuilt.

### Lists

- Every list uses `DataTable`, with `useListParams` keeping the table state in the URL.
- The API side follows this contract:
  - request: `page`, `limit`, `search`, `sort=field:dir`, plus filters as named query params
  - response: `{ items, meta: { total, page, limit, totalPages } }`
- Each API controller checks `sort` against its own whitelist using `parseSort` in `common/dto/list-query.ts`.

### Permissions

- Pages and actions are hidden when the user lacks the permission. For a page, use `PermissionGate` with `page` to show the "no access" state.
- The API guard is what actually enforces access; hiding in the UI is only a convenience.

### Errors

- A 403 from the API shows the "no access" state.
- Any other error shows `ErrorState` with a retry button and the request ID.
- Never fall back to mock data when a call fails.

## End-to-end tests

Before running, the API must be up with a seeded database. The default API address is `http://localhost:3100/api/v1`; set `E2E_API_URL` to change it.

```bash
npm run e2e -w @sargow/admin
```

To take screenshots of each phase's main pages in light and dark at 1440 px (saved to `e2e/screenshots/<phase>/`, which git ignores):

```bash
cd apps/admin && PHASE=p0 npx playwright test --project=screenshots
```

## Dashboard metrics (P1)

- Days are India days (Asia/Kolkata), so a day starts at 18:30 UTC.
- Days up to two days ago are computed once and stored in `daily_metrics` the first time someone asks for them. Yesterday and today are always computed live, so late events still count. There is no cron job; the first dashboard load fills any missing days.
- Revenue counts successful platform payments only (subscriptions and live classes). Institute fee payments are left out.
- The 9 KPIs come from `admin/metrics/kpis`. "Previous" means the period of equal length just before the chosen range.

## Users (P1)

- A user's status is one of `active`, `suspended`, `banned` or `inactive`. A ban sets `bannedAt` as well as suspending the account.
- Suspending or banning someone signs them out of every session. You can't suspend or ban yourself, and nobody can suspend or ban a `SUPER_ADMIN` here.
- Every action, note and export goes into the audit log.
- CSV export (`GET admin/users/export`) needs both `user.read` and `user.export`. It streams the file and uses the same filters as the list.
- Password reset is not built yet. It needs the email service planned for P5/P6.
