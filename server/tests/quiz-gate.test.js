const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('Week 5 Acceptance Check: Quiz blocks advancement on <60% score and unlocks on >=60%', async () => {
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

  try {
    // 1. Register & login student
    await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Anjuman', email: 'quizstudent@learnloop.io', password: 'Password123!', role: 'student' }),
    });
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'quizstudent@learnloop.io', password: 'Password123!' }),
    });
    const { token } = await loginRes.json();

    // 2. Lesson 2 is locked before taking Lesson 1 quiz (HTTP 403)
    const initialAccess = await fetch(`${baseUrl}/lessons/vid-102/access`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(initialAccess.status, 403);

    // 3. Submit failing quiz score (2/5 = 40% < 60%) -> Advancement must stay blocked
    const failSubmit = await fetch(`${baseUrl}/quizzes/quiz-101/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ answers: ['B', 'A', 'X', 'X', 'X'] }),
    });
    assert.equal(failSubmit.status, 201);
    const failData = await failSubmit.json();
    assert.equal(failData.scorePct, 40);
    assert.equal(failData.passed, false);
    assert.equal(failData.nextLessonUnlocked, false);

    const blockedAccess = await fetch(`${baseUrl}/lessons/vid-102/access`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(blockedAccess.status, 403);

    // 4. Retake and pass at exact 60% threshold (3/5 = 60%) -> Unlocks Lesson 2
    const passSubmit = await fetch(`${baseUrl}/quizzes/quiz-101/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ answers: ['B', 'A', 'C', 'X', 'X'] }),
    });
    assert.equal(passSubmit.status, 201);
    const passData = await passSubmit.json();
    assert.equal(passData.scorePct, 60);
    assert.equal(passData.passed, true);
    assert.equal(passData.nextLessonUnlocked, true);

    const unlockedAccess = await fetch(`${baseUrl}/lessons/vid-102/access`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(unlockedAccess.status, 200);
    assert.equal((await unlockedAccess.json()).unlocked, true);
  } finally {
    server.close();
  }
});
