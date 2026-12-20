const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('Server-side video progress anti-skip & completion gate verification', async () => {
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Register & login student
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Demo Student', email: 'demo@learnloop.io', password: 'Password123!', role: 'student' }),
    });
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@learnloop.io', password: 'Password123!' }),
    });
    const { token } = await loginRes.json();

    // 2. Valid 10s heartbeat accepted
    const hb1 = await fetch(`${baseUrl}/lessons/vid-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 10, durationSec: 30 }),
    });
    assert.equal(hb1.status, 200);

    // 3. Skip cheat (10s -> 29s) blocked with 422
    const skipRes = await fetch(`${baseUrl}/lessons/vid-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 29, durationSec: 30 }),
    });
    assert.equal(skipRes.status, 422);

    // 4. Sequential completion unlocks certificate eligibility
    await fetch(`${baseUrl}/lessons/vid-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 20, durationSec: 30 }),
    });
    const hb3 = await fetch(`${baseUrl}/lessons/vid-101/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ positionSec: 28, durationSec: 30 }),
    });
    assert.equal((await hb3.json()).isCompleted, true);
  } finally {
    server.close();
  }
});
