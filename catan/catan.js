'use strict';
const table = $('table');
const LIMITS = { s: 5, c: 4, v: 5 }; // pieces and cards in the box

const canAdd = {
  s: (p, i) => p.s[i] < LIMITS.s,
  c: (p, i) => p.c[i] < LIMITS.c && p.s[i] > 0, // a city replaces a settlement
  v: (p, i) => p.v[i] < LIMITS.v
};
const canRemove = {
  s: (p, i) => p.s[i] > 0,
  c: (p, i) => p.c[i] > 0 && p.s[i] < LIMITS.s,
  v: (p, i) => p.v[i] > 0
};
const step = (k, i, by) => play => { play[k][i] += by; if (k === 'c') play.s[i] -= by; };
const award = (k, i) => play => { play[k] = play[k] === i ? -1 : i; };

const PIECES = [['s', 'Settlement', 'Settlements', '1 point each'], ['c', 'City', 'Cities', '2 points each'], ['v', 'Card', 'Victory point cards', '1 point each']];
const AWARDS = [['road', 'Road', 'Longest Road', '2 points, 5+ roads'], ['army', 'Army', 'Largest Army', '2 points, 3+ knights']];

function draw() {
  table.dataset.n = state.n;
  table.replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const quick = (k, label, onclick) => {
      const b = el('button', { type: 'button', onclick }, icon(k), el('span'), el('small', { textContent: label }));
      b.dataset.k = k;
      return b;
    };
    const card = el('section', { className: 'card' }, el('div', { className: 'inner' },
      el('button', { type: 'button', className: 'head', onclick: () => openPieces(i) },
        el('span', { className: 'hex' }), el('span', { className: 'who' }), el('span', { className: 'track' }, el('i'))),
      el('div', { className: 'quick' },
        ...PIECES.map(([k, label]) => quick(k, label, () => change(i, step(k, i, 1)))),
        ...AWARDS.map(([k, label]) => quick(k, label, () => change(i, award(k, i)))))));
    paint(card, state.colors[i]);
    return card;
  }));
  refresh();
}

function update(popped) {
  const p = state.play;
  [...table.children].forEach((card, i) => {
    const score = scoreOf(i), hex = card.querySelector('.hex');
    hex.textContent = score;
    card.querySelector('.who').textContent = nameOf(i);
    card.querySelector('.head').setAttribute('aria-label',
      `${nameOf(i)}: ${score}${state.target ? ` of ${state.target}` : ''} points. Change pieces`);
    card.querySelector('.track').hidden = !state.target;
    card.querySelector('.track i').style.setProperty('--w', `${Math.min(100, score / state.target * 100)}%`);
    for (const [k, , name] of PIECES) {
      const b = card.querySelector(`[data-k=${k}]`);
      b.children[1].textContent = p[k][i];
      b.disabled = !canAdd[k](p, i);
      b.setAttribute('aria-label', `${name}: ${p[k][i]}. Add one for ${nameOf(i)}`);
    }
    for (const [k, , name] of AWARDS) {
      const b = card.querySelector(`[data-k=${k}]`);
      b.setAttribute('aria-pressed', p[k] === i);
      b.setAttribute('aria-label', `${name} for ${nameOf(i)}`);
    }
    if (i === popped) { hex.classList.remove('pop'); void hex.offsetWidth; hex.classList.add('pop'); }
  });
}

