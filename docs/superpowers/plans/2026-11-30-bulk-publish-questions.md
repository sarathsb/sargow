# Bulk Publish Questions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin selects up to 100 questions in the question bank and publishes them in one action.

**Architecture:** One new endpoint loops over the ids and reuses the existing `submitForReview` → `approve` → `publish` methods, so rules and audit logs stay the same. The question list passes `bulkActions` to the shared `DataTable`, as `UsersPage` does.

**Tech Stack:** NestJS 11, class-validator, Jest; React 19, TanStack Query, sonner.

**Spec:** https://claude.ai/artifact/No7YzGK6sRHs1LwhCk8AY7 ("How to load it": add bulk publish).

## Global Constraints

- Max 100 ids per call (the list's largest page).
- All three permissions required: `question.update`, `question.approve`, `question.publish`.
- Publishing rules unchanged (`assertPublishable`, English explanation required).
- No schema change. No commit or push unless the user asks.

## Review Focus

- A question that can't be published (no English explanation) must stay in its current status, not stop halfway at Review or Approved.
- One bad question must not stop the others.
- Already published or retired questions in the selection are reported, not republished.
- Duplicate ids publish once.
- A deleted or unknown id is reported as a failure, not a 404 for the whole batch.

---

### Task 1: API `POST /admin/questions/bulk-publish`

**Files:**
- Modify: `apps/api/src/modules/questions/dto/question.dto.ts`, `questions.service.ts`, `admin-questions.controller.ts`
- Create: `apps/api/src/modules/questions/questions.bulk-publish.spec.ts`
- Modify: `docs/question-bank.md` (add the endpoint under Admin APIs)

**Interfaces:**
- Produces: `class BulkPublishQuestionsDto { ids: string[] }` (`@IsArray @ArrayMinSize(1) @ArrayMaxSize(100) @IsUUID('4', { each: true })`).
- Produces: `QuestionsService.bulkPublish(ids: string[], actorId: string): Promise<{ published: number; failed: Array<{ id: string; message: string }> }>`.

- [ ] **Step 1: Write failing tests.** Build the service as in `questions.import-service.spec.ts`, with a fake `prisma.question.findFirst`/`update` over an in-memory map so status changes carry between steps.
  - `publishes DRAFT, REVIEW and APPROVED questions` → `{ published: 3, failed: [] }`, all `PUBLISHED`.
  - `leaves an unpublishable question untouched` → draft without `explanation.en` stays `DRAFT`; `prisma.question.update` never called for it; `failed[0].message` contains `explanation`.
  - `keeps going after a failure` → [bad, good] gives `published: 1`, one failure.
  - `reports published, retired and unknown ids` → three failures, `published: 0`, no throw.
  - `publishes a repeated id once` → `[a, a]` gives `published: 1`.
  - `needs all three permissions` → `Reflector` reads `PERMISSIONS_KEY` on `AdminQuestionsController.prototype.bulkPublish` equal to `['question.update', 'question.approve', 'question.publish']`.
- [ ] **Step 2:** `npm run test:api -- questions.bulk-publish` → FAIL (`bulkPublish` not defined).
- [ ] **Step 3: Implement.** Per unique id, inside `try/catch`: load with `getById`; reject `PUBLISHED`/`RETIRED`; call `assertPublishable` **before** any transition; then run only the remaining transitions; collect `error.message`. Sequential, not `Promise.all`. Controller route `@Post('bulk-publish')`.
- [ ] **Step 4:** same command → PASS.

### Task 2: Admin question list selection

**Files:**
- Modify: `apps/admin/src/features/questions/api.ts`, `pages/QuestionListPage.tsx`

**Interfaces:**
- Consumes: Task 1 endpoint.
- Produces: `bulkPublishQuestions(ids: string[]): Promise<{ published: number; failed: Array<{ id: string; message: string }> }>`.

- [ ] **Step 1:** Add the API function.
- [ ] **Step 2:** Pass `bulkActions` to `DataTable` only when the user has all three permissions (check each with `usePermission`). Button "Publish", then `ConfirmDialog`: "Publish N questions? Learners will see them at once."
- [ ] **Step 3:** On success: toast "N published"; if failures, toast "M not published: <first message>"; clear selection; invalidate `['admin', 'questions']`.
- [ ] **Step 4:** `npm run build:admin` and `npm run test:admin` → pass.
- [ ] **Step 5:** Check in the browser against the local API: import two draft rows, one without explanation, select both, publish: one published, one stays draft with the message.

### Task 3: Verify

- [ ] `npm run verify` → all pass.

## After this plan

Content (class list, question CSVs, notes, quiz and mock lists, loading guide) is separate work. The online test server needs this change pushed and redeployed (API on Render, admin via wrangler) before use.
