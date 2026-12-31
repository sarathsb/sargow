# Tester content: loading guide

Content to enter in the admin panel before giving the app to testers. All of it is original and written by AI. **Have a teacher check it, especially the Malayalam.** The questions are practice questions, not previous-year papers.

## What is here

| Pack | Chapters | Notes | Questions | Status |
| --- | --- | --- | --- | --- |
| [Kerala PSC LDC, new chapters](psc-ldc/) | 10 | 10 (English + Malayalam) | 100 | Ready to load |
| Kerala PSC LDC, existing chapters (about 70 more questions) | 10 | already seeded | 0 | Not written |
| [SSLC Physics, chapters 1 to 5](sslc-physics/) | 5 | 5 (English + Malayalam) | 50 | Ready to load |
| SSLC Physics, chapters 6 and 7 | 2 | 0 | 0 | Not written |
| [SSLC Chemistry, 5 chapters](sslc-chemistry/) | 5 | 5 (English + Malayalam) | 50 | Ready to load |
| [SSLC Biology, 5 chapters](sslc-biology/) | 5 | 5 (English + Malayalam) | 50 | Ready to load |
| [SSLC Mathematics, 5 chapters](sslc-maths/) | 5 | 5 (English + Malayalam) | 50 | Ready to load |
| [SSLC Social Science, 5 chapters](sslc-social-science/) | 5 | 5 (English + Malayalam) | 50 | Ready to load |
| SSLC English | 0 | 0 | 0 | Not written |
| Mock tests list, daily quizzes, blogs, news, current affairs and GK, online classes | | | 0 | Not written |

