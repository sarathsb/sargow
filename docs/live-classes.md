# Online classes and teacher booking

Covers FR-LIV and FR-TCH. Code: `apps/api/src/modules/live-classes`, admin `features/live`, mobile `features/live` and the Classes tab.

## Flows

```mermaid
flowchart LR
  A[Teacher applies<br/>Me → Teach on Sargow] --> B{Admin review<br/>Online classes → Teachers}
  B -->|verify| C[Sets weekly hours,<br/>days off, session prices]
  B -->|ask for changes| A
  C --> D[Student finds teacher<br/>Classes → Teachers]
  D --> E[Picks a free slot]
  E -->|free| F[CONFIRMED]
  E -->|paid| G[HOLD 10 min + Razorpay order] -->|payment verified| F
  G -->|hold lapses| H[EXPIRED, slot released]
  F --> I[Join 10 min early → video room]
  I --> J[Session ends → COMPLETED or NO_SHOW] --> K[Student rates teacher]
```

Group classes (up to 10 seats) and webinars (up to 500) are scheduled by a verified teacher in the app or by an admin. Students enrol from Classes → Live classes; the same hold and payment rules apply.

## API

| Who | Method and path |
|---|---|
| Student | `GET /teachers`, `/teachers/:id`, `/teachers/:id/slots?offeringId=` |
| Student | `POST /bookings`, `GET /bookings/mine?scope=upcoming\|past`, `GET /bookings/:id`, `POST /bookings/:id/{checkout,cancel,review}` |
| Student | `GET /live-classes`, `/live-classes/:id`, `POST /live-classes/:id/enroll` |
| Student or host | `POST /live-sessions/:id/join` |
| Teacher | `GET/PUT /teacher/me`, `GET /teacher/me/summary`, `PUT /teacher/me/availability`, `POST/DELETE /teacher/me/time-off`, `POST/PATCH /teacher/me/offerings`, `GET/POST /teacher/me/sessions`, `POST /teacher/me/sessions/:id/cancel`, `POST /teacher/me/reviews/:id/reply` |
| Admin | `teacher.verify`: `GET /admin/teachers`, `POST /admin/teachers/:id/status` · `live.manage`: `GET/POST /admin/live-sessions`, `POST /admin/live-sessions/:id/cancel`, `GET /admin/live-bookings`, `POST /admin/live-bookings/:id/refund-processed` · `review.moderate`: `GET/PATCH /admin/teacher-reviews` |

## Rules (`live-rules.ts`)

- **Hours** are in IST. Slots step by session length plus the teacher's break, start at least 2 hours ahead, cover 14 days, skip days off, and respect the daily maximum.
- **No double booking:** the `live_sessions_no_host_overlap` exclusion constraint rejects two scheduled sessions for one host that overlap. The API turns it into a 409. Students also can't hold two classes at the same time.
- **Holds:** paid bookings hold the seat for 10 minutes. Lapsed holds are released before slots are listed or booked, and every 5 minutes by `LiveClassesService.housekeeping`. A payment that arrives after its hold was released is refunded, never double-booked.
- **Free trial:** at most one active trial per teacher, 30 minutes, free; one per student per teacher.
- **Cancellation:** students can cancel up to 2 hours before; ≥24 h refunds 100%, otherwise 50%. A teacher or admin cancelling refunds 100%. Suspending a teacher cancels their future sessions.
- **Refunds** are recorded as `refundStatus = PENDING`. An admin refunds in Razorpay and enters the reference on Classes & bookings → Refunds to process. Automatic Razorpay refunds are not built.
- **Joining** opens 10 minutes before the start and closes at the end. Each join is recorded in `live_attendance`; at the end, confirmed students who joined become COMPLETED, others NO_SHOW.
- **Reviews** need attendance and an ended session; the rating average uses visible reviews only. Students show by first name; teachers never see student contact details and students never see the teacher's.
- **Earnings** shown to teachers are 80% of completed paid bookings (`PLATFORM_COMMISSION_PERCENT`). There is no payout ledger yet.
- **Reminders:** an in-app notification one hour before. Confirmations and cancellations notify both sides.

## Configuration

- `LIVE_VIDEO_BASE_URL`: Jitsi server for rooms (`<base>/sargow-<roomId>`). Development falls back to `https://meet.jit.si`; production refuses to boot without it.
- `LIVE_CRON_ENABLED=false` stops the 5-minute housekeeping job.

- `LIVE_CLASSES_ENABLED=false`: classes are not launched. Student and teacher writes and admin scheduling answer 503, reads still work, and production boots without `LIVE_VIDEO_BASE_URL`. The app shows "Coming soon" unless built with `--dart-define=LIVE_CLASSES=true`.

## Not built yet

- In-app Razorpay checkout on mobile (dev servers offer a test payment instead), and automatic refunds and payouts (FR-TCH-09).
- Recording, in-class chat, polls and whiteboard (FR-LIV-04, FR-LIV-06), plus moderator controls in the room. Recording minors' classes needs a self-hosted Jitsi with Jibri and is required before launch.
- Teacher KYC, document upload and payout accounts (FR-TCH-02); rescheduling (FR-TCH-08); packages of sessions (FR-TCH-04); 24 h and 10 min reminders and calendar export (FR-LIV-02); in-app chat with teachers (FR-TCH-11).
