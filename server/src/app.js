const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'learnloop_dev_secret_key';
const users = new Map();
const revokedTokens = new Set();
const progressStore = new Map();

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

app.post('/api/v1/lessons/:lessonId/progress', authenticate, (req, res) => {
  const { lessonId } = req.params;
  const { positionSec, durationSec } = req.body;
  if (typeof positionSec !== 'number' || typeof durationSec !== 'number' || durationSec <= 0) {
    return res.status(400).json({ error: 'Valid positionSec and durationSec are required' });
  }

  const key = `${req.user.sub}:${lessonId}`;
  const current = progressStore.get(key) || { watchedSec: 0, lastPositionSec: 0, isCompleted: false };
  const delta = positionSec - current.lastPositionSec;

  if (delta > 15) {
    return res.status(422).json({ error: 'Skip detected: playback jump exceeds allowed heartbeat window' });
  }

  if (delta > 0) {
    current.watchedSec += delta;
  }
  current.lastPositionSec = Math.max(current.lastPositionSec, positionSec);
  if (current.watchedSec >= durationSec * 0.9) {
    current.isCompleted = true;
  }

  progressStore.set(key, current);
  res.json({ lessonId, ...current });
});

module.exports = app;
