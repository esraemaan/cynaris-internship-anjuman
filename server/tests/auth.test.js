const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('Full auth lifecycle & server-side anti-skip video progress checks', async () => {
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Register
    const regRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Asha', email: 'asha@learnloop.io', password: 'Password123!' }),
    });
    assert.equal(regRes.status, 201);

    // 2. Login
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'asha@learnloop.io', password: 'Password123!' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = await loginRes.json();
    assert.ok(token);

    // 3. Valid Heartbeat Progress (0s -> 10s)
    const validProg = await fetch(`${baseUrl}/lessons/lesson-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 10, durationSec: 20 }),
    });
    assert.equal(validProg.status, 200);

    // 4. Anti-Skip Check (Reject jumping from 10s -> 50s)
    const skipAttempt = await fetch(`${baseUrl}/lessons/lesson-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 50, durationSec: 60 }),
    });
    assert.equal(skipAttempt.status, 422);

    // 5. Logout & Verify Token Revocation
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(postLogoutRes.status, 401);
  } finally {
    server.close();
  }
});
