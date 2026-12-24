# Study tools

Me → **Study tools** (`/tools`). Parents reach scholarship and fee dates from their home screen.

**In the app, work offline:** periodic table (valency for the first 20), formula finder, unit converter, percentage and grade, age on a date, mental maths drill. Data: `apps/mobile/lib/features/tools/reference_data.dart`. Word of the day picks from a fixed list and looks it up in the dictionary.

**Through our API** (`/lookups/*`, signed in, 30 a minute, cached): Wikipedia "On this day" (CC BY-SA, events with violent words dropped, best effort), PubChem compounds (their limit: 5 requests a second), Open Library books, NASA picture of the day (videos and copyrighted pictures hidden). Set `NASA_API_KEY` on the server; without it NASA's shared demo key is used, which allows very few calls.

In the learner web panel, open **Study tools → Reference lookups** to use the four API-backed lookups with the same Sargow account.

**Content staff:** Kerala and India facts are the **GK** items in News, CA & GK. Scholarship and fee dates are Exam dates with the new types **Scholarship last date** and **Fee last date**.
