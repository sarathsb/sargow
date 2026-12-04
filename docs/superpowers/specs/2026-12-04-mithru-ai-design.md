# Mithru AI: design

4 Dec 2026. Status: **approved** 4 Dec 2026. Owner's condition: no cost at all, as many features as the free limits allow.

## Why

Mithru shows "coming soon" to real students. Give them help with doubts at no cost, without breaking the rules for users under 18.

## Approaches

| Option | Trade-off |
|---|---|
| A. Smart helper, no AI model | Free, no limit, cannot invent answers; only shows what you uploaded |
| **B. A, then AI chat on Cloudflare Workers AI (chosen)** | Explains doubts; small shared daily allowance, Malayalam quality untested |
| C. Gemini or Groq free tier | Their terms bar apps likely used by under-18s |

The owner chose B, built in two stages.

## Stage 1: smart helper (all students)

A box in Mithru plus four buttons. No AI model is called.

| Feature | Where it comes from |
|---|---|
| Ask a doubt (typed) | search of published notes and previous-year questions; results open the item |
| Practice questions | existing chapter quiz and PYQ |
| Summarise chapter | the chapter's "Topic review" file |
| Weak chapters | the Focus areas data and the Read then Practise sheet |
| Study plan | opens the existing planner |
| Speak the doubt | the phone's own speech recognition; the button is hidden where the phone has none |
| Photo of a printed English question | text is read on the phone, then searched; the photo is not uploaded. Malayalam print is not supported |
| Listen to an answer or note | the existing read-aloud |

Opened from a chapter, it already knows the chapter.

Needs server work: today's search matches **titles only** and has no question search.

## Stage 2: AI chat (behind a switch, off by default)

- The app calls our API; only the API calls Cloudflare. The key stays on the server.
- Answers in English or Malayalam, using the typed note text of the chapter, and showing which note was used. PDF-only chapters give the AI nothing to read in this stage.
- "Explain this", saved conversation history, thumbs up/down, report an answer.
- Every answer is marked as AI-made and possibly wrong.
- Rules in the system prompt: study topics only, age-suitable, no answers to a quiz or exam in progress.
- Children need parental consent (existing consent guard).
- No name, phone, email or school is sent to the model; message text is not written to logs.
- A repeated question about the same chapter, with no earlier conversation, is answered from a saved copy and uses no allowance. A reported answer is removed from the saved copies.
- "Simpler", "In Malayalam" and "Give an example" buttons under an answer (each counts as a question).
- Limits: 5 questions per student per day, and one app-wide daily cap that stops before the free allowance ends. Students then get the Stage 1 helper with a clear message.
- No paid plan is turned on, so there is no bill.

## Release checks for Stage 2 (switch stays off until all pass)

1. Cloudflare's main agreement allows use by under-18 students (**not read yet**).
2. About 30 real syllabus questions answered well enough in Malayalam and English, judged by the owner or a teacher.
3. The free allowance covers the expected daily users. Estimate: 150-450 answers a day for the whole app, not measured.
4. Privacy policy and Play data safety form mention the AI provider.

## Not doing now

AI photo solving, AI-written quizzes or notes, reading PDFs, premium quotas, admin screens beyond reading reports.

## No cost

Only free services and free on-device libraries. No paid Cloudflare plan and no card for it, so requests stop at the free allowance. Voice recognition on some phones sends audio to the phone maker's service; the Play data safety form must say so. The app gets bigger because of on-device photo reading (size not measured).

## Order and timing

Stage 1 first. The Play closed test (about 12 Dec) comes before either stage.

## Done when

API tests cover search visibility (published only; premium content stays locked), consent, both limits and the switch. App tests cover each button and the off state. `npm run test:api`, `npm run build:api`, `flutter analyze` and `flutter test` pass.

## What the owner supplies

Typed notes and "Topic review" files; a Cloudflare AI key entered only in the hosting panel; the 30 test questions.
