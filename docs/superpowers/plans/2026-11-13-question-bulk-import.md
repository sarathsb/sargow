# Question Bulk Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Content editors upload a CSV of MCQs for one exam, see every row checked before anything is saved, then import all valid rows as DRAFT questions in one go.

**Architecture:**
- The admin parses the CSV in the browser (no file upload, so no storage work) and posts JSON rows to `POST /admin/questions/import`.
- The API checks each row with a pure validator that reuses `questions.validation.ts`, and resolves subject and topic names against the exam's taxonomy.
- A dry run returns a per-row report. A real import writes nothing unless every row is valid, then creates all rows in one transaction.

**Tech Stack:** NestJS 11, Prisma 6, class-validator, Jest. React 19 + Vite admin. Vitest is new, admin-only, for the CSV parser.

**Spec:** `docs/PROJECT_REVIEW_AND_ROADMAP.md` §5 Phase 1 ("Bulk question import (CSV/Excel → DRAFT) in admin, with validation and a preview (reuse `questions.validation.ts`)") and §7 item 3. Domain doc: `docs/question-bank.md`.

## Global Constraints

- Imported questions are always `status: DRAFT`, `createdById` = the importing admin. Learners only ever see PUBLISHED.
- Permission is `question.create` (the same as the single create endpoint). Never hardcode role names.
- ValidationPipe is `whitelist + forbidNonWhitelisted`, so every accepted field must be in the DTO.
- Localized text is `{ "en": "...", "ml": "..." }`, and `en` is required (`requireLocalizedText`).
- At most 500 rows per request.
- All or nothing: no partial imports.
- Responses come through the `{ success, data, requestId }` envelope. The admin `api()` helper unwraps it.
- No new runtime dependency on the API.
- Strings shown to editors are plain English sentences that name the row and column, e.g. `Row 7: correct answer "E" is not one of the options A–D`.
- Update `docs/question-bank.md` and `CLAUDE.md` (test count) in the last task.

## CSV format (decided here)

Header row required. Matching is case-insensitive and ignores surrounding spaces. The order of columns doesn't matter. Unknown columns are an error, so typos get caught.

| Column | Required | Rule |
|---|---|---|
| `stem_en` | yes | Non-empty |
| `stem_ml` | no | |
| `option_a_en` … `option_h_en` | at least A and B | Options are taken in letter order, and a gap is an error (C empty but D filled) |
| `option_a_ml` … `option_h_ml` | no | Only allowed where the `_en` cell for that letter is filled |
| `correct` | yes | One letter for MCQ (`B`). For MULTIPLE_CORRECT, letters separated by commas or semicolons (`A;C`). It must be a filled option |
| `type` | no | `MCQ` (default), `MULTIPLE_CORRECT`, `TRUE_FALSE` |
| `difficulty` | no | `EASY`, `MEDIUM` (default), `HARD` |
| `subject` | no | The name of a subject under the chosen exam |
| `topic` | no | Needs `subject`. The name of a topic under that subject |
| `explanation_en`, `explanation_ml` | no | `_ml` needs `_en` |
| `year` | no | Integer 1950 to the current year |
| `source` | no | ≤ 255 characters |
| `tags` | no | Separated by `;` |
| `is_premium` | no | `yes`/`no`/`true`/`false`/`1`/`0`, default no |

A template file with two example rows (one English only, one with Malayalam) goes at `apps/admin/public/question-import-template.csv`.

## Review Focus

1. **Excel saving CSV in ANSI instead of UTF-8.** Malayalam turns into `�`. Any cell containing U+FFFD becomes a row error that tells the editor to "Save as CSV UTF-8". (Test in Task 3.)
2. **A UTF-8 BOM and Windows line endings** from Excel. The header must still match and no cell may end in `\r`. (Test in Task 3.)
3. **Quoted cells with commas, doubled quotes and line breaks** (normal in explanations). They must parse as one cell. (Test in Task 3.)
4. **Subject or topic names with different case, extra spaces, or a topic under the wrong subject.** Case and spaces are tolerated; a topic under the wrong subject is a row error naming both. (Test in Task 1.)
5. **The same question twice in one file** (a copy-paste slip). The second copy is a row error: `same question as row N`. Questions already in the database are not checked. (Test in Task 1.)

