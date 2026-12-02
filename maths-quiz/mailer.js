// Email delivery. With SMTP_HOST set, mail goes out over SMTP. Without it,
// each email is saved as a JSON file in ./outbox so the app works out of the
// box for local testing.

import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const OUTBOX = process.env.OUTBOX_DIR || path.join(path.dirname(new URL(import.meta.url).pathname), 'outbox');
const smtpConfigured = Boolean(process.env.SMTP_HOST);

const transport = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

const FROM = process.env.MAIL_FROM || 'Maths Quiz <quiz@example.com>';

export const mailMode = smtpConfigured ? `SMTP (${process.env.SMTP_HOST})` : `outbox folder (${OUTBOX})`;

export async function sendMail({ to, subject, text, html }) {
  const info = await transport.sendMail({ from: FROM, to, subject, text, html });
  if (!smtpConfigured) {
    await mkdir(OUTBOX, { recursive: true });
    const file = path.join(OUTBOX, `${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, '_')}.json`);
    await writeFile(file, info.message);
    console.log(`[mail] saved to ${file}`);
  } else {
    console.log(`[mail] sent "${subject}" to ${to}`);
  }
  return info;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function milestoneEmail({ name, milestone, total, results, unsubscribeUrl }) {
  const perfect = milestone === total;
  const subject = perfect
    ? `Perfect score! You got all ${total} maths questions right`
    : `Halfway there: ${milestone} maths questions correct`;
  const intro = perfect
    ? `Brilliant work, ${name}! You answered all ${total} questions correctly.`
    : `Nice going, ${name}! You've just got your ${milestone}th question right.`;

  const lines = results.map((r, i) =>
    `${i + 1}. ${r.question} = ${r.given}  ${r.correct ? '✓' : `✗ (answer: ${r.answer})`}`);

  const text = `${intro}\n\nYour results so far:\n${lines.join('\n')}\n\nUnsubscribe: ${unsubscribeUrl}\n`;

  const rows = results.map((r, i) => `
      <tr>
        <td style="padding:6px 10px;border-bottom:1px solid #eee">${i + 1}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eee">${esc(r.question)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eee">${esc(r.given)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #eee;color:${r.correct ? '#15803d' : '#b91c1c'}">
          ${r.correct ? '✓ Correct' : `✗ Answer: ${esc(r.answer)}`}</td>
      </tr>`).join('');

  const html = `
  <div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#1f2937">
    <h2 style="color:#4338ca">${esc(subject)}</h2>
    <p>${esc(intro)}</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px">
      <thead><tr style="text-align:left;background:#f3f4f6">
        <th style="padding:6px 10px">#</th><th style="padding:6px 10px">Question</th>
        <th style="padding:6px 10px">Your answer</th><th style="padding:6px 10px">Result</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="font-size:12px;color:#6b7280;margin-top:24px">
      You're receiving this because you registered for the Maths Quiz.
      <a href="${esc(unsubscribeUrl)}">Unsubscribe</a>.</p>
  </div>`;

  return { subject, text, html };
}
