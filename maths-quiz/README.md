# Maths Quiz

A web maths quiz with 8 questions. Players register with their name and email.
They get a results email when they reach **4 correct answers**, and a second one
if they reach **all 8 correct**.

## Run it

```bash
cd maths-quiz
npm install
npm start          # http://localhost:3000
npm test           # 8 tests, including the email milestones
```

## Sending real email

With no settings, nothing is sent. Each email is saved as a JSON file in
`maths-quiz/outbox/`, so you can try the app without an email account. To send
real email, set these SMTP settings before `npm start`:

| Variable      | Example                         |
|---------------|---------------------------------|
| `SMTP_HOST`   | `smtp.gmail.com`                |
| `SMTP_PORT`   | `587` (default)                 |
| `SMTP_SECURE` | `true` for port 465             |
| `SMTP_USER`   | your SMTP username              |
| `SMTP_PASS`   | your SMTP password / app password |
| `MAIL_FROM`   | `Maths Quiz <quiz@yourdomain.com>` |
| `BASE_URL`    | public URL, used in unsubscribe links |
| `PORT`        | `3000` (default)                |

## How it works

- **Questions**: there are 8 question types that get harder as you go:
  addition, subtraction, times tables, division, mixed operations, squares,
  percentages and a simple equation. The numbers are random on every attempt.
- **Fair scoring**: the server creates the questions and checks the answers.
  The browser never receives the answers, so nobody can fake a score to trigger
  an email.
- **Subscribers**: saved in `data/subscribers.json`, keyed by email. Every email
  has an unsubscribe link, and unsubscribed users get no further emails.
- **Milestone emails**: when the 4th correct answer comes in, the player gets
  their results so far. When the 8th comes in, they get a "perfect score" email
  with their full results. Each milestone sends at most one email per attempt.

## Files

- `server.js`: HTTP server, registration, quiz sessions, answer checking
- `quiz.js`: makes the questions and checks the answers
- `mailer.js`: sends email (over SMTP, or to the outbox folder) and builds the email content
- `public/`: the web page (`index.html`, `styles.css`, `app.js`)
- `test/`: tests run with `node --test`
