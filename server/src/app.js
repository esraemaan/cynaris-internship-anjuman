const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'learnloop_dev_secret_key';
const users = new Map();
const revokedTokens = new Set();
const progressStore = new Map();
const quizStore = new Map([
  [
    'quiz-101',
    {
      id: 'quiz-101',
      lessonId: 'vid-101',
      nextLessonId: 'vid-102',
      passingScorePct: 60,
      answerKey: ['B', 'A', 'C', 'D', 'B'],
    },
  ],
]);
const quizAttemptsStore = new Map();

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token || revokedTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    req.token = token;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', service: 'learnloop-api' });
});

app.post('/api/v1/auth/register', async (req, res) => {
  const { name, email, password, role = 'student' } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (users.has(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: crypto.randomUUID(), name, email, passwordHash, role };
  users.set(email, user);
  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
});

app.post('/api/v1/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = users.get(email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, {
    expiresIn: '2h',
  });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/v1/auth/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

app.post('/api/v1/auth/logout', authenticate, (req, res) => {
  revokedTokens.add(req.token);
  res.json({ message: 'Logged out successfully' });
});

// Week 3-4: Hardened server-side anti-skip heartbeat endpoint
app.post('/api/v1/lessons/:lessonId/progress', authenticate, (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: 'Only enrolled students can record lesson progress' });
  }

  const { lessonId } = req.params;
  const { positionSec, durationSec } = req.body;

  if (
    typeof positionSec !== 'number' ||
    typeof durationSec !== 'number' ||
    !Number.isFinite(positionSec) ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0 ||
    positionSec < 0 ||
    positionSec > durationSec
  ) {
    return res.status(400).json({ error: 'Invalid playback timestamps' });
  }

  const key = `${req.user.sub}:${lessonId}`;
  const current = progressStore.get(key) || {
    watchedSec: 0,
    maxReachedSec: 0,
    isCompleted: false,
    updatedAt: null,
  };

  const forwardJump = positionSec - current.maxReachedSec;
  if (forwardJump > 15) {
    return res.status(422).json({
      error: 'Skip cheat detected: playback jump exceeds 15-second server heartbeat window',
      maxAllowedSec: current.maxReachedSec + 15,
    });
  }

  if (forwardJump > 0) {
    current.watchedSec = Math.min(durationSec, current.watchedSec + forwardJump);
    current.maxReachedSec = positionSec;
  }

  if (current.watchedSec >= durationSec * 0.9) {
    current.isCompleted = true;
  }
  current.updatedAt = new Date().toISOString();

  progressStore.set(key, current);
  res.json({ lessonId, ...current });
});

app.get('/api/v1/lessons/:lessonId/certificate-eligibility', authenticate, (req, res) => {
  const key = `${req.user.sub}:${req.params.lessonId}`;
  const progress = progressStore.get(key);
  if (!progress || !progress.isCompleted) {
    return res.status(403).json({
      eligible: false,
      error: 'Lesson must reach at least 90% server-verified watch time before certificate PDF generation',
    });
  }
  res.json({
    eligible: true,
    lessonId: req.params.lessonId,
    verifiedWatchedSec: progress.watchedSec,
    certificateStatus: 'READY_FOR_PDF',
  });
});

// Week 5: Server-graded quiz submission endpoint
app.post('/api/v1/quizzes/:quizId/submit', authenticate, (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ error: 'Only students can submit quiz attempts' });
  }

  const quiz = quizStore.get(req.params.quizId);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz not found' });
  }

  const { answers } = req.body;
  if (!Array.isArray(answers) || answers.length !== quiz.answerKey.length) {
    return res.status(400).json({ error: `Expected ${quiz.answerKey.length} answers` });
  }

  let correctCount = 0;
  quiz.answerKey.forEach((expected, idx) => {
    if (String(answers[idx]).toUpperCase() === expected) {
      correctCount += 1;
    }
  });

  const scorePct = Math.round((correctCount / quiz.answerKey.length) * 100);
  const passed = scorePct >= quiz.passingScorePct;

  const attemptKey = `${req.user.sub}:${quiz.lessonId}`;
  const prev = quizAttemptsStore.get(attemptKey);
  const bestScorePct = prev ? Math.max(prev.bestScorePct, scorePct) : scorePct;
  const everPassed = prev ? prev.passed || passed : passed;

  const record = {
    quizId: quiz.id,
    lessonId: quiz.lessonId,
    scorePct,
    bestScorePct,
    passingScorePct: quiz.passingScorePct,
    passed,
    nextLessonUnlocked: everPassed,
    nextLessonId: quiz.nextLessonId,
  };
  quizAttemptsStore.set(attemptKey, { bestScorePct, passed: everPassed });

  res.status(201).json(record);
});

// Week 5: Lesson advancement gate (blocks next lesson when quiz score < 60%)
app.get('/api/v1/lessons/:lessonId/access', authenticate, (req, res) => {
  const { lessonId } = req.params;
  if (lessonId === 'vid-101') {
    return res.json({ lessonId, unlocked: true });
  }

  if (lessonId === 'vid-102') {
    const attempt = quizAttemptsStore.get(`${req.user.sub}:vid-101`);
    if (!attempt || !attempt.passed) {
      return res.status(403).json({
        lessonId,
        unlocked: false,
        requiredScorePct: 60,
        currentBestScorePct: attempt ? attempt.bestScorePct : 0,
        error: 'Advancement blocked: score at least 60% on Lesson 1 quiz to unlock Lesson 2',
      });
    }
    return res.json({
      lessonId,
      unlocked: true,
      verifiedQuizScorePct: attempt.bestScorePct,
    });
  }

  return res.status(404).json({ error: 'Lesson not found' });
});

module.exports = app;
