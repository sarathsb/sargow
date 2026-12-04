# Dictionary

Me → **Dictionary** (`/dictionary`). English word meanings from api.dictionaryapi.dev (free, no key; data from Wiktionary, licence shown with each word).

`GET /dictionary/:word` (signed in, 30 a minute) asks the source from our server, so no learner device or address reaches it. Only letters, spaces, hyphens and apostrophes are sent. Up to 500 words are cached in memory. Senses the source labels vulgar or offensive are dropped; it does not label everything.

The source is a free community service with no uptime promise.
