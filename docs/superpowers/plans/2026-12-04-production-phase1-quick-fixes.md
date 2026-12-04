# Production completion, phase 1: quick fixes

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The System page loads, and the pages still on the old design are usable in dark mode.

**Architecture:** Admin app only. The old audit call is adapted to the paged response. `legacy.css` gets one dark override block; it is deleted with the file in phase 5.

**Tech Stack:** React 19, Vite, vitest, plain CSS.

**Spec:** `docs/superpowers/specs/2026-12-04-production-completion-design.md` (phase 1)

## Global Constraints

- No API changes. No mock data fallback when a call fails.
- Do not touch `apps/learner`. Commit and push only when the owner asks.
- Light mode must look as it does today.

## Review Focus

1. The audit call returns no rows: the System page shows an empty list, not an error.
2. One of the System page's four calls fails (for example, no permission): the page must not crash.
3. Theme toggled while on an old page: colours change without a reload.
4. Old-page dialogs, tables, inputs and status badges in dark mode: text stays readable.

---

### Task 1: System page stops crashing

**Files:**
- Modify: `apps/admin/src/features/ops/api.ts:234` (`listAuditLogs`)
- Create: `apps/admin/src/features/ops/api.test.ts`

**Interfaces (produces):** `listAuditLogs(): Promise<AuditRow[]>`, unchanged signature; `SystemPage` is not edited.

- [ ] **Step 1: Write the failing test.** Mock `@/lib/api` (or the relative path `api.ts` imports) so the request resolves to `{ items: [{ id: '1', action: 'A', entityType: 'User', createdAt: '2026-12-04' }], meta: { total: 1, page: 1, limit: 40, totalPages: 1 } }`.
  - `returns the audit rows from the paged response`: `expect(await listAuditLogs()).toEqual([the one row])`
  - `returns an empty list when there are no rows`: items `[]` gives `[]`
- [ ] **Step 2:** `npm run test:admin` and expect both FAIL (the whole object is returned).
- [ ] **Step 3: Implement** by returning `items`.
- [ ] **Step 4:** `npm run test:admin` PASS.
- [ ] **Step 5:** Open `/system` in the browser. Expected: flags, tickets, audit and reviews render, no console errors from the page. If another of the four calls has the same shape mismatch, fix it the same way with its own test.

### Task 2: Dark colours for old pages

**Files:**
- Modify: `apps/admin/src/styles/legacy.css` (new block at the end)
- Create: `apps/admin/src/styles/legacy.test.ts`

- [ ] **Step 1: Write the failing test** `every legacy colour variable has a dark value`. Read the file with `node:fs` (`// @vitest-environment node`). Collect the names declared with a hex, rgb or gradient value in the first `& { ... }` block; assert each is also declared inside `[data-theme="dark"] .legacy { ... }`.
- [ ] **Step 2:** `npm run test:admin`, expect FAIL listing the missing names.
- [ ] **Step 3: Add the dark block.** Values match the dark tokens in `globals.css`: ground `#0a1220`, surface `#0f1a2c`, paper `#15233a`, ink `#e6edf7`, muted `#93a3ba`, line `#22324d`, primary `#3b82d6`, danger `#ef5b4c`, success `#4fd197`. Soft variables use the dark soft tokens. Add `color-scheme: dark`.
- [ ] **Step 4:** `npm run test:admin` PASS.
- [ ] **Step 5: Fix hard-coded colours.** In the browser with dark theme, visit every old route: `/analytics`, `/system`, `/roles`, `/institutes`, `/content/comments`, `/content/questions/import`, a question preview and review page, `/live/classes`, `/live/teachers`, and with an institute selected the 10 CRM pages. Open one dialog or form on each page that has one. For each light panel or unreadable text, add a `[data-theme="dark"] .legacy` rule for that selector in the same block. Leave the existing rules unchanged.
- [ ] **Step 6:** Screenshot three of the pages in dark and one in light. Light must be unchanged.

### Task 3: Verify

- [ ] **Step 1:** `npm run test:admin && npm run build:admin` from the repo root. Expected: PASS.
- [ ] **Step 2:** Load every navigation route once. Expected: none shows "This page hit an error".
