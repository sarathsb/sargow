# Study materials

Platform-wide learning resources attached to the content tree (exam → subject → topic). Institute materials are a separate model (`LearningMaterial`, `modules/lms`).

## Kinds

`StudyMaterial.kind` decides what an admin must attach and how the app opens it.

| Kind | Needs | App opens it as |
|---|---|---|
| `NOTE` | body text (`{ en, ml }`) on the latest version | text in the material screen |
| `PDF` | a PDF file | PDF viewer, with download and share |
| `TOPIC_REVIEW` | a PDF file | PDF viewer, with download and share |
| `FORMULA_SHEET` | a PDF file | PDF viewer, with download and share |
| `QUESTION_PAPER` | a PDF file, `examId`, `paperType` (`PREVIOUS` or `MODEL`) and `paperYear`; `subjectId` optional | PDF viewer, with download and share; listed under Exam papers |
| `IMAGE` | a PNG, JPEG or WebP | zoomable image |
| `VIDEO` | an MP4 file (`durationSec` optional) | video player |
| `INTERACTIVE` | an `https` link on an allowed site | in-app web view locked to allowed sites |
| `CONCEPT_MAP` | map JSON, or an image | drawn map, or zoomable image |

A question paper covers many chapters, so its `topicId` is always cleared. Changing it to another kind clears `paperType` and `paperYear`.

Rules live in `modules/study-materials/material-validation.ts`. Concept map JSON:
`{ "nodes": [{ "id": "a", "label": { "en": "Force" } }], "edges": [{ "from": "a", "to": "b" }] }`, 1–80 nodes, up to 200 edges, unique ids, no self-loops.

The old free-text `materialType` is still written (it mirrors `kind` for new rows) so older app builds keep working. Migration `20261115090000_material_kinds` filled `kind` from it.

## Admin

- `POST /admin/media` (multipart `file`, permission `content.create`): platform-wide file, no organization. PDF, PNG, JPEG, WebP, MP4 only (no SVG), up to 100 MB, 10 uploads a minute.
- With `STORAGE_DRIVER=s3` the bucket is private. Platform images get a permanent `url` (`GET /media/images/:id`, public, needs `PUBLIC_API_URL`) that redirects to a signed link, unless a study material uses them. Admin previews and other files get signed links valid for 1 hour.
- `POST /admin/study-materials` / `PATCH /admin/study-materials/:id`: send `kind` and what that kind needs. Sending a new `mediaId` or `body` on PATCH creates the next version. Content is re-checked whenever a content field changes.
- Admin page: Content → Study materials (`apps/admin/src/features/content/pages/MaterialsPage.tsx`).

## Learners

Both routes need sign-in, and both check every time that the material is published and, if premium, that the user has premium (403 otherwise). Unpublished, archived or deleted → 404.

- `GET /study-materials/:id/access` returns one of:
  - `{ delivery: "file", url, requiresAuth, mimeType, expiresAt, fileName }`
  - `{ delivery: "embed", url }` (interactive)
  - `{ delivery: "map", conceptMap }`
  - `{ delivery: "text", body }`
- `GET /study-materials/:id/file` streams the file.

With `STORAGE_DRIVER=local` (dev), `url` is `/study-materials/:id/file`, relative to the API base, and the app sends its Bearer token (`requiresAuth: true`). The route supports HTTP Range requests, so videos can seek. With `STORAGE_DRIVER=s3`, `url` is a signed URL valid for 15 minutes and the app must **not** send the token.

### Premium PDF watermark (FR-CNT-02)

A premium material whose file is a PDF is never handed out as a storage link. `access` returns `url: /study-materials/:id/file` with `requiresAuth: true` on every driver, and that route stamps the file for the caller (`study-materials/pdf-watermark.ts`, `pdf-lib`): a faint diagonal line across each page and a small one at the foot, reading `Sargow - <first 8 characters of the user id> - <date>`. No name, email or phone. The stamped copy is sent whole with `Cache-Control: private, no-store` (no Range support), so the app downloads it again each time.

It fails closed: if the PDF is over 40 MB, encrypted or unreadable, or storage can't be read, the route answers 503 and logs the object key; it never falls back to the unstamped file. Free PDFs and other premium kinds (images, video) are unchanged. Cost: each open loads the PDF into memory on the API; watch memory if premium PDFs get large.

### Offline PDFs

The app can keep a PDF from `access` on the phone (Downloads, max 20). A premium PDF is saved as the stamped copy and deleted from the phone after 30 days; nothing new is needed on the API. See `docs/mobile-app.md` → Offline downloads.

The learner web panel's **Save PDF offline** action keeps an account-scoped copy in the browser for up to 30 days. Stamped premium PDFs use the authenticated file response. Saving free PDFs delivered from S3 or Spaces requires the storage bucket to allow a cross-origin `GET` from the learner panel.

## Config

- `INTERACTIVE_ALLOWED_HOSTS`: comma-separated hosts for interactive activities. Default `www.geogebra.org,phet.colorado.edu`. Checked when saving and again when serving, so removing a host hides its activities right away.
