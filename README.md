# LearnLoop EdTech LMS — Quiz Advancement Gate (< 60% Score Restriction)

Full-stack Learning Management System backend featuring JWT authentication, server-side anti-skip video progress verification, and a server-enforced quiz gate that blocks lesson advancement whenever a student scores `< 60%`.

## Live Interactive Demo & Test Evidence
- **Live Interactive Demo (GitHub Pages):** https://github.io
- **Automated Test Suite:** [`server/tests/quiz-gate.test.js`](server/tests/quiz-gate.test.js) (Verified passing in GitHub Actions CI via `npm test`)

---

## 1. Relational Data Model (PostgreSQL)

- **`quizzes`**: `id (UUID PK)`, `lesson_id (UUID UNIQUE FK -> lessons.id)`, `passing_score_pct (INT DEFAULT 60)`
- **`quiz_questions`**: `id (UUID PK)`, `quiz_id (UUID FK -> quizzes.id)`, `prompt (TEXT)`, `options (JSONB)`, `correct_option (CHAR)` *(kept strictly server-side)*
- **`quiz_attempts`**: `id (UUID PK)`, `user_id (UUID FK -> users.id)`, `quiz_id (UUID FK -> quizzes.id)`, `score_pct (INT)`, `passed (BOOLEAN)`, `submitted_at (TIMESTAMPTZ)`

---

## 2. UI Screen Flow & State Sketches

1. **Screen 1 — Lesson 1 Player:** Video watched `>= 90%` (server heartbeat verified); Lesson 2 sidebar badge shows `[LOCKED - Pass Quiz >= 60%]`.
2. **Screen 2 — Lesson 1 Quiz View (5 MCQs):** Submits answers to `POST /api/v1/quizzes/quiz-101/submit`; server grades against hidden answer key and checks `scorePct >= 60`.
3. **Screen 3A — Score < 60% (e.g., 2/5 = 40%):** Red alert shown (`Minimum 60% required`), `GET /api/v1/lessons/vid-102/access` returns **`HTTP 403 Forbidden`**, and Lesson 2 stays locked with a **Retake Quiz** button.
4. **Screen 3B — Score >= 60% (e.g., 3/5 = 60%):** Green banner shown (`Passed!`), `GET /api/v1/lessons/vid-102/access` returns **`HTTP 200 OK`**, and **Advance to Lesson 2** unlocks.

---

## 3. Server-Side Quiz Gate Logic (`server/src/app.js`)
- **`POST /api/v1/quizzes/:quizId/submit`:** Computes `scorePct = Math.round((correctCount / total) * 100)` on the server, sets `passed = scorePct >= 60`, and returns `nextLessonUnlocked: false` whenever `scorePct < 60`.
- **`GET /api/v1/lessons/:lessonId/access`:** Blocks advancement to `vid-102` with **`HTTP 403 Forbidden`** unless a passing attempt (`scorePct >= 60`) is recorded for that student.

## 4. Running Automated Tests Locally
- `cd server && npm install && npm test`
- Executes `auth.test.js`, `video-progress.test.js`, and `quiz-gate.test.js` (`# tests 3, # pass 3, # fail 0`).



