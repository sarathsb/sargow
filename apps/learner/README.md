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

Serve `apps/learner/dist` as a static site over HTTPS. Hash routes let learners reload a chapter or results link on static hosts. The optional Vite preview server runs on port 4175.

## Web coverage

- Sign in or register, browse published courses and read chapters and materials, take daily quizzes and mock tests, and review submitted attempts.
- View study time and progress, edit the study planner, search content, save bookmarks, read the study feed, and check notifications.
- Choose a Study Partner, see streak shields, manage a Study Promise, and open a private Daily Diary with a tab-local PIN.
- Set Sargow Care preferences for warm tint, larger text and eye breaks. These settings are saved in the browser.
- Review and accept family links. Linked parents can view study activity, manage consent and use the privacy dashboard to export or erase learning data.
- Use your institute's exams, written assignments, timetable, attendance, inbox, fees and receipts. Teacher Today shows assigned batches, student progress, reminders and quick quiz creation.
- Browse classes and tutors, manage bookings and join classes. Pay for bookings, fees and Premium using the same backend checkout and verification as the app. Teacher Studio supports tutoring applications, availability, time off, prices and live session management.

Live checkout loads the official Razorpay Checkout script on demand and requires Razorpay configuration on the API. Development orders marked as test orders use the existing backend test payment flow. The backend remains responsible for payment and consent checks.

Assignment file uploads are outside the web panel. Mithru AI has no live learner API yet.
