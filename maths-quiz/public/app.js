const $ = (id) => document.getElementById(id);
const show = (view) => {
  for (const v of ['register-view', 'quiz-view', 'results-view']) $(v).hidden = v !== view;
};

let state = null; // { sessionId, name, total, milestones, questions, index, correctCount }

async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 4500);
}

// ---------- registration ----------
$('register-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('button');
  $('register-error').textContent = '';
  btn.disabled = true;
  try {
    const data = await api('/api/register', {
      name: f.name.value,
      email: f.email.value,
      consent: f.consent.checked,
    });
    state = { ...data, index: 0, correctCount: 0 };
    renderMilestones();
    renderQuestion();
    show('quiz-view');
  } catch (err) {
    $('register-error').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// ---------- quiz ----------
function renderMilestones() {
  $('milestones').innerHTML = state.milestones
    .map((m) => `<span class="milestone${state.correctCount >= m ? ' hit' : ''}">✉ ${m} correct</span>`)
    .join('');
}

function renderQuestion() {
  const q = state.questions[state.index];
  $('q-counter').textContent = `Question ${state.index + 1} of ${state.total}`;
  $('score').textContent = `${state.correctCount} correct`;
  $('progress-bar').style.width = `${(state.index / state.total) * 100}%`;
  $('question-text').textContent = q.text.startsWith('Solve') ? q.text : `${q.text} = ?`;
  $('answer-input').value = '';
  $('answer-input').disabled = false;
  $('answer-btn').disabled = false;
  $('feedback').textContent = '';
  $('feedback').className = 'feedback';
  $('next-btn').hidden = true;
  $('answer-input').focus();
}

$('answer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = $('answer-input').value.trim();
  if (!value) return;
  $('answer-input').disabled = true;
  $('answer-btn').disabled = true;
  try {
    const r = await api('/api/answer', { sessionId: state.sessionId, index: state.index, answer: value });
    state.correctCount = r.correctCount;
    state.results = r.results;
    $('score').textContent = `${r.correctCount} correct`;
    $('progress-bar').style.width = `${(r.answered / state.total) * 100}%`;
    $('feedback').textContent = r.correct ? 'Correct! 🎉' : `Not quite — the answer was ${r.correctAnswer}.`;
    $('feedback').className = `feedback ${r.correct ? 'good' : 'bad'}`;
    renderMilestones();
    if (r.emailed) toast(`🎯 ${r.emailed} correct! We've emailed your results so far.`);
    $('next-btn').textContent = r.finished ? 'See results →' : 'Next question →';
    $('next-btn').hidden = false;
    $('next-btn').focus();
  } catch (err) {
    $('feedback').textContent = err.message;
    $('feedback').className = 'feedback bad';
    $('answer-input').disabled = false;
    $('answer-btn').disabled = false;
  }
});

$('next-btn').addEventListener('click', () => {
  state.index++;
  if (state.index < state.total) return renderQuestion();
  renderResults();
});

// ---------- results ----------
function renderResults() {
  const { correctCount: c, total: t } = state;
  $('results-title').textContent = c === t ? 'Perfect score! 🏆' : c >= 4 ? 'Well done! 👏' : 'Quiz complete';
  const sent = state.milestones.filter((m) => c >= m);
  $('results-summary').textContent =
    `${state.name}, you got ${c} out of ${t} correct. ` +
    (sent.length
      ? (sent.length > 1 ? `Results emails were sent at ${sent.join(' and ')} correct.` : `A results email was sent when you reached ${sent[0]} correct.`)
      : `Get 4 correct next time to have your results emailed to you.`);
  const list = $('results-list');
  list.innerHTML = '';
  for (const r of state.results) {
    const li = document.createElement('li');
    li.className = r.correct ? 'good' : 'bad';
    li.textContent = `${r.question} → ${r.given} ${r.correct ? '✓' : `✗ (${r.answer})`}`;
    list.appendChild(li);
  }
  show('results-view');
}

$('restart-btn').addEventListener('click', () => {
  state = null;
  show('register-view');
});