// Tapping a player's score opens the full list, where pieces can also be taken away
function openPieces(i) {
  paint($('pieces'), state.colors[i]);
  $('pieces-name').textContent = nameOf(i);
  drawPieces(i);
  $('pieces').showModal();
}
function drawPieces(i) {
  const p = state.play;
  $('pieces-score').textContent = `${scoreOf(i)}${state.target ? ` of ${state.target}` : ''} points`;
  // Redrawing replaces the buttons, so put keyboard focus back on the same one
  const focused = document.activeElement && document.activeElement.dataset.key;
  const button = (key, text, label, enabled, edit) => {
    const b = el('button', { type: 'button', textContent: text, disabled: !enabled,
      onclick: () => { change(i, edit); if ($('pieces').open) drawPieces(i); } });
    b.dataset.key = key;
    b.setAttribute('aria-label', label);
    return b;
  };
  const row = (key, title, note, control) =>
    el('div', { className: 'piece' }, icon(key), el('div', {}, title, el('small', { textContent: note })), control);
  $('pieces-rows').replaceChildren(
    ...PIECES.map(([k, , name, note]) => row(k, name, note, el('div', { className: 'step' },
      button(`${k}-`, '−', `${name}: remove one`, canRemove[k](p, i), step(k, i, -1)),
      el('b', { textContent: p[k][i] }),
      button(`${k}+`, '+', `${name}: add one`, canAdd[k](p, i), step(k, i, 1))))),
    ...AWARDS.map(([k, , name, note]) => {
      const holder = p[k], mine = holder === i;
      const b = button(k, mine ? 'Has it' : holder < 0 ? 'Give' : 'Take', `${name} for ${nameOf(i)}`, true, award(k, i));
      b.className = 'award';
      b.setAttribute('aria-pressed', mine);
      return row(k, name, !mine && holder >= 0 ? `${nameOf(holder)} has it` : note, b);
    }));
  const again = focused && $('pieces-rows').querySelector(`[data-key="${focused}"]`);
  if (again) again.focus();
}

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (n, face, pip) => `<svg viewBox="0 0 100 100"><rect x="4" y="4" width="92" height="92" rx="18" fill="${face}"/>${
  PIPS[n].map(k => `<circle cx="${26 + k % 3 * 24}" cy="${26 + Math.floor(k / 3) * 24}" r="9" fill="${pip}"/>`).join('')}</svg>`;
let rolling = 0;
$('dice').onclick = () => {
  clearTimeout(rolling);
  const throwDie = () => 1 + Math.floor(Math.random() * 6);
  const a = throwDie(), b = throwDie(), box = $('roll');
  const faces = tumbling => `<div class="dice${tumbling ? ' rolling' : ''}">${die(a, '#fff4d8', '#10242f')}${die(b, '#c04a3b', '#fff')}</div>`;
  box.innerHTML = faces(true);
  box.hidden = false;
  keepAwake();
  rolling = setTimeout(() => {
    box.innerHTML = `${faces(false)}<b>${a + b}</b>${a + b === 7 ? '<p>Move the robber</p>' : ''}`;
    $('dice').querySelector('span').textContent = `Roll · ${a + b}`;
    if (navigator.vibrate) navigator.vibrate(30);
    rolling = setTimeout(() => { box.hidden = true; }, 1900);
  }, 550);
};

const returning = run({
  key: 'scorekeeper-catan',
  landscape: true,
  // Everyone starts with two settlements on the board
  blank: () => ({ s: six(2), c: six(0), v: six(0), road: -1, army: -1 }),
  scoreOf: (p, i) => p.s[i] + p.c[i] * 2 + p.v[i] + (p.road === i ? 2 : 0) + (p.army === i ? 2 : 0),
  draw, update,
  newGameText: 'Everyone goes back to 2 settlements. Names and colors stay.',
  // A game saved before CATAN had its own page
  legacy: old => old && old.games && old.mode === 'catan'
    ? { n: old.n, names: old.names, sound: old.sound, ...old.games.catan } : null
}, { n: 3, colors: [0, 1, 7, 6, 2, 3], target: 10 });

const playing = returning && state.history.length > 0;
if (playing) {
  $('title-press').textContent = 'Press to continue';
  $('title-saved').textContent = allScores().map((s, i) => `${nameOf(i)} ${s}`).join(' · ');
}
$('game').inert = true;
$('title').onclick = () => {
  if (document.body.classList.contains('leaving')) return;
  // On a phone, fill the screen and turn it sideways where the browser allows it
  if (enterFull && !isFull() && !$('full').hidden && matchMedia('(pointer: coarse)').matches) goFull().catch(() => {});
  $('game').inert = false;
  document.body.classList.remove('on-title');
  document.body.classList.add('leaving');
  setTimeout(() => {
    $('title').hidden = true;
    if (!playing) openSetup();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500);
};
