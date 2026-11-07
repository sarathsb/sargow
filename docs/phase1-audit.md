# Phase 1 Audit Report — Multi-tenancy Foundation

**Date:** 2026-10-04  
**Remediation date:** 2026-10-04  
**Scope:** Organization / membership / branch / academic year / tenant guards / admin switcher / migration / seed / regression  
**Phase 2 status:** Started — People & academic structure (see `docs/people-academic.md`)

## Executive verdict

**Phase 1 FAIL findings are remediated.**

Critical path/header IDOR on organization-scoped routes is fixed. HTTP IDOR tests confirm Org A cannot operate on Org B via path mismatch, and the service is not invoked on denial. Remaining items are WARNINGs only.

---

## FAIL remediation (completed)

### Security fix implemented

Shared helper `assertPathOrg(tenant, id)`:

- Compares `tenant.organizationId` with path `:id`
- Throws `ForbiddenException('Organization header/path mismatch')` on mismatch
- Controllers call it **before** any service operation
- Service calls use `tenant.organizationId` as the authoritative scope (not the raw URL id)

### Exact files changed

| File | Change |
|---|---|
| `apps/api/src/modules/organizations/tenant.service.ts` | Added exported `assertPathOrg` |
| `apps/api/src/modules/organizations/organizations.controller.ts` | Applied `assertPathOrg` to all tenant-scoped `:id` routes; fixed broken `PATCH` both-branches-update bug; service calls use `tenant.organizationId` |
| `apps/api/src/modules/organizations/organizations.idor.spec.ts` | **New** — helper unit tests + HTTP IDOR suite |
| `docs/phase1-audit.md` | This remediation update |

### Routes now enforcing path/header equality

- `PATCH /organizations/:id`
- `GET /organizations/:id/branches`
- `POST /organizations/:id/branches`
- `PATCH /organizations/:id/branches/:branchId`
- `GET /organizations/:id/academic-years`
- `POST /organizations/:id/academic-years`
- `PATCH /organizations/:id/academic-years/:yearId`
- `GET /organizations/:id/members`
- `POST /organizations/:id/members`

`TenantGuard` membership / org-permission checks are unchanged. Platform `SUPER_ADMIN` / `ADMIN` behavior is unchanged (still resolved via header org only; path must still match).

### Tests added

`organizations.idor.spec.ts` covers:

1. Org A member `PATCH /organizations/{OrgB}` + header Org A → **403**, `update` not called  
2. Org A member list/create/update branches, academic years, members against Org B path → **403**, services not called  
3. Matching Org A path + header → **200**, service called with `tenant.organizationId`  
4. Missing/invalid membership → **403**, service not called  
5. Unauthenticated → **401**, service not called  
6. `assertPathOrg` unit cases (match / mismatch)

### Post-remediation verification

| Check | Result |
|---|---|
| API Jest (incl. IDOR) | **PASS** — 5 suites, 18 tests |
| Nest build | **PASS** |
| Prisma validate | **PASS** |
| Admin build | **PASS** |
| Flutter analyze | **PASS** — no issues |
| Flutter tests | **PASS** — 6 tests |

---

## 1. Multi-tenant isolation

| Finding | Status | Location | Detail |
|---|---|---|---|
| Tenant membership required via `X-Organization-Id` + `TenantGuard` | PASS | `tenant.guard.ts`, `tenant.service.ts` | Non-members → `403`. Missing header → `403`. |
| Platform cross-org users limited to `SUPER_ADMIN` / `ADMIN` | PASS | `tenant.service.ts` (`isPlatformAdmin`) | Unchanged. |
| Path vs header consistency on tenant routes | **PASS** (was FAIL) | `organizations.controller.ts` + `assertPathOrg` | Mismatch → `403`; service not called. |
| Service scoped by `tenant.organizationId` | PASS | `organizations.controller.ts` | Authoritative tenant id used after assert. |
| `assertResourceOrganization` helper unused by controllers | WARNING | `tenant.service.ts` | Still available for future resource checks; path assert covers org routes. |
| `GET /organizations/:id` membership check | PASS (WARNING residual) | `organizations.controller.ts` `get()` | Non-members blocked; denial path still not uniform `404`. |
| Automated IDOR/integration tests | **PASS** (was WARNING) | `organizations.idor.spec.ts` | HTTP IDOR suite added. |

---

## 2. Organization switcher

| Finding | Status | Detail |
|---|---|---|
| Switcher persists active org | PASS | `vm_organization_id` + `X-Organization-Id` |
| Institute API helpers pass explicit org id | PASS | Path + header aligned |
| Sidebar vs Institute page state sync | **WARNING** | Unchanged — not in FAIL scope |
| Creating branches/years uses selected org on Institute page | PASS | Uses page `activeId` |

---

## 3. Permissions

| Finding | Status | Detail |
|---|---|---|
| Role templates enforced server-side | PASS | OWNER/ADMIN/TEACHER/STUDENT/PARENT/STAFF |
| `TenantGuard` enforces `@RequireOrgPermissions` | PASS | Unchanged |
| `@RequireOrgPermissions` without `@RequireTenant` is a no-op | **WARNING** | Unchanged |
| Platform list gated by `organization.create` | **WARNING** | Prefer `organization.read` later |
| `branch.archive` unused | **WARNING** | Archive via `branch.update` |
| Unauthorized status codes | PASS | 401 unauthenticated; 403 tenant/perm/mismatch |

---

## 4. Database / migration

| Finding | Status | Detail |
|---|---|---|
| Incremental migration | PASS | No reset |
| Relationships + indexes | PASS | Unchanged |
| `AuditLog.organizationId` nullable | PASS | Unchanged |
| UUID DB DEFAULT / enum idempotency / live migrate | **WARNING** | Unchanged |

---

## 5. Seed (`DEMO-INST`)

| Finding | Status | Detail |
|---|---|---|
| Seed code for DEMO-INST + OWNER perms | PASS | Unchanged |
| Runtime seed on live Postgres | **WARNING** | Not re-run in remediation |

---

## Remaining warnings (not FAIL)

1. ~~Clean up `GET /organizations/:id` denial~~ — fixed (404).  
2. ~~Register `TenantGuard` in `OrganizationsModule.providers`~~ — fixed.  
3. Sync admin sidebar switcher with Institute page (cosmetic).  
4. ~~Make `@RequireOrgPermissions` imply `@RequireTenant`~~ — fixed.  
5. ~~Align platform list permission~~ — uses `organization.read`.  
6. ~~Clarify `branch.archive`~~ — dedicated archive endpoint.  
7. Confirm `migrate deploy` + `db seed` on real Postgres (needs Docker).  
8. Optional: DB UUID defaults / enum idempotency hygiene.

---

## Summary counts (after FAIL remediation)

- **PASS:** prior passes + both FAIL items + IDOR tests  
- **FAIL:** **0**  
- **WARNING:** 8 remaining (non-blocking for FAIL gate)

**Recommendation:** Phase 1 FAIL gate is cleared. Address WARNINGs as follow-up; do not start Phase 2 until product owner accepts remaining warnings.
