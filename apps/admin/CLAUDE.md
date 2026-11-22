# [App name] Admin Console

Internal admin console for a freemium EdTech platform (Kerala PSC, UPSC, SSC, banking, college and placement learners).
Admins manage users, content, question banks, quizzes, mock exams, subscriptions, notifications and analytics.
Backend: NestJS REST API + PostgreSQL. Mobile app: Flutter (not in this repo).

## Stack (keep to this; ask before adding libraries)
- React 18 + TypeScript (strict) + Vite
- Tailwind CSS + shadcn/ui (Radix) for all UI primitives; lucide-react icons
- TanStack Query for server state; TanStack Table for every data table
- React Hook Form + Zod for every form; Zod schemas shared with API types
- React Router; Zustand only for small global UI state
- Recharts for charts; Sonner for toasts; cmdk for the command palette
- API client generated from the NestJS Swagger/OpenAPI spec (e.g. orval) - never hand-write fetch calls
- Tests: Vitest + Testing Library (units), Playwright (end-to-end)

## Design system rules
- All colours, radii, spacing and shadows come from CSS variables / Tailwind tokens. No hard-coded hex values in components.
- Light and dark themes are both first-class.
- Typography scale: one sans family, 12/14/16/20/24/30 px; tabular numbers in tables and KPIs.
- Density: compact, information-rich layouts like Linear, Stripe Dashboard and Vercel. No oversized cards or decorative gradients.
- Every screen has loading (skeletons), empty, error and no-permission states.
- Accessibility: WCAG 2.1 AA, full keyboard navigation, visible focus rings, aria labels on icon buttons.
- Responsive down to 1024 px; usable on tablets.

## Engineering rules
- Feature folders: src/features/<module>/{api,components,hooks,pages,schemas}.
- Shared pieces live in src/components/ui (shadcn) and src/components/common (DataTable, PageHeader, StatCard, FilterBar, ConfirmDialog, etc.).
- No mock data in shipped code. If an endpoint is missing, add it to the NestJS API (controller, service, DTO with class-validator, guard, Swagger docs, migration) and list it in your summary.
- Server-side pagination, sorting and filtering for every list.
- Role-based access control: check permissions in the UI (hide/disable) AND enforce them in NestJS guards.
- Every create/update/delete writes an audit-log entry.
- Destructive actions need a confirm dialog; bulk actions support undo where possible.
- Never commit secrets; use .env and .env.example.

## Workflow
- For any feature: brainstorm -> written plan -> implement in small steps -> run lint, type-check and tests -> open the page with Playwright, screenshot it, and fix visual issues before saying it's done.
- Use Context7 for library docs and the shadcn MCP for components.
- Commands: npm run dev | npm run build | npm run lint | npm run typecheck | npm run test | npx playwright test