Chapter titles for all five subjects come from the contents pages of the SCERT Kerala Standard X textbooks, English medium, [Part 1](https://scert.kerala.gov.in/class-x/) and [Part 2](https://scert.kerala.gov.in/10thp2/) (read 30 November 2026). Each pack covers the first chapters only; the rest of each book is not written. Social Science uses chapters 1 and 2 of book I and 1, 4 and 5 of book II.

## Quickest way: the loader

One command adds everything in the ready packs and **publishes** it: subjects, chapters, notes, questions, one quiz per chapter and two mock tests per exam, into Kerala PSC LDC and into **both** Class 10 mediums.

```powershell
node docs/tester-content/load.js --api https://sargow-api.onrender.com/api/v1
```

- It asks for your admin email and password, then for `yes`.
- Expect several minutes: the server limits requests per minute, so the loader waits when told to.
- Safe to run again. Finished items are skipped, so run it again if it stops.
- Mock tests are built from the same questions as the chapter quizzes (LDC: 2 × 50 questions, 45 minutes, 0.33 negative mark; each Class 10 medium: 2 × 25 questions, 30 minutes).
- Both mediums get the same bilingual content.

To compare a server with the packs afterwards (question text, options, answer keys, explanations; changes nothing):

```powershell
node docs/tester-content/check.js --api https://api.sargow.in/api/v1
```

The sections below are the same work by hand.

## Before you start

1. The online server must have this repo's seed data (see `infra/DEPLOY.md`), so that Kerala PSC → LDC exists.
2. The server and admin panel must be redeployed with **bulk publish**. Without it, each question is published one at a time.

## Load the PSC LDC pack

### 1. Chapters

Under **Content → Classes & exams**, open Competitive exams → LDC. The subjects General Knowledge, English and Malayalam are hidden (Draft) after seeding: set each one **Live**. Then add these chapters, with the English names exactly as written, and keep them Live.

| Subject | Chapter (English) | Chapter (Malayalam) |
| --- | --- | --- |
| General Knowledge | National Symbols of India | ഇന്ത്യയുടെ ദേശീയ ചിഹ്നങ്ങൾ |
| General Knowledge | Important Days | പ്രധാന ദിനങ്ങൾ |
| English | Tenses | ടെൻസ് |
| English | Articles and Prepositions | ആർട്ടിക്കിൾസ്, പ്രിപ്പോസിഷൻസ് |
| Malayalam | Opposites and Synonyms | വിപരീതപദവും പര്യായപദവും |
| Malayalam | Gender and Number | ലിംഗവും വചനവും |
| Simple Arithmetic and Mental Ability | Ratio and Proportion | അംശബന്ധവും അനുപാതവും |
| Simple Arithmetic and Mental Ability | Average | ശരാശരി |
| General Science | Human Diseases | മനുഷ്യരോഗങ്ങൾ |
| Geography | Rivers of India | ഇന്ത്യയിലെ നദികൾ |

### 2. Notes

Under **Content → Study materials**, create one **Note** per chapter. Copy the title, English text and Malayalam text from [psc-ldc/notes.md](psc-ldc/notes.md), then publish it. Check that tables display properly on the first note before pasting the rest.

### 3. Questions

1. **Content → Question bank → Import**. Pick the exam LDC.
2. Upload [psc-ldc/questions.csv](psc-ldc/questions.csv) directly. Do not open and re-save it in Excel, which can damage the Malayalam.
3. Run the check. Expect 100 valid rows and no errors, then import.
4. Back in the question list, set **Status: draft** and **Rows: 100**. Select all, then **Publish**.

The Draft filter also shows any other drafts already on the server, so look before selecting all.

### 4. Chapter quizzes

Under **Assessments → Quizzes**, create one quiz per chapter with that chapter's 10 questions. Suggested title: "<chapter>: practice quiz". Suggested time: 10 minutes. Publish each.

## Load the SSLC Physics pack

SSLC is not in the seed data, so the class is created by hand.

1. **Content → Classes & exams**, under High School: add the class **Class 10 (SSLC)**, Malayalam name **പത്താം ക്ലാസ് (എസ്.എസ്.എൽ.സി)**. Add the subject **Physics** (ഭൗതികശാസ്ത്രം). Set both **Live**.
2. Add these chapters, in this order, English names exactly as written, and keep them Live.

| Chapter (English) | Chapter (Malayalam) |
| --- | --- |
| Sound Waves | ശബ്ദതരംഗങ്ങൾ |
| Lenses | ലെൻസുകൾ |
| The World of Colours and Vision | വർണ്ണങ്ങളുടെയും കാഴ്ചയുടെയും ലോകം |
| Magnetic Effect of Electric Current | വൈദ്യുതപ്രവാഹത്തിന്റെ കാന്തികഫലം |
| Electric Energy: Consumption and Conservation | വൈദ്യുതോർജ്ജം: ഉപഭോഗവും സംരക്ഷണവും |

The Malayalam names are our translation, not taken from the Malayalam-medium textbook.

3. Notes, questions and quizzes: follow steps 2 to 4 above, with [sslc-physics/notes.md](sslc-physics/notes.md) and [sslc-physics/questions.csv](sslc-physics/questions.csv), choosing the exam **Class 10 (SSLC)**. Expect 50 valid rows.

## Load the other SSLC subjects

Under the same class, add each subject and its chapters (English names exactly as written), set them **Live**, then follow steps 2 to 4 with that pack's `notes.md` and `questions.csv`. Import one CSV at a time: 50 valid rows each. The Malayalam names are our translation.

| Subject (Malayalam) | Chapter (English) | Chapter (Malayalam) |
| --- | --- | --- |
| Chemistry (രസതന്ത്രം) | Nomenclature of Organic Compounds and Isomerism | ഓർഗാനിക് സംയുക്തങ്ങളുടെ നാമകരണവും ഐസോമെറിസവും |
| Chemistry (രസതന്ത്രം) | Chemical Reactions of Organic Compounds | ഓർഗാനിക് സംയുക്തങ്ങളുടെ രാസപ്രവർത്തനങ്ങൾ |
| Chemistry (രസതന്ത്രം) | Periodic Table and Electron Configuration | പീരിയോഡിക് ടേബിളും ഇലക്ട്രോൺ വിന്യാസവും |
| Chemistry (രസതന്ത്രം) | Gas Laws and Mole Concept | വാതകനിയമങ്ങളും മോൾ സങ്കല്പനവും |
| Chemistry (രസതന്ത്രം) | Electrochemistry | വൈദ്യുതരസതന്ത്രം |
| Biology (ജീവശാസ്ത്രം) | Genetics of Life | ജീവന്റെ ജനിതകം |
| Biology (ജീവശാസ്ത്രം) | Paths of Evolution | പരിണാമത്തിന്റെ വഴികൾ |
| Biology (ജീവശാസ്ത്രം) | Behind Sensations | സംവേദനങ്ങൾക്ക് പിന്നിൽ |
| Biology (ജീവശാസ്ത്രം) | Chemoreception in Organisms | ജീവികളിലെ രാസസംവേദനം |
| Biology (ജീവശാസ്ത്രം) | Immunity and Healthcare | പ്രതിരോധവും ആരോഗ്യസംരക്ഷണവും |
| Mathematics (ഗണിതം) | Arithmetic Sequences | സമാന്തരശ്രേണികൾ |
| Mathematics (ഗണിതം) | Circles and Angles | വൃത്തങ്ങളും കോണുകളും |
| Mathematics (ഗണിതം) | Arithmetic Sequences and Algebra | സമാന്തരശ്രേണികളും ബീജഗണിതവും |
| Mathematics (ഗണിതം) | Mathematics of Chance | സാധ്യതകളുടെ ഗണിതം |
| Mathematics (ഗണിതം) | Second Degree Equations | രണ്ടാംകൃതി സമവാക്യങ്ങൾ |
| Social Science (സാമൂഹ്യശാസ്ത്രം) | Humanism | മാനവികത |
| Social Science (സാമൂഹ്യശാസ്ത്രം) | Liberty Equality Fraternity | സ്വാതന്ത്ര്യം, സമത്വം, സാഹോദര്യം |
| Social Science (സാമൂഹ്യശാസ്ത്രം) | Weather and Climate | ദിനാന്തരീക്ഷസ്ഥിതിയും കാലാവസ്ഥയും |
| Social Science (സാമൂഹ്യശാസ്ത്രം) | Consumer Rights and Protection | ഉപഭോക്താവ്: അവകാശങ്ങളും സംരക്ഷണവും |
| Social Science (സാമൂഹ്യശാസ്ത്രം) | Money and Economy | പണവും സമ്പദ്‌വ്യവസ്ഥയും |

SSLC students are under 18: tester accounts need the parental consent step.

## Check as a tester

Sign in to the app as a student, open Learn → Competitive exams → LDC → General Knowledge → National Symbols of India. The note and the quiz should both open.

## Changing the questions

For the newer packs, edit `data.js` and run `node docs/tester-content/build-pack.js <pack folder>`; it rewrites `notes.md` and `questions.csv`. For PSC LDC and SSLC Physics, edit `build-questions.js` and run it, for example:

```powershell
node docs/tester-content/psc-ldc/build-questions.js
```

## Full chapters

`full-chapters/lenses/build.js` makes the full SSLC Physics Lenses chapter as PDFs (English and Malayalam; needs Chrome). `node full-chapters/lenses/build.js` writes the draft for a teacher, with a checklist page; add `--final` for the student copy, only after a teacher approves it. The script stops if a worked answer does not match the lens equation. Nothing here is loaded into the app.