---

### Task 1: Row validator (pure)

**Files:**
- Create: `apps/api/src/modules/questions/questions.import.ts`
- Test: `apps/api/src/modules/questions/questions.import.spec.ts`

**Interfaces:**
- Consumes: `requireLocalizedText`, `validateMcqOptions`, `normalizeDifficulty`, `normalizeType` from `questions.validation.ts`. They throw `BadRequestException`; catch it and collect `.message`.
- Produces:
  ```ts
  export type ImportRow = Record<string, string>;            // header (lower-cased) -> cell
  export type TaxonomyIndex = {
    subjects: Map<string, { id: string; topics: Map<string, string> }>; // key = normalized name
  };
  export type ValidRow = {
    row: number; type: QuestionType; difficulty: QuestionDifficulty;
    stem: LocalizedText; explanation?: LocalizedText;
    options: QuestionOptionInput[];     // keys 'A'..'H', sortOrder 1..n
    subjectId?: string; topicId?: string;
    year?: number; source?: string; tags: string[]; isPremium: boolean;
  };
  export type RowResult = { row: number; ok: true; value: ValidRow } | { row: number; ok: false; errors: string[] };
  export const IMPORT_COLUMNS: readonly string[];            // every allowed header
  export const MAX_IMPORT_ROWS = 500;
  export function normalizeName(s: string): string;          // trim, collapse spaces, lower-case
  export function validateImportRows(rows: ImportRow[], taxonomy: TaxonomyIndex, now?: Date): RowResult[];
  ```
  `row` is 1-based and counts data rows (the header is not row 1), so it matches what the editor sees as "row 1" in the preview.

- [ ] **Step 1: Write failing tests** in `questions.import.spec.ts`:
  - `accepts a minimal MCQ`: `{stem_en:'Capital of Kerala?', option_a_en:'Kochi', option_b_en:'Thiruvananthapuram', correct:'b'}` gives `ok: true`, options `A`,`B` with `B.isCorrect`, type `MCQ`, difficulty `MEDIUM`, `tags: []`, `isPremium: false`.
  - `reports every problem in a row at once`: missing `stem_en` and `correct:'E'` gives two errors, one containing `stem_en` and one containing `"E" is not one of the options A–B`.
  - `rejects gaps in options`: `option_c_en` empty and `option_d_en` filled gives an error containing `option_c_en`.
  - `MCQ needs exactly one correct`: `correct:'A;B'` with type MCQ gives an error mentioning `MULTIPLE_CORRECT`.
  - `multiple correct`: type `MULTIPLE_CORRECT`, `correct:'A, C'` gives `ok`, with A and C correct.
  - `resolves taxonomy ignoring case and spaces`: subject `"  indian  POLITY "` and topic `"fundamental rights"` give the ids from the index.
  - `topic under wrong subject`: the error names both topic and subject.
  - `unknown subject`: the error lists the known subject names, at most 10.
  - `flags replacement characters`: `stem_ml:'à´�'` gives an error containing `Save as CSV UTF-8`.
  - `duplicate stem in file`: two rows with the same normalized `stem_en` and same options; row 2 gets an error `same question as row 1`.
  - `year range`: `1949` and next year are errors, `2024` is accepted.
  - `rejects more than 500 rows`: `validateImportRows` throws `BadRequestException` with `500`.

