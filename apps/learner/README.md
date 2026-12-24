# Sargow study space

The learner web panel uses the same Sargow API and account as the Flutter app. Its signed-out preview uses sample data and keeps changes in the current tab. Signing in starts a separate API-backed session.

## Run locally

Run these commands from the monorepo root. Start the API and learner servers in separate terminals.

```sh
npm install
npm run dev:api
npm run dev:learner
```

Open `http://localhost:5175`. Vite forwards `/api/v1` to `http://localhost:3000`. For a different local backend port, set `SARGOW_API_TARGET` in `apps/learner/.env.local` and restart Vite.

## Build for hosting

Set `VITE_API_BASE_URL` in `apps/learner/.env.local` to the HTTPS API base including `/api/v1`. Add the learner site's origin to the API's `CORS_ORIGINS`. For same-origin hosting that forwards API traffic separately, set `VITE_API_BASE_URL=/api/v1`. A build without this variable serves the preview.

```sh
npm run build:learner
```

Run the unit tests with `npm test -w @sargow/learner`.

Serve `apps/learner/dist` as a static site over HTTPS. Hash routes let learners reload a chapter or results link on static hosts. The optional Vite preview server runs on port 4175.

Live classes and tutoring show "Coming soon" to signed-in learners until the site is built with `VITE_LIVE_CLASSES=true`, the same as the app's `LIVE_CLASSES` define. The API has its own switch, `LIVE_CLASSES_ENABLED`.

For Google sign-in, set `VITE_GOOGLE_CLIENT_ID` to the web OAuth client ID. Authorize the learner site's origin for that client and add the same ID to `GOOGLE_CLIENT_IDS` on the API. For a reverse proxy, forward WebSocket upgrades to `/api/v1/realtime` for live inbox updates.

## Web coverage

- Sign in with a password, email code, or configured Google account. Reset a password, choose a preset avatar, manage signed-in devices, and request or cancel account deletion.
- Browse the groups set in the admin panel, in its order, with "Coming soon" on the ones that have nothing published. Nothing about groups or classes is listed in this app.
- Browse courses, chapters, and materials. Have text notes read aloud by a voice on the device. Take a guest daily quiz, answer choice and typed questions, get instant feedback where offered, self-mark written answers, and review or report questions.
- Open Exam prep for past papers, most-asked topics, practice and rankings, formula sheets, and marks targets. Review spaced revision cards, retry mistakes, follow exam or scholarship notices, and look up English words, historical events, compounds, books, and science pictures.
- Build a study plan, review it by week or chapter, export it to a calendar, and work through an exam-day checklist. Use Study Coach for focus recommendations and Ask Mithru to find published content for a doubt.
- Save eligible quizzes and PDFs in the browser. Complete a saved quiz offline, then sync the attempt and get marks when reconnected. Offline reloading of the panel requires an HTTPS deployment or localhost.
- View study time, progress, badges, and leaderboards. Save bookmarks, read the study feed, check the live inbox, configure push preferences and quiet hours, and send support requests.
- Join the weekly league, battle a friend on the same 10 questions, earn certificates with a QR code, and invite friends for Premium days.
- See the fact of the day and count down to exams. Use the periodic table, formula finder, unit converter, percentage and age calculators, mental maths drill, and word of the day.
- Play the app's six games for up to 15 minutes a day. The Daily Brain Knot is the same puzzle as in the app. Countdown dates, game progress and play time stay in the browser.
- Choose a Study Partner, see streak shields, manage a Study Promise, visit the Memory Garden and Study Room, and open a private Daily Diary with a tab-local PIN.
- Set Sargow Care preferences for warm tint, larger text and eye breaks. These settings are saved in the browser.
- Review and accept family links. Linked parents can view study activity, manage consent and use the privacy dashboard to export or erase learning data.
- Parents can add profiles for children aged 2 to 10, open one, and return with a parent PIN. Family, account, device and teaching pages stay closed while a child's profile is open. Parents can also turn the Sunday report email on or off.
- Use your institute's exams, written assignments, class materials, timetable, attendance, inbox, fees, and receipts. Teacher Today supports quick quizzes and creating, publishing, and marking written homework.
- Browse classes and tutors, manage bookings and join classes. Pay for bookings, fees and Premium using the same backend checkout and verification as the app. Teacher Studio supports tutoring applications, availability, time off, prices and live session management.

Live checkout loads the official Razorpay Checkout script on demand and requires Razorpay configuration on the API. Development orders marked as test orders use the existing backend test payment flow. The backend remains responsible for payment and consent checks.

Institute assignment submissions accept text. Ask Mithru uses the backend doubt search to return existing study material and explanations.

If signed files are hosted on a separate storage origin, that origin must allow CORS downloads from the learner site. Institute attachments use the `X-Organization-Id` request header.

While the API is in maintenance mode a message covers the page. Unsent work stays in place underneath.

App-only for now: ads, asking Mithru by voice or photo, highlights and jottings on notes, and result celebrations. The interface is in English; content follows the learner's language.
