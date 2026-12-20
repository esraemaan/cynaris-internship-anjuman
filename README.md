# LearnLoop EdTech LMS — Backend & Anti-Skip Video Tracking

Full-stack Learning Management System backend featuring JWT authentication, PostgreSQL schema migrations, and server-side anti-skip video progress verification.

## Key Features Implemented (Weeks 3–4)
- **Authentication & RBAC:** `/api/v1/auth/register`, `/login`, `/me`, and `/logout` with `bcrypt` password hashing, signed JWTs, and token revocation.
- **Server-Side Anti-Skip Progress (`POST /api/v1/lessons/:lessonId/progress`):**
  - Enforces a 15-second forward heartbeat window (`HTTP 422` on scrubbing/skip cheats).
  - Credits only net-new watch time above `maxReachedSec` to block replay inflation cheats.
  - Restricts progress logging to authenticated `student` roles (`HTTP 401`/`403`) and validates playback timestamp bounds (`HTTP 400`).
- **Certificate Eligibility Gate (`GET /api/v1/lessons/:lessonId/certificate-eligibility`):** Unlocks PDF certificate generation only after verified watch time reaches `>= 90%` of lesson duration.
- **Automated CI/CD:** GitHub Actions workflow (`.github/workflows/ci.yml`) runs PostgreSQL 16 migrations and 9 end-to-end integration tests on every push.

## Running Tests Locally
```bash
cd server
npm install
npm test
```
