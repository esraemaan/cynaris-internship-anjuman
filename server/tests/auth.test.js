const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('Week 4 Validation: Auth, Anti-Skip Cheats, Replay Prevention, Permissions & Certificate Gate', async () => {
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Register Student & Instructor
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Asha', email: 'student@learnloop.io', password: 'Password123!', role: 'student' }),
    });
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Prof Rao', email: 'instructor@learnloop.io', password: 'Password123!', role: 'instructor' }),
    });

    const studentLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@learnloop.io', password: 'Password123!' }),
    });
    const { token: studentToken } = await studentLogin.json();

    const instructorLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'instructor@learnloop.io', password: 'Password123!' }),
    });
    const { token: instructorToken } = await instructorLogin.json();

    // 2. Permission Check: Unauthenticated & Non-student blocked
    const unauthRes = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positionSec: 10, durationSec: 30 }),
    });
    assert.equal(unauthRes.status, 401);

    const roleBlockedRes = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${instructorToken}` },
      body: JSON.stringify({ positionSec: 10, durationSec: 30 }),
    });
    assert.equal(roleBlockedRes.status, 403);

    // 3. Edge Case: Invalid/negative/overflow timestamps rejected
    const invalidRes = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 45, durationSec: 30 }),
    });
    assert.equal(invalidRes.status, 400);

    // 4. Valid Heartbeat #1 (0s -> 10s of 30s)
    const hb1 = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 10, durationSec: 30 }),
    });
    assert.equal(hb1.status, 200);
    assert.equal((await hb1.json()).watchedSec, 10);

    // 5. Anti-Replay Cheat: Re-sending 0-10s must NOT inflate watchedSec
    const replay = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 8, durationSec: 30 }),
    });
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).watchedSec, 10);

    // 6. Anti-Skip Cheat: Jumping 10s -> 29s (delta 19s > 15s limit) rejected
    const skip = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 29, durationSec: 30 }),
    });
    assert.equal(skip.status, 422);

    // 7. Certificate Gate Blocked Before 90% Watch Time
    const certBlocked = await fetch(`${baseUrl}/lessons/lesson-1/certificate-eligibility`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(certBlocked.status, 403);

    // 8. Complete Valid Sequential Heartbeats (10s -> 20s -> 28s of 30s = 93.3%)
    await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 20, durationSec: 30 }),
    });
    const hb3 = await fetch(`${baseUrl}/lessons/lesson-1/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ positionSec: 28, durationSec: 30 }),
    });
    const finalProg = await hb3.json();
    assert.equal(finalProg.isCompleted, true);

    // 9. Certificate Gate Unlocked After 90% Verified Watch Time
    const certAllowed = await fetch(`${baseUrl}/lessons/lesson-1/certificate-eligibility`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(certAllowed.status, 200);
    assert.equal((await certAllowed.json()).eligible, true);
  } finally {
    server.close();
  }
});
