# Editable Groups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff manage groups in the admin panel, with separate Classes and Exams tabs.

**Architecture:** An `education_groups` table replaces the `EducationLevel` enum. The API serves group names and colours; admin and mobile read them instead of hardcoded lists.

**Tech Stack:** NestJS 11, Prisma 6, React 19 + TanStack Query, Flutter + Riverpod.

**Spec:** `docs/superpowers/specs/2026-12-16-editable-groups-design.md`

## Global Constraints
- Do not touch `apps/learner`.
- Tabs: `CLASSES` | `EXAMS`. `COMPETITIVE` and `SKILL` are `EXAMS`; the other 8 system codes are `CLASSES`.
- Codes match `^[A-Z][A-Z0-9_]{0,29}$` and never change.
- Read permission `question.read`, write `question.update`; writes are audit-logged.
- The dev DB cannot use `prisma migrate dev`; never reset it (CLAUDE.md, Known gotchas).
- UI strings in English and Malayalam on mobile.
- Commit only when the user asks.

## Review Focus
1. A new name that yields an empty or duplicate code (Malayalam-only letters, "High School" twice): clear 400, or a numbered code.
2. A class saved with a group code that does not exist: 400, never a silent row.
3. Hiding a group with published classes: not listed to learners, still visible and editable in admin.
4. A group whose colour key the app does not know: default tint, no crash.
5. `GET /exams/levels` failing on the phone: built-in 10 groups still show.

---

### Task 1: Table and migration
**Files:** Modify `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts`; create `apps/api/prisma/migrations/20261225090000_education_groups/migration.sql`.
**Produces:** model `EducationGroup { code String @id; name Json; caption String; color String; tab GroupTab; sortOrder Int; isActive Boolean; isSystem Boolean; createdAt; updatedAt }`, `enum GroupTab { CLASSES EXAMS }`; `Exam.level String?` with relation to `EducationGroup.code`; `TeacherProfile.levels String[]`.
- [ ] Change the schema; generate the SQL with `prisma migrate diff`, then hand-edit it so it: creates the table; inserts the 10 system rows (names, captions and order from `apps/mobile/lib/core/catalog/education_catalog.dart`); converts columns with `ALTER COLUMN ... TYPE TEXT USING "level"::text` (not drop and add); adds the foreign key; drops the enum.
- [ ] Run `npx prisma migrate deploy` and `npx prisma generate`. Check: `SELECT level, count(*) FROM exams GROUP BY level` matches the result taken before the migration.

### Task 2: API
**Files:** Create `apps/api/src/modules/exams/groups.service.ts`, `groups.service.spec.ts`, `admin-groups.controller.ts`, `groups.dto.ts`; modify `exams.service.ts`, `exams.controller.ts`, `exams.module.ts`, `questions/dto/taxonomy.dto.ts`, `questions/admin-taxonomy.controller.ts`, `live-classes/dto/live.dto.ts`, `engage/dto.ts`, `engage/segments.ts`, and the services that save those values.
**Produces:**
- `GroupsService.list(activeOnly: boolean)`, `create(dto: CreateGroupDto)`, `update(code, dto: UpdateGroupDto)`, `reorder(codes: string[])`, `remove(code)`, `assertCodes(codes: string[]): Promise<void>` (400 on unknown).
- `CreateGroupDto { name: {en, ml?}; caption?; color; tab }`; `color` in `['blue','teal','orange','navy','purple']`; `UpdateGroupDto` = the same, all optional, plus `isActive`.
- Routes: `GET /exams/groups`; `GET|POST /admin/taxonomy/groups`, `PATCH|DELETE /admin/taxonomy/groups/:code`, `PUT /admin/taxonomy/groups/order`.
- `GET /exams/levels` items: `{ level, count, name, caption, color, sortOrder }`, sorted by `sortOrder`.
- [ ] Write failing tests: `makes HIGH_SCHOOL_2 when HIGH_SCHOOL exists`; `rejects a name with no latin letters`; `refuses to delete a system group`; `refuses to delete a group used by an exam or teacher`; `assertCodes rejects NOPE`; `levels omits inactive groups`.
- [ ] Run `npm run test:api`; expect the new tests to fail.
- [ ] Implement. Replace every `@IsEnum(EducationLevel)` with `@IsString()` plus `assertCodes` in the saving service. `GET /exams` also excludes exams in inactive groups.
- [ ] Run `npm run test:api` and `npm run build:api`; both pass.

### Task 3: Admin panel
**Files:** Create `apps/admin/src/features/content-admin/groups.ts` (`useGroups()`, type `Group`), `pages/GroupsPage.tsx`, `groups.test.ts`; modify `pages/TaxonomyPage.tsx`, `ContentSectionTabs.tsx`, `App.tsx`, `app/nav.ts`, `features/engage/api.ts`, `features/engage/components.tsx`, `features/content/api.ts`.
**Consumes:** Task 2 routes.
**Produces:** `TaxonomyPage({ tab }: { tab: 'CLASSES' | 'EXAMS' })`; `examsForTab(exams, groups, tab)` in `groups.ts`.
- [ ] Write a failing test: `examsForTab` puts a `COMPETITIVE` exam only on `EXAMS`, and one with no group on `CLASSES`.
- [ ] Implement: tabs Classes, Exams, Study materials, Groups; route `content/exams` shows the EXAMS screen instead of redirecting; `content/groups` is new; nav `also` includes both; the level lists come from `useGroups()`. Delete the hardcoded `LEVELS` and `EDUCATION_LEVELS`. Hidden groups show a "Hidden" badge.
- [ ] Run `npm run test:admin` and `npm run build:admin`; both pass.
- [ ] In the browser: add a group, add a class under it, hide it, delete an empty group.

### Task 4: Mobile
**Files:** Modify `apps/mobile/lib/core/catalog/education_catalog.dart`, `features/learn/data/learn_repository.dart`, `features/learn/presentation/learn_screens.dart`, `features/home/presentation/home_dashboard_screen.dart`, `features/teach_today/presentation/quick_quiz_sheet.dart`, `features/live/presentation/teacher_studio_screen.dart`; test `apps/mobile/test/features/learn/design_helpers_test.dart`.
**Produces:** `levelsFromApi(List<Map<String, dynamic>> items): List<EducationLevel>` (built-in styling by code, else colour key, default blue); `levelsProvider` returning levels with content, replacing `levelCountsProvider`; a provider over `GET /exams/groups` for the teacher studio and the level screen title.
- [ ] Write failing tests: a new code `CLUBS` appears with its API name; unknown colour uses the default; empty or failed response falls back to the built-in list.
- [ ] Implement, keeping demo mode on the built-in list.
- [ ] Run `flutter analyze` and `flutter test`; both pass.

### Task 5: Docs and final check
**Files:** Modify `CLAUDE.md` (content tree line), `docs/admin-console.md`, `docs/mobile-app.md`.
- [ ] Replace mentions of the fixed `EducationLevel` enum with the groups table.
- [ ] Run `npm run verify`; it passes.
- [ ] Deploy order, on the user's go-ahead: Render does not run migrations (infra/DEPLOY.md), so run `prisma migrate deploy` with the direct URL from the PC, push straight after, then deploy the admin panel.
