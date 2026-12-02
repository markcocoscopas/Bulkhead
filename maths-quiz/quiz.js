// Question generation and answer checking. Runs on the server only, so the
// browser never sees the answers before submitting.

import { randomInt } from 'node:crypto';

export const QUESTION_COUNT = 8;
export const MILESTONES = [4, 8];

const r = (min, max) => randomInt(min, max + 1);

// Eight question types, roughly increasing in difficulty.
const generators = [
  () => { const a = r(12, 99), b = r(12, 99); return { text: `${a} + ${b}`, answer: a + b }; },
  () => { const a = r(50, 150), b = r(10, a - 1); return { text: `${a} − ${b}`, answer: a - b }; },
  () => { const a = r(3, 12), b = r(3, 12); return { text: `${a} × ${b}`, answer: a * b }; },
  () => { const b = r(3, 12), q = r(3, 12); return { text: `${b * q} ÷ ${b}`, answer: q }; },
  () => { const a = r(2, 9), b = r(2, 9), c = r(2, 20); return { text: `${a} × ${b} + ${c}`, answer: a * b + c }; },
  () => { const a = r(2, 15); return { text: `${a}²`, answer: a * a }; },
  () => { const p = [10, 20, 25, 50, 75][r(0, 4)], n = r(1, 10) * 20; return { text: `${p}% of ${n}`, answer: (p * n) / 100 }; },
  () => { const x = r(2, 12), a = r(2, 9), b = r(1, 30); return { text: `Solve for x: ${a}x + ${b} = ${a * x + b}`, answer: x }; },
];

export function generateQuiz() {
  return generators.map((gen) => gen());
}

export function checkAnswer(question, raw) {
  const cleaned = String(raw ?? '').trim().replace(/,/g, '');
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) return false;
  return Number(cleaned) === question.answer;
}
