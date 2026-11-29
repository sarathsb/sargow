# Phase 1: Rich Learning Resources — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners can open every kind of study material on mobile: PDFs and topic reviews (with download/share), images and diagrams (zoom), videos, interactive activities (GeoGebra/HTML) and concept maps.

**Architecture:** `StudyMaterial` gets a typed `kind` plus the fields each kind needs. Admins upload platform-wide files through a new `POST /admin/media` (no organization). Learners get files through `GET /study-materials/:id/access`, which re-checks publish state and premium entitlement and returns either a signed S3 URL or, on the local storage driver, a relative API URL streamed by `GET /study-materials/:id/file` with the Bearer token. Mobile picks a viewer per kind.

**Tech Stack:** NestJS 11, Prisma 6 (PostgreSQL), class-validator, Jest; React 19 admin + Vitest; Flutter (Riverpod, go_router, Dio) with `pdfrx`, `video_player` + `chewie`, `webview_flutter`, `share_plus`, `path_provider`.

**Spec:** `docs/superpowers/plans/2026-11-15-mukulam-feature-parity-roadmap.md` § Phase 1, plus CLAUDE.md.

## Global Constraints

- Learners only see `PUBLISHED`, non-deleted materials; anything else is **404**.
- Premium materials: metadata is visible, files are not. `/access` and `/file` return **403** `Premium subscription required` without premium (same rule as `StudyMaterialsService.get`).
- Entitlement checks happen on the server for every file request; the mobile app never decides access.
- Storage must fail closed in production (existing `production-config.ts` + `StorageModule` checks stay strict). No new silent fallback.
- Interactive URLs: `https:` only, host must be in `INTERACTIVE_ALLOWED_HOSTS` (comma-separated env; default `www.geogebra.org,phet.colorado.edu`). Validated when saving **and** when serving.
- Admin uploads accept only: `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `video/mp4`. No SVG (script risk). Max 100 MB, throttle 10/min.
- Localized text is `{ "en": "...", "ml": "..." }`. Every new mobile string in `lib/core/i18n/app_strings.dart` style `s.t('English', 'മലയാളം')`.
- Never fall back to sample data when an API call fails; show the error state (`AsyncStateView`). In demo mode, viewers show a "Sign in to open files" message, not fake files.
- DTOs: class-validator; ValidationPipe is `whitelist + forbidNonWhitelisted`, so every new field must be on the DTO.
- Commits are authored by the repo's git identity with **no Claude co-author trailer**. Commit only when the user has asked for commits.
- Before calling the phase done: `npm run verify` from repo root, and `cd apps/mobile && flutter analyze && flutter test`.

## Review Focus

1. **A non-premium user who saved the `/file` URL earlier** still gets 403 — the stream route re-checks entitlement, it doesn't trust the earlier `/access` call. Test in Task 5 (`file() rejects non-premium even with a direct call`).
2. **A material that was unpublished or soft-deleted after a learner opened it** → 404 on `/access` and `/file`. Test in Task 5.
3. **Admin pastes an interactive URL on an allowed host but with `http:` or a lookalike host (`www.geogebra.org.evil.com`)** → rejected. Test in Task 2.
4. **Video seeking on the local driver** needs HTTP Range support, otherwise seeking restarts the download. `/file` uses `res.sendFile`, which handles Range. Test in Task 5 asserts `sendFile` is used with an absolute path (no hand-rolled streaming).
5. **Legacy rows with `materialType` like `NOTES`, `TEXT`, `PDF`, `pdf`, or junk** map to a sensible `kind` after the migration (case-insensitive, unknown → `PDF`). Test in Task 1.

---

## File Map

**API (`apps/api`)**
- Modify `prisma/schema.prisma` — `enum MaterialKind`, `StudyMaterial.kind/durationSec/interactiveUrl/conceptMap`.
- Create `prisma/migrations/20261115090000_material_kinds/migration.sql` — columns + backfill.
- Create `src/modules/study-materials/material-kind.ts` (+ `.spec.ts`) — legacy mapping.
- Create `src/modules/study-materials/material-validation.ts` (+ `.spec.ts`) — per-kind rules, URL allow-list, concept map shape.
- Modify `src/modules/storage/media.service.ts`, create `src/modules/storage/admin-media.controller.ts` (+ `admin-media.spec.ts`).
- Modify `src/modules/study-materials/dto/material.dto.ts`, `study-materials.service.ts` (+ `study-materials.kinds.spec.ts`).
- Create `src/modules/study-materials/material-access.service.ts` (+ `material-access.spec.ts`); modify `study-materials.controller.ts`, `study-materials.module.ts`.
- Modify `docs/` → `docs/study-materials.md` (create) and `docs/mobile-app.md`.

**Admin (`apps/admin`)**
- Create `src/features/content/materials/api.ts`, `materialForm.ts` (+ `materialForm.test.ts`), `pages/MaterialsPage.tsx`.
- Modify `src/pages/FeaturePages.tsx` (remove old `MaterialsPage`), `src/features/ops/api.ts` (remove material helpers), the router file that imports `MaterialsPage`.

**Mobile (`apps/mobile`)**
- Create `lib/features/study_material/data/material_kind.dart`, `material_access.dart`, `material_access_repository.dart`, `concept_map.dart`.
- Create `lib/features/study_material/presentation/viewers/pdf_viewer_screen.dart`, `image_viewer_screen.dart`, `video_player_screen.dart`, `interactive_screen.dart`, `concept_map_screen.dart`, `material_opener.dart`.
- Modify `material_detail_screen.dart`, `lib/features/learn/presentation/chapter_screen.dart`, `lib/core/config/app_router.dart`, `pubspec.yaml`.
- Tests under `test/features/study_material/`.

---

### Task 1: Material kinds in the schema, with backfill

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `StudyMaterial`, ~line 1033)
- Create: `apps/api/prisma/migrations/20261115090000_material_kinds/migration.sql`
- Create: `apps/api/src/modules/study-materials/material-kind.ts`
- Test: `apps/api/src/modules/study-materials/material-kind.spec.ts`

**Interfaces:**
- Produces: Prisma `enum MaterialKind { NOTE PDF TOPIC_REVIEW IMAGE VIDEO INTERACTIVE CONCEPT_MAP }`; `StudyMaterial.kind MaterialKind @default(PDF)`, `durationSec Int? @map("duration_sec")`, `interactiveUrl String? @map("interactive_url")`, `conceptMap Json? @map("concept_map")`; index `@@index([topicId, kind])`.
- Produces: `kindFromLegacyType(type: string | null | undefined): MaterialKind` in `material-kind.ts`.

- [ ] **Step 1: Write the failing test**

```ts
import { MaterialKind } from '@prisma/client';
import { kindFromLegacyType } from './material-kind';