- [ ] **Step 2: Run** `cd apps/api && npx jest src/modules/questions/questions.import.spec.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `validateImportRows`** in `questions.import.ts`. Build each row's error list by wrapping each validation helper call in try/catch, so one bad cell doesn't hide the others. Duplicate check: key = `normalizeName(stem_en)` + `|` + the option `_en` texts normalized and joined.

- [ ] **Step 4: Run** the same command. Expected: PASS (12 tests).

- [ ] **Step 5: Commit**
  ```bash
  git add apps/api/src/modules/questions/questions.import.ts apps/api/src/modules/questions/questions.import.spec.ts
  git commit -m "Add CSV row validator for question import"
  ```

### Task 2: Import endpoint (dry run + all-or-nothing commit)

**Files:**
- Modify: `apps/api/src/modules/questions/dto/` (the file holding `CreateQuestionDto`). Add `ImportQuestionsDto`.
- Modify: `apps/api/src/modules/questions/questions.service.ts`. Add `importQuestions`.
- Modify: `apps/api/src/modules/questions/admin-questions.controller.ts`. Add the route **above** `@Get(':id')` routes so the static path wins.
- Test: `apps/api/src/modules/questions/questions.import-service.spec.ts`

**Interfaces:**
- Consumes: `validateImportRows`, `MAX_IMPORT_ROWS`, `normalizeName`, `TaxonomyIndex` (Task 1). Existing `syncTags(tx, questionId, tags)` and `audit.log` in `QuestionsService`.
- Produces:
  ```ts
  class ImportQuestionsDto {
    @IsUUID() examId: string;
    @IsOptional() @IsBoolean() dryRun?: boolean;        // default true
    @IsArray() @ArrayMaxSize(500) @IsObject({ each: true }) rows: Record<string, string>[];
  }
  type ImportReport = { total: number; valid: number; created: number; errors: Array<{ row: number; errors: string[] }> };
  QuestionsService.importQuestions(dto: ImportQuestionsDto, actorId: string): Promise<ImportReport>
  // POST /admin/questions/import  @RequirePermissions('question.create')
  ```
  Commit with errors: throw `BadRequestException({ message: 'Fix the rows below and try again', report })`. Check `AllExceptionsFilter` passes an object body through as `error.details`; if it doesn't, return `{ ...report, created: 0 }` with status 200 and say so in the docs. Write the decision into `docs/question-bank.md`.

- [ ] **Step 1: Write failing tests** with a mocked `PrismaService` (pattern: `live-support.spec.ts` `txWith`):
  - `dry run writes nothing`: 2 valid rows and `dryRun` undefined give `{ total: 2, valid: 2, created: 0, errors: [] }`, and `question.create` is not called.
  - `commit refuses when any row is bad`: `dryRun:false`, 1 valid row and 1 bad row throw `BadRequestException`, with no `$transaction` call.
  - `commit creates all rows as DRAFT in one transaction`: `dryRun:false` with 3 valid rows gives one `$transaction` call, 3 `question.create` calls, each `data.status === 'DRAFT'` and `createdById === actor`, `created: 3`, and one `audit.log` with action `QUESTIONS_IMPORTED`.
  - `unknown exam is 404`: `exam.findFirst` resolves null, giving `NotFoundException`.
  - `controller route needs question.create`: reflect `PERMISSIONS_KEY` on `AdminQuestionsController.prototype.import`.

- [ ] **Step 2: Run** `npx jest src/modules/questions/questions.import-service.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** Load the exam (deleted-at null) with its subjects and topics in one query and build the `TaxonomyIndex`. Pass the transaction `{ maxWait: 10000, timeout: 60000 }`, since 500 creates exceed the 5 s default.

- [ ] **Step 4: Run** `npm run test:api`. Expected: all suites pass.

- [ ] **Step 5: Live check.** With `npm run dev:api` running, log in as `admin@sargow.local` and POST 2 rows with `dryRun:true`, then `false`. Expected: `valid: 2` then `created: 2`, and `GET /admin/questions?status=DRAFT` lists them.

- [ ] **Step 6: Commit** `git commit -m "Add POST /admin/questions/import with dry run"`

### Task 3: CSV parser in admin (with Vitest)

**Files:**
- Create: `apps/admin/src/lib/csv.ts`
- Test: `apps/admin/src/lib/csv.test.ts`
- Modify: `apps/admin/package.json`. Add dev dependency `vitest` and script `"test": "vitest run"`.
- Modify: root `package.json`. Add script `"test:admin": "npm run test -w @sargow/admin"`, and append `&& npm run test:admin` to `verify`.

**Interfaces:**
- Produces:
  ```ts
  export function parseCsv(text: string): string[][];   // RFC 4180; strips BOM; \r\n, \n, \r; quoted "" escapes; newlines inside quotes
  export function csvToRows(table: string[][]): { headers: string[]; rows: Record<string, string>[] }; // lower-cased trimmed headers; drops fully empty lines; trims cells
  ```

