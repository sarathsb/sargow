# Study gaps: design

4 Dec 2026. Status: **waiting for approval**.

## Why

Students should get back to their work and fix weak chapters with fewer taps. Basic versions exist; this fills the gaps. Launch is 1 January 2027, so the change stays small.

## What exists

- Home "Continue learning" reopens the last **chapter**, remembered on the phone (`lastChapterProvider`).
- Home "Focus areas" lists weak chapters; a tap opens the chapter.
- Chapter screen has Notes, Videos, Resources, PYQ and Quiz tabs. `TOPIC_REVIEW` (a staff-uploaded PDF) is one material kind among them.
- The mistake book already repeats wrong answers.

## Approaches

| Option | What it takes | Trade-off |
|---|---|---|
| **A. App only (proposed)** | no server or database change | Resume stays on one phone; the fix flow uses the whole chapter quiz, not 5 picked questions |
| B. App and server | new "last activity" table and a 5-question practice endpoint | Syncs across phones and gives short practice; migration and scoring work close to launch |
| C. Flashcards too | content, admin screen, database | Rejected by the owner for now |

## Design (option A)

**1. Resume the exact item**
- Remember the last thing opened: a chapter, a note or material, or a quiz that was started and not submitted.
- The home card shows its name and what it is, and one tap opens it.
- A submitted quiz is not offered again; the card falls back to its chapter.
- An item that no longer opens shows the normal error screen, and Back returns home.
- It opens the item, not a page number or scroll position inside it.
- Signing out forgets it, so a shared phone does not show another student's work.

**2. Fix a weak chapter**
- Tapping a Focus area opens a short two-step sheet: **1. Read** (the chapter's revision sheet, or else its first note) and **2. Practise** (the chapter quiz).
- A missing step is left out. With neither, the tap opens the chapter as today.
- Premium items keep their current lock.
- A "Open full chapter" link is always there.

**3. Revision sheet**
- When a chapter has a `TOPIC_REVIEW` material, the chapter screen shows a "Quick revision" button above the tabs that opens it. Without one, nothing changes.

All new text in English and Malayalam. Demo mode is unchanged.

## Not doing

Cross-phone sync, page-level resume, new quiz picking, flashcards, admin or API changes.

## Done when

Widget tests cover each rule above, `flutter analyze` and `flutter test` pass, and the three flows are tried on a device or emulator against a local API.

## What the owner supplies

Revision PDFs uploaded as "Topic review". Without them, part 3 shows nothing.

## Caution

The home and chapter screens have uncommitted changes. Commit those first so this work can be reviewed and undone on its own.