describe('kindFromLegacyType', () => {
  it.each([
    ['NOTES', MaterialKind.NOTE],
    ['note', MaterialKind.NOTE],
    ['NOTE_SHORT', MaterialKind.NOTE],
    ['TEXT', MaterialKind.NOTE],
    ['PDF', MaterialKind.PDF],
    ['pdf', MaterialKind.PDF],
    ['VIDEO', MaterialKind.VIDEO],
    ['IMAGE', MaterialKind.IMAGE],
    ['something-else', MaterialKind.PDF],
    [null, MaterialKind.PDF],
    [undefined, MaterialKind.PDF],
  ])('%s → %s', (input, expected) => {
    expect(kindFromLegacyType(input)).toBe(expected);
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `cd apps/api && npx jest src/modules/study-materials/material-kind.spec.ts`
Expected: FAIL, cannot find module `./material-kind` (and `MaterialKind` not exported from `@prisma/client`).

- [ ] **Step 3: Add the enum and fields to `schema.prisma`, then create the migration**

Run: `cd apps/api && npx prisma migrate dev --create-only --name material_kinds`, rename the folder to `20261115090000_material_kinds`, and append the backfill to the generated SQL:

```sql
UPDATE "study_materials" SET "kind" = CASE
  WHEN upper("material_type") LIKE 'NOTE%' OR upper("material_type") = 'TEXT' THEN 'NOTE'::"MaterialKind"
  WHEN upper("material_type") IN ('VIDEO','IMAGE','TOPIC_REVIEW','INTERACTIVE','CONCEPT_MAP') THEN upper("material_type")::"MaterialKind"
  ELSE 'PDF'::"MaterialKind"
END;
```

Keep the `materialType` column (mobile still reads it until Task 11). Then `npx prisma migrate dev` to apply.

- [ ] **Step 4: Implement `kindFromLegacyType` with the same rules as the SQL** (uppercase; `NOTE*`/`TEXT` → NOTE; exact enum names → that kind; else PDF).

- [ ] **Step 5: Run the test**

Run: `cd apps/api && npx jest src/modules/study-materials/material-kind.spec.ts`
Expected: PASS (11 cases).

- [ ] **Step 6: Commit** — `git add apps/api/prisma apps/api/src/modules/study-materials/material-kind*` → `git commit -m "Add material kinds to study materials"`

---

### Task 2: Per-kind validation rules

**Files:**
- Create: `apps/api/src/modules/study-materials/material-validation.ts`
- Test: `apps/api/src/modules/study-materials/material-validation.spec.ts`

**Interfaces:**
- Consumes: `MaterialKind` (Task 1).
- Produces:
  - `type ConceptMap = { nodes: { id: string; label: Record<string, string> }[]; edges: { from: string; to: string; label?: Record<string, string> }[] }`
  - `parseAllowedHosts(raw: string | undefined): string[]` — default `['www.geogebra.org', 'phet.colorado.edu']`, trims, lowercases, drops empties.
  - `isAllowedInteractiveUrl(url: string, allowedHosts: string[]): boolean`
  - `conceptMapErrors(map: unknown): string[]`
  - `materialPayloadErrors(kind: MaterialKind, p: { mediaMime?: string | null; body?: unknown; interactiveUrl?: string | null; conceptMap?: unknown }, allowedHosts: string[]): string[]` — empty array means valid.

Rules (`materialPayloadErrors`):

| kind | required |
|---|---|
| NOTE | `body` with a non-empty `en` or `ml` string |
| PDF, TOPIC_REVIEW | `mediaMime === 'application/pdf'` |
| IMAGE | `mediaMime` starts with `image/` |
| VIDEO | `mediaMime === 'video/mp4'` |
| INTERACTIVE | `interactiveUrl` passes `isAllowedInteractiveUrl` |
| CONCEPT_MAP | `conceptMap` with no `conceptMapErrors`, **or** `mediaMime` starts with `image/` |

Concept map rules: 1–80 nodes, unique non-empty ids, every node has `label.en` or `label.ml`, 0–200 edges, every edge's `from`/`to` is a known node id, no self-loops.

- [ ] **Step 1: Write the failing tests**

```ts
import { MaterialKind } from '@prisma/client';
import {
  conceptMapErrors,
  isAllowedInteractiveUrl,
  materialPayloadErrors,
  parseAllowedHosts,
} from './material-validation';

const hosts = parseAllowedHosts(undefined);

describe('isAllowedInteractiveUrl', () => {
  it('accepts https on an allowed host', () => {
    expect(isAllowedInteractiveUrl('https://www.geogebra.org/m/abc123', hosts)).toBe(true);
  });
  it.each([
    'http://www.geogebra.org/m/abc123',
    'https://www.geogebra.org.evil.com/m/x',
    'https://evil.com/?u=www.geogebra.org',
    'javascript:alert(1)',
    'not a url',
  ])('rejects %s', (url) => {
    expect(isAllowedInteractiveUrl(url, hosts)).toBe(false);
  });
});

describe('parseAllowedHosts', () => {
  it('trims, lowercases and drops empties', () => {
    expect(parseAllowedHosts(' A.org, ,b.org ')).toEqual(['a.org', 'b.org']);
  });
});

describe('conceptMapErrors', () => {
  const ok = {
    nodes: [
      { id: 'a', label: { en: 'Force' } },
      { id: 'b', label: { ml: 'ബലം' } },
    ],
    edges: [{ from: 'a', to: 'b' }],
  };
  it('accepts a valid map', () => expect(conceptMapErrors(ok)).toEqual([]));
  it('rejects unknown edge ends', () =>
    expect(conceptMapErrors({ ...ok, edges: [{ from: 'a', to: 'z' }] })).not.toEqual([]));
  it('rejects duplicate ids', () =>
    expect(conceptMapErrors({ nodes: [ok.nodes[0], ok.nodes[0]], edges: [] })).not.toEqual([]));
  it('rejects self loops', () =>
    expect(conceptMapErrors({ ...ok, edges: [{ from: 'a', to: 'a' }] })).not.toEqual([]));
  it('rejects empty and non-object input', () => {
    expect(conceptMapErrors({ nodes: [], edges: [] })).not.toEqual([]);
    expect(conceptMapErrors('x')).not.toEqual([]);
  });
});

describe('materialPayloadErrors', () => {
  it('needs a PDF for PDF and TOPIC_REVIEW', () => {
    expect(materialPayloadErrors(MaterialKind.PDF, { mediaMime: 'application/pdf' }, hosts)).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.TOPIC_REVIEW, { mediaMime: 'image/png' }, hosts)).not.toEqual([]);
  });
  it('needs mp4 for VIDEO', () => {
    expect(materialPayloadErrors(MaterialKind.VIDEO, { mediaMime: 'video/mp4' }, hosts)).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.VIDEO, {}, hosts)).not.toEqual([]);
  });
  it('needs body text for NOTE', () => {
    expect(materialPayloadErrors(MaterialKind.NOTE, { body: { en: 'Hi' } }, hosts)).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.NOTE, { body: { en: ' ' } }, hosts)).not.toEqual([]);
  });
  it('accepts a concept map as JSON or as an image', () => {
    const map = { nodes: [{ id: 'a', label: { en: 'A' } }], edges: [] };
    expect(materialPayloadErrors(MaterialKind.CONCEPT_MAP, { conceptMap: map }, hosts)).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.CONCEPT_MAP, { mediaMime: 'image/png' }, hosts)).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.CONCEPT_MAP, {}, hosts)).not.toEqual([]);
  });
  it('checks the interactive host', () => {
    expect(materialPayloadErrors(MaterialKind.INTERACTIVE, { interactiveUrl: 'https://evil.com' }, hosts)).not.toEqual([]);
  });
});
```

- [ ] **Step 2: Run and see it fail** — `cd apps/api && npx jest material-validation` → FAIL, module not found.
- [ ] **Step 3: Implement** the four functions in `material-validation.ts`. Use `new URL()` inside try/catch; compare `url.protocol === 'https:'` and exact `url.hostname` match (no suffix matching).
- [ ] **Step 4: Run** — same command → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Add per-kind validation for study materials"`

---

### Task 3: Platform media upload for admins

**Files:**
- Modify: `apps/api/src/modules/storage/media.service.ts`
- Create: `apps/api/src/modules/storage/admin-media.controller.ts`
- Modify: `apps/api/src/modules/storage/storage.module.ts` (register controller + `PermissionsGuard` if not global)
- Test: `apps/api/src/modules/storage/admin-media.spec.ts`

**Interfaces:**
- Produces: `MediaService.uploadPlatform(params: { actorId: string; file: { originalname: string; mimetype: string; buffer: Buffer; size: number } }): Promise<MediaAsset & { sizeBytes: number }>` — stores with key prefix `platform/` (pass `organizationId: 'platform'` to `putObject`; that value is only a key prefix) and saves `MediaAsset.organizationId = null`.
- Produces: `MediaService.getPlatformAsset(id: string): Promise<MediaAsset>` — `findFirst({ where: { id, organizationId: null } })`, 404 if missing.
- Produces: exported const `PLATFORM_MEDIA_MIME = ['application/pdf','image/png','image/jpeg','image/webp','video/mp4']` and `PLATFORM_MEDIA_MAX_BYTES = 100 * 1024 * 1024`.
- Produces: `POST /admin/media` (multipart `file`), `@RequirePermissions('content.create')`, `@Throttle({ default: { limit: 10, ttl: 60_000 } })`, `FileInterceptor('file', { limits: { fileSize: PLATFORM_MEDIA_MAX_BYTES } })`. Response: the asset with numeric `sizeBytes`.

- [ ] **Step 1: Write the failing tests** (mock prisma + storage the way `media.isolation.spec.ts` does)

```ts
it('stores platform uploads with no organization', async () => { /* uploadPlatform(pdf) → putObject called with organizationId 'platform'; mediaAsset.create data.organizationId === null; returns sizeBytes as number */ });
it('rejects SVG and other types', async () => { /* mimetype 'image/svg+xml' → BadRequestException; putObject not called */ });
it('rejects empty files and files over 100 MB', async () => { /* size 0 and size PLATFORM_MEDIA_MAX_BYTES + 1 → BadRequestException */ });
it('getPlatformAsset never returns an organization asset', async () => { /* findFirst called with where { id, organizationId: null }; null → NotFoundException */ });
```

Write each body with real assertions as described in the comment.

- [ ] **Step 2: Run** — `npx jest admin-media` → FAIL.
- [ ] **Step 3: Implement** `uploadPlatform`, `getPlatformAsset`, constants, and the controller. Reuse `mapType` and the checksum logic from `upload` (extract a private `saveAsset(stored, file, organizationId | null, actorId)` helper so both paths share it).
- [ ] **Step 4: Run** — `npx jest src/modules/storage` → PASS (including the existing isolation and fail-closed specs).
- [ ] **Step 5: Commit** — `git commit -m "Add platform media upload for admins"`

---

### Task 4: Create and edit materials by kind

**Files:**
- Modify: `apps/api/src/modules/study-materials/dto/material.dto.ts`
- Modify: `apps/api/src/modules/study-materials/study-materials.service.ts`
- Modify: `apps/api/src/modules/study-materials/study-materials.module.ts` (import `StorageModule`)
- Test: `apps/api/src/modules/study-materials/study-materials.kinds.spec.ts`

**Interfaces:**
- Consumes: `kindFromLegacyType` (Task 1), `materialPayloadErrors`, `parseAllowedHosts` (Task 2), `MediaService.getPlatformAsset` (Task 3).
- DTO additions on both Create and Update: `@IsOptional() @IsEnum(MaterialKind) kind?`, `@IsOptional() @IsInt() @Min(1) @Max(36000) durationSec?`, `@IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) interactiveUrl?`, `@IsOptional() @IsObject() conceptMap?`. Update DTO also gets `@IsOptional() @IsUUID() mediaId?` and `@IsOptional() @IsObject() body?` and `@IsOptional() @IsString() @MaxLength(200) changeNote?`.
- Service constructor gains `MediaService` and `ConfigService` (reads `INTERACTIVE_ALLOWED_HOSTS` once via `parseAllowedHosts`).
- Behaviour:
  - `create`: `kind = dto.kind ?? kindFromLegacyType(dto.materialType)`; also write `materialType = dto.materialType ?? kind` (keeps old mobile builds working). If `dto.mediaId` is set, load it with `getPlatformAsset` (404 for org assets). Run `materialPayloadErrors`; any errors → `BadRequestException(errors)`.
  - `update`: merge existing row + latest version with the DTO, re-run `materialPayloadErrors` on the merged result. If `mediaId` or `body` is in the DTO, create `MaterialVersion` `currentVersion + 1` and bump `currentVersion`, in one transaction with the row update.
  - `list`, `get`, `adminList` selects add `kind`, `durationSec`. `get` adds `interactiveUrl` and `conceptMap` (not premium-sensitive; `/access` remains the only way to files).

- [ ] **Step 1: Write the failing tests**

```ts
it('derives kind from legacy materialType when kind is missing', ...)          // dto { materialType: 'NOTES', body: { en: 'x' } } → create data.kind === 'NOTE'
it('rejects a VIDEO without an mp4', ...)                                         // mediaId → asset mimeType 'application/pdf' → BadRequestException
it('rejects media that belongs to an organization', ...)                          // getPlatformAsset throws NotFoundException → propagates, no create
it('rejects an interactive URL on a host that is not allowed', ...)               // kind INTERACTIVE, interactiveUrl 'https://evil.com/x' → BadRequestException
it('creates a new version when the file is replaced', ...)                        // existing currentVersion 2, update { mediaId } → materialVersion.create version 3; studyMaterial.update data.currentVersion 3
it('re-validates the merged material on update', ...)                             // existing kind VIDEO w/ mp4, update { kind: 'PDF' } without new media → BadRequestException
```

- [ ] **Step 2: Run** — `npx jest study-materials.kinds` → FAIL.
- [ ] **Step 3: Implement** the DTO and service changes above.
- [ ] **Step 4: Run** — `npm run test:api` from repo root → all suites PASS.
- [ ] **Step 5: Commit** — `git commit -m "Validate study materials by kind and version file changes"`

---

### Task 5: Learner file access

**Files:**
- Create: `apps/api/src/modules/study-materials/material-access.service.ts`
- Modify: `apps/api/src/modules/study-materials/study-materials.controller.ts`, `study-materials.module.ts`
- Test: `apps/api/src/modules/study-materials/material-access.spec.ts`

**Interfaces:**
- Consumes: `OBJECT_STORAGE`, `LocalStorageService` (exported by `StorageModule`), `EntitlementsService`, `ConfigService`, `isAllowedInteractiveUrl`/`parseAllowedHosts` (Task 2).
- Produces:

```ts
export type MaterialAccess =
  | { kind: MaterialKind; delivery: 'file'; url: string; requiresAuth: boolean; mimeType: string; expiresAt: string | null; fileName: string | null }
  | { kind: 'INTERACTIVE'; delivery: 'embed'; url: string }
  | { kind: 'CONCEPT_MAP'; delivery: 'map'; conceptMap: ConceptMap }
  | { kind: 'NOTE'; delivery: 'text'; body: Record<string, string> };

class MaterialAccessService {
  access(materialId: string, userId: string): Promise<MaterialAccess>;
  resolveFile(materialId: string, userId: string): Promise<{ type: 'local'; absolutePath: string; mimeType: string; fileName: string | null } | { type: 'remote'; url: string }>;
}
```

- Rules:
  - Load with `where: { id, deletedAt: null, status: PUBLISHED }` + latest version with media. Missing → `NotFoundException('Study material not found')`.
  - `isPremium` and `!entitlements.hasPremiumAccess(userId)` → `ForbiddenException('Premium subscription required')`. Checked in **both** methods.
  - File kinds with no media → 404 `File not found`.
  - `STORAGE_DRIVER` (default `local`) is `local` → `url: '/study-materials/<id>/file'` (relative to the API base), `requiresAuth: true`, `expiresAt: null`. Otherwise → `storage.getSignedUrl(key, 900)`, `requiresAuth: false`, `expiresAt` now + 900 s.
  - INTERACTIVE re-checks the allow-list (hosts may have changed since saving); failure → 404.
- Controller:
  - `@ApiBearerAuth() @Get(':id/access')` with `ParseUUIDPipe`.
  - `@ApiBearerAuth() @Get(':id/file')`: `local` → `res.setHeader('Content-Disposition', 'inline; filename="…"')` (filename sanitised to `[\w.\- ]`) then `res.sendFile(absolutePath)` (Range support); `remote` → `res.redirect(302, url)`.

- [ ] **Step 1: Write the failing tests**

```ts
it('returns 404 for unpublished or deleted materials', ...)              // findFirst → null → NotFoundException (both methods)
it('returns 403 for premium materials without premium', ...)             // isPremium true, hasPremiumAccess false → ForbiddenException (access)
it('file() rejects non-premium even with a direct call', ...)            // same, via resolveFile
it('local driver returns a relative URL that needs auth', ...)           // → { delivery: 'file', url: '/study-materials/m1/file', requiresAuth: true }
it('s3 driver returns a 15-minute signed URL', ...)                      // STORAGE_DRIVER 's3' → getSignedUrl(key, 900); requiresAuth false; expiresAt ≈ now+900s
it('returns the interactive URL only while its host is allowed', ...)    // allowed → embed; host removed from config → NotFoundException
it('returns the concept map and note body', ...)                         // delivery 'map' / 'text'
it('resolveFile streams local files with sendFile', ...)                 // controller test: res.sendFile called with LocalStorageService.absolutePath(key)
```

- [ ] **Step 2: Run** — `npx jest material-access` → FAIL.
- [ ] **Step 3: Implement** the service and the two routes.
- [ ] **Step 4: Run** — `npm run test:api && npm run build:api` → PASS, build succeeds.
- [ ] **Step 5: Manual check** — `npm run dev:api`, upload a PDF via Swagger `POST /admin/media`, create + publish a PDF material, then `GET /study-materials/:id/access` and `GET …/file` as a learner returns the file; `curl -H "Range: bytes=0-99"` on `/file` returns `206`.
- [ ] **Step 6: Write `docs/study-materials.md`** (kinds table, the two learner routes, allow-list env var, storage drivers). Commit — `git commit -m "Add learner access routes for study material files"`

---

### Task 6: Admin materials page by kind

**Files:**
- Create: `apps/admin/src/features/content/materials/api.ts`
- Create: `apps/admin/src/features/content/materials/materialForm.ts`
- Test: `apps/admin/src/features/content/materials/materialForm.test.ts`
- Create: `apps/admin/src/features/content/pages/MaterialsPage.tsx`
- Modify: `apps/admin/src/pages/FeaturePages.tsx` (delete old `MaterialsPage`, lines ~201–296), `apps/admin/src/features/ops/api.ts` (delete `adminListMaterials`, `createMaterial`, `publishMaterial`), `src/App.tsx` (import `MaterialsPage` from the new location; the `content/materials` route stays).

**Interfaces:**
- Consumes: `POST /admin/media`, `POST/PATCH /admin/study-materials`, `POST /admin/study-materials/:id/publish`, taxonomy endpoints `GET /admin/taxonomy/exams|subjects|topics` already used by the Classes page.
- Produces in `api.ts`: `uploadPlatformMedia(file: File): Promise<{ id: string; mimeType: string }>` (FormData, no JSON content-type), `listMaterials()`, `createMaterial(body: MaterialInput)`, `updateMaterial(id, body: Partial<MaterialInput>)`, `publishMaterial(id)`.
- Produces in `materialForm.ts`:
  - `type MaterialKind = 'NOTE'|'PDF'|'TOPIC_REVIEW'|'IMAGE'|'VIDEO'|'INTERACTIVE'|'CONCEPT_MAP'`
  - `acceptFor(kind: MaterialKind): string` — the `<input accept>` value (`'application/pdf'`, `'image/png,image/jpeg,image/webp'`, `'video/mp4'`, or `''` when no file).
  - `formErrors(form: MaterialFormState): string[]` — mirrors API Task 2 rules on the client (slug, title en, topic chosen, per-kind requirement). The server stays the authority.
  - `parseConceptMapJson(text: string): { map?: unknown; error?: string }`.

- [ ] **Step 1: Write the failing tests** (`acceptFor` for every kind; `formErrors` flags missing file for VIDEO, missing body for NOTE, `http:` interactive URL; `parseConceptMapJson('{bad')` returns an error).
- [ ] **Step 2: Run** — `npm run test:admin` → FAIL.
- [ ] **Step 3: Implement** `materialForm.ts` and `api.ts`, then the page: table (title, kind, topic, premium, status, version) and a create/edit drawer with kind picker → only the fields that kind needs (file input with `acceptFor`, interactive URL, concept map JSON textarea with a live node/edge count, note body en + ml), exam → subject → topic selects, duration for video, premium toggle, Publish button. Show API errors from the response, never mock data.
- [ ] **Step 4: Run** — `npm run test:admin && npm run build:admin` → PASS.
- [ ] **Step 5: Manual check** — `npm run dev:admin`, sign in as the seeded admin, create one material of each kind and publish it.
- [ ] **Step 6: Commit** — `git commit -m "Move materials admin to content feature with per-kind form"`

---

### Task 7: Mobile data layer for kinds and access

**Files:**
- Create: `apps/mobile/lib/features/study_material/data/material_kind.dart`
- Create: `apps/mobile/lib/features/study_material/data/material_access.dart`
- Create: `apps/mobile/lib/features/study_material/data/material_access_repository.dart`
- Test: `apps/mobile/test/features/study_material/material_data_test.dart`

**Interfaces:**
- Produces:
  - `enum MaterialKind { note, pdf, topicReview, image, video, interactive, conceptMap }` with `static MaterialKind fromJson(Map<String, dynamic> m)` — reads `kind` first; falls back to legacy `materialType` with the API's Task 1 rules (so old API responses still work).
  - `sealed class MaterialAccess` with `FileAccess(kind, url, requiresAuth, mimeType, fileName)`, `EmbedAccess(url)`, `MapAccess(ConceptMap map)`, `TextAccess(Map<String,String> body)`; `factory MaterialAccess.fromJson(Map<String, dynamic>)` switching on `delivery`.
  - `MaterialAccessRepository(ApiClient api)` with `Future<MaterialAccess> fetch(String id)` and `String absoluteFileUrl(FileAccess a)` (joins relative URLs onto `AppConfig.apiBaseUrl`), `Future<Map<String, String>> fileHeaders(FileAccess a)` (Bearer token only when `requiresAuth`), provider `materialAccessRepositoryProvider`.
  - Errors: a 403 maps to `PremiumRequiredException`; other failures rethrow.

- [ ] **Step 1: Write the failing tests** — `fromJson` with `{'kind':'VIDEO'}` → video; `{'materialType':'NOTES'}` → note; `{}` → pdf; `MaterialAccess.fromJson` for each `delivery`; `absoluteFileUrl` joins `'/study-materials/x/file'` without a double slash; `fileHeaders` is empty when `requiresAuth` is false.
- [ ] **Step 2: Run** — `cd apps/mobile && flutter test test/features/study_material` → FAIL.
- [ ] **Step 3: Implement.** `api_client.dart` reads the token with `storage.read(key: kAccessTokenKey)`; `fileHeaders` becomes `Future<Map<String, String>>` and uses the same key (refresh on 401 is handled by retrying `fetch`, which goes through Dio's refresh interceptor). Demo sessions never send a token.
- [ ] **Step 4: Run** → PASS; `flutter analyze` clean.
- [ ] **Step 5: Commit** — `git commit -m "Add mobile material kinds and access client"`

---

### Task 8: PDF and image viewers with download and share

**Files:**
- Modify: `apps/mobile/pubspec.yaml` — `flutter pub add pdfrx share_plus path_provider`
- Create: `.../presentation/viewers/pdf_viewer_screen.dart`, `image_viewer_screen.dart`
- Test: `apps/mobile/test/features/study_material/viewers_test.dart`

**Interfaces:**
- Consumes: `FileAccess`, `MaterialAccessRepository.absoluteFileUrl/fileHeaders` (Task 7).
- Produces: `PdfViewerScreen({required FileAccess access, required String title, bool allowShare = true})`, `ImageViewerScreen({required FileAccess access, required String title})`.
- Behaviour: PDF downloads once with Dio into `getTemporaryDirectory()/materials/<sha1(url)>.pdf` (headers from `fileHeaders`), then `PdfViewer.file`. App bar has Share (via `share_plus` `Share.shareXFiles`) for `pdf` and `topicReview`. Image uses `Image.network(url, headers:)` inside `InteractiveViewer(minScale: 1, maxScale: 5)`. Loading and error states use `AsyncStateView` with a Retry.

- [ ] **Step 1: Write the failing widget tests** — ImageViewerScreen renders an `InteractiveViewer`; PdfViewerScreen shows the error state with Retry when the download fails (inject a fake downloader via a constructor param `Future<File> Function(String url, Map<String,String> headers)? download`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `flutter test && flutter analyze` → PASS / clean.
- [ ] **Step 5: Commit** — `git commit -m "Add PDF and image viewers to mobile"`

---

### Task 9: Video player

**Files:**
- Modify: `apps/mobile/pubspec.yaml` — `flutter pub add video_player chewie`
- Create: `.../presentation/viewers/video_player_screen.dart`
- Test: add to `viewers_test.dart`

**Interfaces:**
- Produces: `VideoPlayerScreen({required FileAccess access, required String title, VideoPlayerController Function(Uri, Map<String,String>)? controllerFactory})` — default factory `VideoPlayerController.networkUrl(uri, httpHeaders: headers)`.
- Behaviour: Chewie with fullscreen allowed, playback speeds `[0.75, 1, 1.25, 1.5, 2]`; dispose both controllers; on init error show the error state with Retry. Lock to portrait outside full screen.

- [ ] **Step 1: Write the failing widget test** — with a `controllerFactory` that throws on `initialize()`, the screen shows the error state.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Device check** — `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1`, play a published video, seek forward (works because `/file` supports Range).
- [ ] **Step 6: Commit** — `git commit -m "Add video player to mobile"`

---

### Task 10: Interactive activities and concept maps

**Files:**
- Modify: `apps/mobile/pubspec.yaml` — `flutter pub add webview_flutter`
- Create: `.../presentation/viewers/interactive_screen.dart`, `concept_map_screen.dart`
- Create: `.../data/concept_map.dart`
- Test: `apps/mobile/test/features/study_material/concept_map_test.dart`

**Interfaces:**
- Produces:
  - `class ConceptMap { final List<ConceptNode> nodes; final List<ConceptEdge> edges; factory ConceptMap.fromJson(Map<String, dynamic>); }`
  - `Map<String, Offset> layoutConceptMap(ConceptMap map, {double levelGap = 140, double nodeGap = 120})` — root = the node with no incoming edges (first in list if several, or the first node if all have incoming); breadth-first levels; each level's nodes centred horizontally; nodes not reachable from the root go on a last level. Deterministic.
  - `InteractiveScreen({required String url, required String title, required List<String> allowedHosts})`
  - `ConceptMapScreen({required ConceptMap map, required String title})` — `InteractiveViewer(constrained: false)` + `CustomPaint` for edges + positioned node chips (localized labels via `vmLocalized`).
- Interactive behaviour: `WebViewController` with `JavaScriptMode.unrestricted`; `NavigationDelegate.onNavigationRequest` allows only `https` URLs whose host is in `allowedHosts` (the host of the starting URL is always allowed), everything else `NavigationDecision.prevent`. Show a progress bar while loading and the error state on `onWebResourceError` for the main frame.

- [ ] **Step 1: Write the failing tests**

```dart
test('layout puts the root on top and children one level down', () {
  final map = ConceptMap.fromJson({
    'nodes': [
      {'id': 'a', 'label': {'en': 'Force'}},
      {'id': 'b', 'label': {'en': 'Mass'}},
      {'id': 'c', 'label': {'en': 'Acceleration'}},
    ],
    'edges': [
      {'from': 'a', 'to': 'b'},
      {'from': 'a', 'to': 'c'},
    ],
  });
  final pos = layoutConceptMap(map);
  expect(pos['a']!.dy, lessThan(pos['b']!.dy));
  expect(pos['b']!.dy, pos['c']!.dy);
  expect(pos['b']!.dx, isNot(pos['c']!.dx));
});

test('unreachable nodes still get a position', () { /* node 'z' with no edges → pos['z'] != null, on the deepest level */ });
test('cycles do not loop forever', () { /* edges a→b, b→a → returns within the test, both positioned */ });
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS, `flutter analyze` clean.
- [ ] **Step 5: Commit** — `git commit -m "Add interactive activities and concept maps to mobile"`

---

### Task 11: Wire viewers into the chapter and material screens

**Files:**
- Create: `.../presentation/viewers/material_opener.dart`
- Modify: `lib/features/study_material/presentation/material_detail_screen.dart`
- Modify: `lib/features/learn/presentation/chapter_screen.dart` (`_isNote`, tab list, material tiles)
- Modify: `lib/core/config/app_router.dart` (no new top-level routes needed; viewers are pushed with `Navigator`/`context.push` from the opener)
- Modify: `docs/mobile-app.md`
- Test: `apps/mobile/test/features/study_material/material_opener_test.dart`

**Interfaces:**
- Consumes: everything from Tasks 7–10.
- Produces: `Future<void> openMaterial(BuildContext context, WidgetRef ref, {required String id, required String title})` — demo session → snackbar `s.t('Sign in to open files', 'ഫയലുകൾ തുറക്കാൻ സൈൻ ഇൻ ചെയ്യുക')`; fetch access; `PremiumRequiredException` → push `/premium`; otherwise push the viewer for the access type (`TextAccess` keeps the current in-screen note view).
- Produces: `IconData iconForKind(MaterialKind k)` and `String labelForKind(MaterialKind k, AppStrings s)` (en + ml for all seven kinds: Notes/നോട്ടുകൾ, PDF/പിഡിഎഫ്, Topic review/പാഠ സംഗ്രഹം, Image/ചിത്രം, Video/വീഡിയോ, Interactive/ഇന്ററാക്ടീവ്, Concept map/ആശയ ഭൂപടം).
- Chapter screen: tabs become **Notes · Videos · Resources · PYQ · Quiz**. Notes = `note` + `topicReview`; Videos = `video`; Resources = `pdf`, `image`, `interactive`, `conceptMap`, each tile with `iconForKind` + `labelForKind` (+ duration for video). Empty tabs keep the existing `VmComingSoon` pattern with new en + ml copy.
- Material detail screen: replace the "File attached" tile with an **Open** button that calls `openMaterial`; replace the raw `materialType` chip with `labelForKind`.

- [ ] **Step 1: Write the failing tests** — `labelForKind` returns non-empty en and ml for every kind; a widget test that the chapter screen, given demo-style materials of kinds video + pdf + note, shows them under Videos / Resources / Notes respectively (feed data through the existing repository override pattern used in `test/features/learn`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `flutter test && flutter analyze` → PASS / clean.
- [ ] **Step 5: Device check** — on the emulator against the dev API, open one material of each of the seven kinds from a chapter; premium material without premium opens the Premium screen; airplane mode shows the error state with Retry.
- [ ] **Step 6: Update `docs/mobile-app.md`** — remove the "Files can't be opened" gap, add the kinds → tab mapping and the viewers. Commit — `git commit -m "Open every material kind from chapters on mobile"`

---

### Task 12: Phase check

- [ ] Run from repo root: `npm run verify` → all API suites, both builds and admin tests pass.
- [ ] Run: `cd apps/mobile && flutter analyze && flutter test` → no issues, all tests pass.
- [ ] Update the roadmap's Phase 1 heading with "Done (2026-MM-DD)" and note anything deferred (thumbnails for videos, `LINK`/YouTube kind, presigned direct-to-S3 uploads for files over 100 MB).
