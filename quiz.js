// ---------- settings (easy to change) ----------
const CONFIG = {
  questions: 25,        // questions per quiz
  seconds: 30,          // time per question
  maxWrong: 3,          // pass = at most this many wrong (or unanswered) questions
  // how many questions to draw from each category (sums to `questions`)
  quotas: { munchies: 5, greens: 2, burgers: 5, king: 2, sandwiches: 3, desserts: 2, soft: 1, bar: 5 },
  // how likely each importance level is to be picked: 1 = central, 2 = medium, 3 = marginal
  // (6 : 3 : 1 ≈ 60% central, 30% medium, 10% marginal)
  levelWeights: { 1: 6, 2: 3, 3: 1 },
  // Google Apps Script web-app URL that writes results to the Google Sheet ('' = results are not sent)
  resultsUrl: 'https://script.google.com/macros/s/AKfycbxWQiHtmV7bGZ7dAHKDfz6ehH3C0tzOdD93_yEbCpfM33K1Od-zLd28tpVuNv_oL9N8/exec',
  menuUrl: 'https://michal-wigman.github.io/crave-menu/',
};

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const show = (id) => ['start', 'quiz', 'result'].forEach((s) => { $(s).hidden = s !== id; });

let BANK = null, CATS = {};
let state = null;

// pick n questions from a pool: first choose a level by its weight (only levels with questions left),
// then a random question of that level — so central questions dominate but every quiz differs
function drawWeighted(pool, n) {
  const left = shuffle(pool), out = [];
  while (out.length < n && left.length) {
    const levels = [...new Set(left.map((q) => q.level))];
    const total = levels.reduce((s, l) => s + CONFIG.levelWeights[l], 0);
    let r = Math.random() * total, level = levels[0];
    for (const l of levels) { r -= CONFIG.levelWeights[l]; if (r < 0) { level = l; break; } }
    const idx = left.findIndex((q) => q.level === level);
    out.push(left.splice(idx, 1)[0]);
  }
  return out;
}

// pick a balanced, random set of questions
function draw() {
  const byCat = {};
  BANK.forEach((q) => (byCat[q.cat] = byCat[q.cat] || []).push(q));
  let picked = [];
  for (const [cat, n] of Object.entries(CONFIG.quotas)) picked.push(...drawWeighted(byCat[cat] || [], n));
  // top up if a category is short on questions
  const rest = shuffle(BANK.filter((q) => !picked.includes(q)));
  while (picked.length < CONFIG.questions && rest.length) picked.push(rest.pop());
  return shuffle(picked.slice(0, CONFIG.questions)).map((q) => ({ ...q, options: shuffle(q.a), correct: q.a[0] }));
}

// ---------- flow ----------
function start(name) {
  state = { name, qs: draw(), i: 0, answers: [], startedAt: new Date(), timer: null };
  show('quiz');
  ask();
}

