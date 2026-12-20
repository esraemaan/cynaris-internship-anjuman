# LearnLoop EdTech LMS — Backend, Anti-Skip Tracking & Quiz Advancement Gate

Full-stack Learning Management System backend featuring JWT authentication, PostgreSQL schema migrations, server-side anti-skip video progress verification, and quiz-gated lesson progression.

## Live Interactive Demo
- **Demo URL:** https://github.io

## Key Features Implemented (Weeks 3–5)
- **Authentication & RBAC (`server/src/app.js`):** `/api/v1/auth/register`, `/login`, `/me`, and `/logout` with `bcrypt` hashing, signed JWTs, and token revocation.
- **Server-Side Anti-Skip Progress (`POST /api/v1/lessons/:lessonId/progress`):** Enforces a 15-second heartbeat window (`HTTP 422` on scrubbing/skip cheats), deduplicates replayed segments, and unlocks certificate eligibility at `>= 90%` verified watch time.
- **Quiz Advancement Gate (`POST /api/v1/quizzes/:quizId/submit` & `GET /api/v1/lessons/:lessonId/access`):** Grades quiz attempts server-side and blocks next-lesson access (`HTTP 403`) whenever a student's best score is `< 60%`, unlocking advancement at `>= 60%`.
- **Automated Test Suites & CI (`server/tests/*.test.js`):** Runs `auth.test.js`, `video-progress.test.js`, and `quiz-gate.test.js` automatically in GitHub Actions against PostgreSQL 16.

## Running Tests Locally
```bash
cd server
npm install
npm test
```
