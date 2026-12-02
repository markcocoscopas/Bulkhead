import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await mkdtemp(path.join(os.tmpdir(), 'quiz-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.OUTBOX_DIR = path.join(tmp, 'outbox');
delete process.env.SMTP_HOST;

const { generateQuiz, checkAnswer } = await import('../quiz.js');
const { server, sessions } = await import('../server.js');

let base;
before(() => new Promise((r) => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r(); })));
after(() => server.close());

const post = async (p, body) => {
  const res = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const outbox = async () => { try { return await readdir(process.env.OUTBOX_DIR); } catch { return []; } };
const waitForMail = async (n) => { for (let i = 0; i < 50 && (await outbox()).length < n; i++) await new Promise((r) => setTimeout(r, 20)); };

test('every generated question has an integer answer', () => {
  for (let i = 0; i < 500; i++) for (const q of generateQuiz()) assert.ok(Number.isInteger(q.answer), q.text);
});

test('checkAnswer accepts equivalent numbers and rejects junk', () => {
  const q = { text: '1000 + 0', answer: 1000 };
  assert.equal(checkAnswer(q, ' 1,000 '), true);
  assert.equal(checkAnswer(q, '1000.0'), true);
  assert.equal(checkAnswer(q, '999'), false);
  assert.equal(checkAnswer(q, ''), false);
  assert.equal(checkAnswer(q, '1e3'), false);
});

test('registration validates input', async () => {
  assert.equal((await post('/api/register', { name: 'A', email: 'bad', consent: true })).status, 400);
  assert.equal((await post('/api/register', { name: 'A', email: 'a@b.com', consent: false })).status, 400);
  assert.equal((await post('/api/register', { name: '', email: 'a@b.com', consent: true })).status, 400);
});

test('questions are sent without answers', async () => {
  const { body } = await post('/api/register', { name: 'Sam', email: 'sam@example.com', consent: true });
  assert.equal(body.questions.length, 8);
  for (const q of body.questions) assert.equal(q.answer, undefined);
});

test('emails are sent at exactly 4 and 8 correct answers', async () => {
  const before = (await outbox()).length;
  const { body } = await post('/api/register', { name: 'Ada', email: 'ada@example.com', consent: true });
  const s = sessions.get(body.sessionId);
  const emailedAt = [];
  for (let i = 0; i < 8; i++) {
    const r = await post('/api/answer', { sessionId: body.sessionId, index: i, answer: String(s.questions[i].answer) });
    if (r.body.emailed) emailedAt.push(r.body.correctCount);
    if (i === 7) assert.equal(r.body.finished, true);
  }
  assert.deepEqual(emailedAt, [4, 8]);
  await waitForMail(before + 2);
  const files = (await outbox()).filter((f) => f.includes('ada@example.com'));
  assert.equal(files.length, 2);
  const subjects = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(process.env.OUTBOX_DIR, f), 'utf8')).subject));
  assert.ok(subjects.some((s) => s.includes('4 maths questions correct')));
  assert.ok(subjects.some((s) => s.includes('Perfect score')));
});

test('only one email when finishing with between 4 and 7 correct', async () => {
  const { body } = await post('/api/register', { name: 'Bo', email: 'bo@example.com', consent: true });
  const s = sessions.get(body.sessionId);
  const emailedAt = [];
  for (let i = 0; i < 8; i++) {
    const right = i % 4 !== 3; // 6 correct
    const r = await post('/api/answer', { sessionId: body.sessionId, index: i, answer: right ? String(s.questions[i].answer) : '-1' });
    if (r.body.emailed) emailedAt.push(r.body.correctCount);
  }
  assert.deepEqual(emailedAt, [4]);
});

test('answers must be in order and sessions must exist', async () => {
  const { body } = await post('/api/register', { name: 'Cy', email: 'cy@example.com', consent: true });
  assert.equal((await post('/api/answer', { sessionId: body.sessionId, index: 3, answer: '1' })).status, 409);
  assert.equal((await post('/api/answer', { sessionId: 'nope', index: 0, answer: '1' })).status, 404);
});

test('unsubscribed users get no emails', async () => {
  const { body } = await post('/api/register', { name: 'Di', email: 'di@example.com', consent: true });
  const subs = JSON.parse(await readFile(path.join(process.env.DATA_DIR, 'subscribers.json'), 'utf8'));
  const res = await fetch(`${base}/api/unsubscribe?token=${subs['di@example.com'].unsubscribeToken}`);
  assert.equal(res.status, 200);
  const s = sessions.get(body.sessionId);
  let emailed = null;
  for (let i = 0; i < 4; i++) {
    const r = await post('/api/answer', { sessionId: body.sessionId, index: i, answer: String(s.questions[i].answer) });
    emailed ??= r.body.emailed;
  }
  assert.equal(emailed, null);
});
