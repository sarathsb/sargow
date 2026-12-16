# Editable groups, and separate Classes and Exams tabs

Approved in chat on 2026-12-16.

## Intent
Staff create groups (like Kindergarten or Lower Primary) without a code change, and manage school classes apart from
exams. The reason (our reading): the single Classes & exams screen is confusing.

## Goals
- Add, rename, reorder and hide groups in the admin panel (English and Malayalam name, caption, colour, tab).
- Content menu tabs: Classes, Exams, Study materials, Groups.
- The mobile app shows new groups without another app update (after the one that adds this).

## Non-goals
- No change to class/exam -> subject -> chapter, to materials, or to learner flows.
- `apps/learner` (uncommitted user work) is not touched. It keeps the 10 built-in groups until updated.
- Exam prep keeps reading COMPETITIVE, HSS and VHSE by code.

## Approaches
1. **Groups table (chosen).** `Exam.level` becomes a code that points at a row. One source of truth, fully editable.
2. Keep the enum and add a table for custom groups only: two sources of truth, every filter handles both.
3. Keep the enum and only allow renaming: does not let staff add groups.

## Design
**Data.** New `education_groups`: `code` (unique, upper snake, never changes), `name` JSON {en, ml}, `caption`,
`color` (a preset key), `tab` (`CLASSES` | `EXAMS`), `sortOrder`, `isActive`, `isSystem`. Seeded by the migration with
the 10 current values as system rows; COMPETITIVE and SKILL are on EXAMS, the rest on CLASSES. `exams.level` and
`teacher_profiles.levels` turn from the `EducationLevel` enum into text with the same values; the enum is dropped.

**API.**
- `GET /exams/levels` (public): active groups that have published content, keeping `level` and `count` and adding
  `name`, `caption`, `color`, `sortOrder`.
- `GET /exams/groups` (public): all active groups, for pickers (teacher studio).
- `/admin/taxonomy/groups`: list, create, update, order, delete. Reading needs `question.read`, writing
  `question.update`; writes are audit-logged.
- Delete is allowed only for a non-system group that no class/exam (including deleted ones) and no teacher uses.
- Places that validated the enum (exams, taxonomy, live classes, campaign segments) check the code against the table.

**Admin.** `/content/classes` and `/content/exams` are the same three-column screen filtered by tab. `/content/groups`
is a list with add, edit, reorder and hide. Campaign segment level picker reads the groups from the API.

**Hidden group.** It and its classes are not listed to learners. Content is not deleted or unpublished.

**Mobile.** Group list, names and colours come from the API. The built-in 10 stay as the fallback when offline and in
demo mode. Unknown colour keys use the default tint.

**Old app builds** show only the 10 built-in groups; nothing breaks for them.