- [ ] **Step 1: Write failing tests:**
  - `strips BOM and CRLF`: `'﻿stem_en,correct\r\nQ1,A\r\n'` gives headers `['stem_en','correct']`, rows `[{stem_en:'Q1',correct:'A'}]`.
  - `quoted comma, quote and newline`: `'a,b\n"x, ""y""\nz",2'` gives `[['a','b'],['x, "y"\nz','2']]`.
  - `keeps Malayalam intact`: `'stem_ml\nകേരളത്തിന്റെ തലസ്ഥാനം?'` round-trips exactly.
  - `drops blank lines and trailing empty row`.
  - `short row pads missing cells with ''`.

- [ ] **Step 2: Run** `npm run test:admin`. Expected: FAIL.
- [ ] **Step 3: Implement** a single-pass character state machine (no library).
- [ ] **Step 4: Run** `npm run test:admin`. Expected: PASS (5 tests).
- [ ] **Step 5: Commit** `git commit -m "Add CSV parser and Vitest to admin"`

### Task 4: Import page in admin

**Files:**
- Create: `apps/admin/src/features/questions/pages/QuestionImportPage.tsx`
- Create: `apps/admin/public/question-import-template.csv` (header from the CSV format table, plus 2 example rows)
- Modify: `apps/admin/src/features/questions/api.ts`. Add `importQuestions`.
- Modify: `apps/admin/src/App.tsx`. Add route `content/questions/import` **before** `content/questions/:id`.
- Modify: `apps/admin/src/features/questions/pages/QuestionListPage.tsx`. Add an "Import CSV" button next to "New question".

**Interfaces:**
- Consumes: `parseCsv`, `csvToRows` (Task 3); `listExams()` from `api.ts`; endpoint and `ImportReport` (Task 2).
- Produces: `importQuestions(payload: { examId: string; dryRun: boolean; rows: Record<string,string>[] }): Promise<ImportReport>`

Page flow, in this order and nothing more:
1. Pick an exam. Pick the file (`accept=".csv,text/csv"`). Link "Download template".
2. On file pick, parse it and immediately send a dry run. Show the summary "N rows · V ready · E need fixing".
3. Show a table of rows with errors only: row number, the first 60 characters of `stem_en`, and the errors as a list. If there are no errors, show "All rows are ready".
4. "Import N questions as drafts" is a primary button, enabled only when `errors.length === 0 && valid > 0`. On success, show a toast-style panel "N questions added as drafts" with a link to `/content/questions?status=DRAFT`.
5. A file over 500 data rows is blocked before any request, with the message "Split the file: at most 500 rows per import".
6. A network error shows the error state from the shared stylesheet (`.error`), never mock data.

- [ ] **Step 1: Build the page and route.** Use the existing classes: `page-hero`, `panel`, `field`, `btn`, `data-table`, `badge-*`, `empty-state`.
- [ ] **Step 2: Run** `npm run build:admin && npm run lint -w @sargow/admin`. Expected: build passes, no new lint errors.
- [ ] **Step 3: Browser check** (preview `admin` + `api` in `.claude/launch.json`):
  - Upload the template. Expected: "2 rows · 2 ready", then Import gives "2 questions added as drafts".
  - Upload a file with one bad `correct`. Expected: the Import button is disabled and the row's error is shown.
  - At 375 px wide. Expected: no sideways scroll.
- [ ] **Step 4: Commit** `git commit -m "Add CSV question import page to admin"`

### Task 5: Docs

**Files:**
- Modify: `docs/question-bank.md`. Add an "Import from CSV" section with the column table, the 500-row limit, all-or-nothing behaviour, the UTF-8 note and the endpoint.
- Modify: `CLAUDE.md`. Update the test counts after `npm run verify`, and add `npm run test:admin` to Commands.

- [ ] **Step 1: Run** `npm run verify`. Expected: API tests pass with the new count, the API and admin build, and admin tests pass.
- [ ] **Step 2: Update both docs** with the real numbers from Step 1.
- [ ] **Step 3: Commit** `git commit -m "Document CSV question import"`
