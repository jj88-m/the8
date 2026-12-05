# Study Hall

Offline reader, listening, flashcards, quizzes and mock exams — part of JJ's Life Quest.
Live: https://jj88-m.github.io/the8/study/ (Safari → Share → Add to Home Screen). Drive mode link: `…/study/#drive`.

- Books: PDFs are read on the device (pdf.js, `vendor/`), split into chapters (bookmarks / “Chapter” headings / every N pages) and kept in IndexedDB for offline use.
- Cloud: uses the Life Quest party identity (same site). Supabase functions `sh_*` (book upload, queue for Claude, processed results, questions, progress sync, devices).
- Claude: a scheduled task runs hourly and processes queued chapters (summary, key points, flashcards, quiz) and answers questions, writing results back to the database.
- Life Quest: a chapter pass (quiz ≥80% after reading to the end at a realistic pace, or listening to ≥90%), a mock exam, or 20 flashcards a day is sent signed to `localStorage['lq.study.v1']`; Life Quest imports it as verified XP.
- After changes: `python3 study/tools/build_sw.py` and `node study/tools/check.mjs`.
