// Maths quiz server: serves the web page, stores subscribers, runs quiz
// sessions, checks answers and sends an email at 4 and 8 correct answers.

import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { generateQuiz, checkAnswer, QUESTION_COUNT, MILESTONES } from './quiz.js';
import { sendMail, milestoneEmail, mailMode } from './mailer.js';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const SUBSCRIBERS = path.join(DATA_DIR, 'subscribers.json');
const PORT = Number(process.env.PORT || 3000);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// ---------- subscriber storage (JSON file) ----------
async function loadSubscribers() {
  try { return JSON.parse(await readFile(SUBSCRIBERS, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
}
let writeChain = Promise.resolve();
function saveSubscribers(subs) {
  writeChain = writeChain.then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(SUBSCRIBERS, JSON.stringify(subs, null, 2));
  });
  return writeChain;
}

// ---------- quiz sessions (in memory) ----------
export const sessions = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.created > SESSION_TTL_MS) sessions.delete(id);
}, 10 * 60 * 1000).unref();

// ---------- helpers ----------
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 10_000) throw Object.assign(new Error('Body too large'), { status: 413 });
  }
  try { return data ? JSON.parse(data) : {}; }
  catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
async function serveStatic(res, urlPath) {
  const rel = urlPath === '/' ? 'index.html' : urlPath.slice(1);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return json(res, 403, { error: 'Forbidden' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    json(res, 404, { error: 'Not found' });
  }
}
const publicQuestions = (s) => s.questions.map((q, i) => ({ index: i, text: q.text }));

// ---------- API ----------
async function register(req, res) {
  const { name, email, consent } = await readBody(req);
  const cleanName = String(name || '').trim().slice(0, 60);
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanName) return json(res, 400, { error: 'Please enter your name.' });
  if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) return json(res, 400, { error: 'Please enter a valid email address.' });
  if (consent !== true) return json(res, 400, { error: 'Please agree to receive your results by email.' });

  const subs = await loadSubscribers();
  const existing = subs[cleanEmail];
  subs[cleanEmail] = {
    name: cleanName,
    email: cleanEmail,
    unsubscribeToken: existing?.unsubscribeToken || randomUUID(),
    subscribed: true,
    registeredAt: existing?.registeredAt || new Date().toISOString(),
    lastQuizAt: new Date().toISOString(),
  };
  await saveSubscribers(subs);

  const id = randomUUID();
  const session = { id, email: cleanEmail, questions: generateQuiz(), answers: [], correctCount: 0, emailsSent: [], created: Date.now() };
  sessions.set(id, session);
  json(res, 200, { sessionId: id, name: cleanName, total: QUESTION_COUNT, milestones: MILESTONES, questions: publicQuestions(session) });
}

async function answer(req, res) {
  const { sessionId, index, answer: given } = await readBody(req);
  const s = sessions.get(sessionId);
  if (!s) return json(res, 404, { error: 'Quiz session not found or expired. Please register again.' });
  if (index !== s.answers.length) return json(res, 409, { error: 'Answer the questions in order.' });
  if (index >= QUESTION_COUNT) return json(res, 400, { error: 'Quiz already finished.' });

  const q = s.questions[index];
  const correct = checkAnswer(q, given);
  s.answers.push({ question: q.text, given: String(given ?? '').trim().slice(0, 20) || '(blank)', answer: q.answer, correct });
  if (correct) s.correctCount++;

  let emailed = null;
  if (correct && MILESTONES.includes(s.correctCount) && !s.emailsSent.includes(s.correctCount)) {
    const sub = (await loadSubscribers())[s.email];
    if (sub?.subscribed) {
      s.emailsSent.push(s.correctCount);
      emailed = s.correctCount;
      const mail = milestoneEmail({
        name: sub.name,
        milestone: s.correctCount,
        total: QUESTION_COUNT,
        results: s.answers,
        unsubscribeUrl: `${BASE_URL}/api/unsubscribe?token=${sub.unsubscribeToken}`,
      });
      // Send in the background so the quiz stays snappy.
      sendMail({ to: sub.email, ...mail }).catch((e) => console.error('[mail] failed:', e.message));
    }
  }

  const finished = s.answers.length === QUESTION_COUNT;
  json(res, 200, {
    correct,
    correctAnswer: q.answer,
    correctCount: s.correctCount,
    answered: s.answers.length,
    emailed,
    finished,
    results: finished ? s.answers : undefined,
  });
}

async function unsubscribe(req, res, url) {
  const token = url.searchParams.get('token');
  const subs = await loadSubscribers();
  const sub = Object.values(subs).find((x) => token && x.unsubscribeToken === token);
  res.writeHead(sub ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
  if (!sub) return res.end('<p style="font-family:sans-serif">Unsubscribe link not recognised.</p>');
  sub.subscribed = false;
  await saveSubscribers(subs);
  res.end('<p style="font-family:sans-serif">You have been unsubscribed and won\'t receive any more quiz emails.</p>');
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'POST' && url.pathname === '/api/register') return await register(req, res);
    if (req.method === 'POST' && url.pathname === '/api/answer') return await answer(req, res);
    if (req.method === 'GET' && url.pathname === '/api/unsubscribe') return await unsubscribe(req, res, url);
    if (req.method === 'GET') return await serveStatic(res, url.pathname);
    json(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    console.error(e);
    json(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
  }
});

if (process.argv[1] === new URL(import.meta.url).pathname) {
  server.listen(PORT, () => {
    console.log(`Maths quiz running at ${BASE_URL}`);
    console.log(`Emails will be delivered via ${mailMode}`);
  });
}