function ask() {
  const q = state.qs[state.i];
  const n = state.qs.length;
  $('q-num').textContent = `שאלה ${state.i + 1} מתוך ${n}`;
  $('q-cat').textContent = CATS[q.cat] || '';
  $('progress').style.width = `${(state.i / n) * 100}%`;
  $('q-text').textContent = q.q;
  $('timeout').hidden = true;
  const img = $('q-img');
  if (q.img) { img.src = CONFIG.menuUrl + 'images/' + q.img; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  const box = $('answers');
  box.innerHTML = '';
  q.options.forEach((opt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'answer';
    b.textContent = opt;
    b.addEventListener('click', () => answer(opt, b));
    box.appendChild(b);
  });
  startTimer();
}

function startTimer() {
  clearInterval(state.timer);
  const total = CONFIG.seconds * 1000, t0 = performance.now();
  const bar = $('timer'), num = $('timer-num'), wrap = $('timer-wrap');
  wrap.classList.remove('low');
  const tick = () => {
    const left = Math.max(0, total - (performance.now() - t0));
    bar.style.width = `${(left / total) * 100}%`;
    num.textContent = Math.ceil(left / 1000);
    wrap.classList.toggle('low', left <= 5000);
    if (left <= 0) { clearInterval(state.timer); answer(null); }
  };
  tick();
  state.timer = setInterval(tick, 100);
}

function answer(opt, btn) {
  if (state.locked) return;
  state.locked = true;
  clearInterval(state.timer);
  const q = state.qs[state.i];
  state.answers.push({ q, chosen: opt });
  document.querySelectorAll('.answer').forEach((b) => (b.disabled = true));
  if (btn) btn.classList.add('chosen');
  else $('timeout').hidden = false;
  setTimeout(() => {
    state.locked = false;
    state.i += 1;
    if (state.i < state.qs.length) ask();
    else finish();
  }, opt === null ? 1200 : 350);
}

function finish() {
  const total = state.answers.length;
  const wrong = state.answers.filter((a) => a.chosen !== a.q.correct);
  const correct = total - wrong.length;
  const timeouts = state.answers.filter((a) => a.chosen === null).length;
  const pct = Math.round((correct / total) * 100);
  const passed = wrong.length <= CONFIG.maxWrong;
  const secs = Math.round((new Date() - state.startedAt) / 1000);

  $('score').textContent = `${pct}%`;
  $('verdict').textContent = passed ? 'עברת! כל הכבוד 🎉' : 'עוד קצת חזרה ותצליחו';
  $('score-card').classList.toggle('fail', !passed);
  $('score-sub').textContent = `${correct} תשובות נכונות מתוך ${total}` + (timeouts ? ` · ${timeouts} בלי תשובה בזמן` : '');

  const review = $('review');
  review.innerHTML = '';
  if (wrong.length) {
    const h = document.createElement('h2');
    h.textContent = 'כדאי לחזור על:';
    review.appendChild(h);
    wrong.forEach(({ q, chosen }) => {
      const card = document.createElement('div');
      card.className = 'rv';
      const t = document.createElement('div'); t.className = 'rv-q'; t.textContent = q.q;
      const y = document.createElement('div'); y.className = 'rv-yours';
      y.textContent = chosen === null ? 'לא נענתה בזמן' : `ענית: ${chosen}`;
      const c = document.createElement('div'); c.className = 'rv-right'; c.textContent = `התשובה הנכונה: ${q.correct}`;
      card.append(t, y, c);
      if (q.img) { const im = document.createElement('img'); im.src = CONFIG.menuUrl + 'images/' + q.img; im.alt = ''; card.prepend(im); }
      if (q.link) {
        const a = document.createElement('a'); a.href = CONFIG.menuUrl + q.link; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'לעמוד באתר הלמידה ←';
        card.appendChild(a);
      }
      review.appendChild(card);
    });
  } else {
    review.innerHTML = '<p class="perfect">אין אף טעות. מושלם!</p>';
  }

  send({
    name: state.name,
    score: pct,
    correct,
    total,
    passed,
    timeouts,
    durationSec: secs,
    wrong: wrong.map(({ q, chosen }) => `${q.q} | ענה/תה: ${chosen === null ? 'לא ענה/תה בזמן' : chosen} | התשובה הנכונה: ${q.correct}`),
  });
  show('result');
  window.scrollTo(0, 0);
}

function send(payload) {
  const el = $('sent');
  if (!CONFIG.resultsUrl) { el.textContent = 'מצב בדיקה: התוצאה לא נשמרה בגיליון.'; return; }
  el.textContent = 'שולחים את התוצאה…';
  fetch(CONFIG.resultsUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(payload) })
    .then(() => { el.textContent = 'התוצאה נשלחה ✓'; })
    .catch(() => { el.textContent = 'לא הצלחנו לשלוח את התוצאה. צלמו מסך ושלחו למנהלת.'; });
}

// ---------- init ----------
$('r-count').textContent = CONFIG.questions;
$('r-secs').textContent = CONFIG.seconds;
$('r-pass').textContent = CONFIG.maxWrong;
$('to-menu').href = CONFIG.menuUrl;

fetch('data/questions.json')
  .then((r) => r.json())
  .then((d) => { BANK = d.questions; CATS = d.categories; })
  .catch(() => { $('load-err').hidden = false; });

$('start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('name').value.trim();
  if (!name || !BANK) return;
  start(name);
});
$('again').addEventListener('click', () => { start(state.name); window.scrollTo(0, 0); });
