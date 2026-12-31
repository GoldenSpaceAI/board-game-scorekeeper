'use strict';
const WHITE = '#fff', DARK = '#1b1f26';
const COLORS = [
  ['Red', '#b3382c', WHITE], ['Blue', '#1f5fa8', WHITE], ['Green', '#2c7a4b', WHITE], ['Brown', '#8a5a00', WHITE],
  ['Purple', '#6b4a9e', WHITE], ['Teal', '#0f7380', WHITE], ['Orange', '#f08a2c', DARK], ['White', '#f3f1ea', DARK],
  ['Yellow', '#f2c230', DARK], ['Pink', '#b83a74', WHITE], ['Black', '#2d323b', WHITE], ['Sky blue', '#8cc8ee', DARK]
];
const KEY = 'scorekeeper';
const $ = id => document.getElementById(id);
const six = value => Array(6).fill(value);

// What each game counts. CATAN players start with two settlements on the board.
const start = {
  points: () => ({ scores: six(0) }),
  catan: () => ({ s: six(2), c: six(0), v: six(0), road: -1, army: -1 })
};
const LIMITS = { s: 5, c: 4, v: 5 };

const state = {
  mode: 'points', n: 2, names: six(''), flip: false, sound: true,
  games: {
    points: { play: start.points(), colors: [0, 1, 2, 3, 4, 5], target: 0, won: false, history: [] },
    catan: { play: start.catan(), colors: [0, 1, 7, 6, 2, 3], target: 10, won: false, history: [] }
  }
};
let firstRun = true;
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) {
    firstRun = false;
    for (const key of ['mode', 'n', 'names', 'flip', 'sound', 'games']) if (key in saved) state[key] = saved[key];
    if (saved.scores) { // saved by the version before CATAN mode
      Object.assign(state.games.points, { play: { scores: saved.scores }, target: saved.target || 0, won: !!saved.won });
    }
  }
} catch { /* storage unavailable: play without saving */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } };
const nameOf = i => state.names[i].trim() || `Player ${i + 1}`;
const game = () => state.games[state.mode];
const isCatan = () => state.mode === 'catan';

function scoreOf(i) {
  const p = game().play;
  if (!isCatan()) return p.scores[i];
  return p.s[i] + p.c[i] * 2 + p.v[i] + (p.road === i ? 2 : 0) + (p.army === i ? 2 : 0);
}
const allScores = () => Array.from({ length: state.n }, (_, i) => scoreOf(i));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}
function paint(node, color) {
  const [, fill, ink] = COLORS[color];
  node.style.setProperty('--c', fill);
  node.style.setProperty('--ink', ink);
  node.style.setProperty('--veil', ink === WHITE ? 'rgba(0,0,0,.25)' : 'rgba(27,31,38,.13)');
  node.style.setProperty('--cup', ink === WHITE ? '#ffd45c' : DARK);
}

function drawBoard() {
  const board = $('board');
  board.dataset.n = state.n;
  board.classList.toggle('flip', state.flip);
  board.classList.toggle('catan', isCatan());
  board.replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const tap = el('button', { type: 'button', className: 'tap', onclick: () => isCatan() ? openPieces(i) : addPoint(i, 1) },
      el('span', { className: 'name' }), el('span', { className: 'score' }), el('span', { className: 'goal' }));
    const panel = el('section', { className: 'panel' }, tap);
    if (isCatan()) tap.append(el('span', { className: 'have' }));
    else panel.append(el('button', { type: 'button', className: 'minus', textContent: '−', onclick: () => addPoint(i, -1) }));
    paint(panel, game().colors[i]);
    return panel;
  }));
  update();
}

function update(popped) {
  const { target, play } = game();
  const scores = allScores();
  if (!target || !scores.some(s => s >= target)) game().won = false;
  [...$('board').children].forEach((panel, i) => {
    const score = panel.querySelector('.score');
    panel.querySelector('.name').textContent = nameOf(i);
    score.textContent = scores[i];
    panel.querySelector('.goal').textContent = target ? `of ${target}` : '';
    panel.querySelector('.tap').setAttribute('aria-label',
      `${nameOf(i)}: ${scores[i]}. ${isCatan() ? 'Change pieces' : 'Add a point'}`);
    if (isCatan()) {
      panel.querySelector('.have').replaceChildren(
        ...['s', 'c', 'v'].map(k => el('span', {}, icon(k), String(play[k][i]))),
        ...['road', 'army'].filter(k => play[k] === i).map(k => el('span', {}, icon(k))));
    } else {
      const minus = panel.querySelector('.minus');
      minus.setAttribute('aria-label', `Remove a point from ${nameOf(i)}`);
      minus.disabled = scores[i] === 0;
    }
    if (i === popped) { score.classList.remove('pop'); void score.offsetWidth; score.classList.add('pop'); }
  });
  $('undo').disabled = !game().history.length;
  save();
}

// Every change goes through here, so undo, saving and winning work the same in each game
function change(i, edit) {
  const g = game();
  const before = scoreOf(i);
  g.history.push(JSON.stringify(g.play));
  if (g.history.length > 100) g.history.shift();
  edit(g.play);
  if (navigator.vibrate) navigator.vibrate(15);
  update(i);
  keepAwake();
  if (g.target && !g.won && scoreOf(i) > before && scoreOf(i) >= g.target) {
    if ($('pieces').open) $('pieces').close();
    celebrate(i);
  }
}
function addPoint(i, by) {
  if (scoreOf(i) + by >= 0) change(i, play => { play.scores[i] += by; });
}

function openPieces(i) {
  paint($('pieces'), game().colors[i]);
  $('pieces-name').textContent = nameOf(i);
  drawPieces(i);
  $('pieces').showModal();
}
function drawPieces(i) {
  const p = game().play;
  const { target } = game();
  $('pieces-score').textContent = `${scoreOf(i)}${target ? ` of ${target}` : ''} points`;
  // Redrawing replaces the buttons, so put keyboard focus back on the same one
  const focused = document.activeElement && document.activeElement.dataset.key;
  const act = edit => () => { change(i, edit); if ($('pieces').open) drawPieces(i); };
  const row = (key, title, note, control) =>
    el('div', { className: 'piece' }, icon(key), el('div', {}, title, el('small', { textContent: note })), control);
  const button = (key, text, label, enabled, edit) => {
    const b = el('button', { type: 'button', textContent: text, disabled: !enabled, onclick: act(edit) });
    b.dataset.key = key;
    b.setAttribute('aria-label', label);
    return b;
  };
  const stepper = (k, what, canAdd, canRemove, add, remove) => el('div', { className: 'step' },
    button(`${k}-`, '−', `Remove a ${what}`, canRemove, remove),
    el('b', { textContent: p[k][i] }),
    button(`${k}+`, '+', `Add a ${what}`, canAdd, add));
  const award = (key, title, note) => {
    const holder = p[key], mine = holder === i;
    const b = button(key, mine ? 'Has it' : holder < 0 ? 'Give' : 'Take', `${title} for ${nameOf(i)}`, true,
      play => { play[key] = mine ? -1 : i; });
    b.className = 'award';
    b.setAttribute('aria-pressed', mine);
    return row(key, title, !mine && holder >= 0 ? `${nameOf(holder)} has it` : note, b);
  };
  $('pieces-rows').replaceChildren(
    row('s', 'Settlements', '1 point each', stepper('s', 'settlement', p.s[i] < LIMITS.s, p.s[i] > 0,
      play => { play.s[i]++; }, play => { play.s[i]--; })),
    row('c', 'Cities', '2 points each', stepper('c', 'city',
      p.c[i] < LIMITS.c && p.s[i] > 0, p.c[i] > 0 && p.s[i] < LIMITS.s,
      play => { play.c[i]++; play.s[i]--; }, play => { play.c[i]--; play.s[i]++; })),
    row('v', 'Victory point cards', '1 point each', stepper('v', 'victory point card',
      p.v[i] < LIMITS.v, p.v[i] > 0, play => { play.v[i]++; }, play => { play.v[i]--; })),
    award('road', 'Longest Road', '2 points, 5+ roads'),
    award('army', 'Largest Army', '2 points, 3+ knights'));
  if (focused) {
    const again = $('pieces-rows').querySelector(`[data-key="${focused}"]`);
    if (again) again.focus();
  }
}

function newGame() {
  Object.assign(game(), { play: start[state.mode](), won: false, history: [] });
  update();
}

function celebrate(i) {
  game().won = true;
  save();
  const win = $('win');
  const box = $('board').children[i].getBoundingClientRect();
  paint(win, game().colors[i]);
  win.style.setProperty('--x', `${box.x + box.width / 2}px`);
  win.style.setProperty('--y', `${box.y + box.height / 2}px`);
  $('win-title').textContent = `${nameOf(i)} won!`;
  $('standings').replaceChildren(...allScores()
    .map((score, p) => ({ score, p }))
    .sort((a, b) => b.score - a.score)
    .map(({ score, p }) => el('li', {}, el('span', { textContent: nameOf(p) }), el('b', { textContent: score }))));
  const rand = (min, max) => min + Math.random() * (max - min);
  $('confetti').replaceChildren(...Array.from({ length: 70 }, (_, k) => {
    const bit = el('i');
    bit.style.cssText = `--k:${['#ffd45c', '#fff', '#7fe3c4', '#ff9d8a', '#a9c8ff'][k % 5]};--l:${rand(0, 100)}%;` +
      `--t:${rand(2.2, 4.2)}s;--d:${rand(0, 1.8)}s;--s:${rand(-80, 80)}px;--r:${rand(360, 1080)}deg`;
    return bit;
  }));
  win.returnValue = '';
  win.classList.add('fresh');
  setTimeout(() => win.classList.remove('fresh'), 700);
  win.showModal();
  if (navigator.vibrate) navigator.vibrate([80, 60, 80, 60, 250]);
  if (state.sound) playFanfare();
}
$('win').addEventListener('close', () => {
  stopFanfare();
  $('confetti').replaceChildren();
  if ($('win').returnValue === 'new') newGame();
  if ($('win').returnValue === 'undo') $('undo').click();
});

// The fanfare is synthesized, so there is no audio file to load
let audio = null, volume = null;
function playFanfare() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio = audio || new Ctx();
  audio.resume();
  const start = audio.currentTime + 0.05;
  volume = audio.createGain();
  volume.gain.value = 0.5;
  const soften = audio.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 3200;
  soften.connect(volume).connect(audio.destination);
  const note = (freq, at, length, level, type = 'sawtooth') => {
    const osc = audio.createOscillator(), gain = audio.createGain(), t = start + at;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.02);
    gain.gain.setValueAtTime(level, t + length * 0.6);
    gain.gain.linearRampToValueAtTime(0, t + length);
    osc.connect(gain).connect(soften);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };
  // Brass call: C C C E, G, E, then a held C major chord with sparkle on top
  [[523, 0, .13], [523, .15, .13], [523, .3, .13], [659, .45, .28], [784, .75, .28], [659, 1.05, .16]]
    .forEach(([f, at, len]) => { note(f, at, len, .22); note(f / 2, at, len, .14); });
  [262, 392, 523, 659, 784].forEach(f => note(f, 1.25, 1.6, .13));
  [1047, 1319, 1568, 2093, 1568, 2093, 2637].forEach((f, k) => note(f, 1.35 + k * .11, .22, .1, 'triangle'));
}
function stopFanfare() {
  if (volume) volume.gain.setTargetAtTime(0, audio.currentTime, 0.05);
}

function ask(title, text, no) {
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-no').textContent = no;
  $('ask').returnValue = '';
  $('ask').showModal();
}
$('ask').addEventListener('close', () => {
  if ($('ask').returnValue === 'yes') newGame();
});

// Close by script so the dialogs also work in sandboxed previews
for (const b of document.querySelectorAll('dialog button[value]')) {
  b.addEventListener('click', e => { e.preventDefault(); b.closest('dialog').close(b.value); });
}

$('undo').onclick = () => {
  const g = game();
  if (!g.history.length) return;
  const before = allScores();
  g.play = JSON.parse(g.history.pop());
  update(allScores().findIndex((s, i) => s !== before[i]));
};
$('new').onclick = () => ask('Start a new game?', isCatan()
  ? 'Everyone goes back to 2 settlements. Names and colors stay.'
  : 'All scores go back to 0. Names and colors stay.', 'Cancel');

let picking = -1; // the player whose color palette is open
function drawSetup() {
  for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === state.mode);
  $('mode-note').textContent = isCatan()
    ? 'Tap a player to add settlements, cities, cards and awards. Points are counted for you.'
    : 'Tap a player to add one point. Works for any game.';
  $('target').value = game().target || '';
  $('counts').replaceChildren(...[2, 3, 4, 5, 6].map(n => {
    const b = el('button', { type: 'button', textContent: n, onclick: () => setCount(n) });
    b.setAttribute('aria-pressed', n === state.n);
    b.setAttribute('aria-label', `${n} players`);
    return b;
  }));
  $('names').replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const input = el('input', {
      value: state.names[i], placeholder: `Player ${i + 1}`, maxLength: 20, autocomplete: 'off',
      oninput: () => { state.names[i] = input.value; update(); }
    });
    input.setAttribute('aria-label', `Name of player ${i + 1}`);
    const color = game().colors[i];
    const swatch = el('button', { type: 'button', className: 'swatch', textContent: '▾', onclick: () => {
      picking = picking === i ? -1 : i;
      drawSetup();
      $('names').querySelectorAll('.field .swatch')[i].focus();
    } });
    swatch.setAttribute('aria-label', `Color of player ${i + 1}: ${COLORS[color][0]}. Change`);
    swatch.setAttribute('aria-expanded', picking === i);
    paint(swatch, color);
    const box = el('div', {}, el('div', { className: 'field' }, swatch, input));
    if (picking === i) box.append(palette(i));
    return box;
  }));
}
function palette(i) {
  const { colors } = game();
  return el('div', { className: 'palette' }, ...COLORS.map(([name], c) => {
    const owner = colors.slice(0, state.n).indexOf(c);
    const b = el('button', { type: 'button', className: 'swatch', textContent: owner === i ? '✓' : '', onclick: () => {
      const other = colors.indexOf(c);
      if (other >= 0) colors[other] = colors[i]; // someone has it already: swap
      colors[i] = c;
      picking = -1;
      drawSetup();
      drawBoard();
      $('names').querySelectorAll('.field .swatch')[i].focus();
    } });
    b.title = name;
    b.setAttribute('aria-label', owner >= 0 && owner !== i ? `${name}, swap with ${nameOf(owner)}` : name);
    paint(b, c);
    return b;
  }));
}
for (const b of $('modes').children) {
  b.onclick = () => { state.mode = b.dataset.mode; picking = -1; drawSetup(); drawBoard(); };
}
function setCount(n) {
  if (n === state.n) return;
  state.n = n;
  picking = -1;
  // Players who leave lose their points, so undo can't bring them back
  for (const mode of ['points', 'catan']) {
    const g = state.games[mode], blank = start[mode]();
    for (const key in blank) {
      if (Array.isArray(blank[key])) g.play[key].splice(n, 6, ...blank[key].slice(n));
      else if (g.play[key] >= n) g.play[key] = -1;
    }
    g.history = [];
  }
  drawSetup();
  drawBoard();
  $('counts').children[n - 2].focus();
}
function openSetup() {
  picking = -1;
  $('flip').checked = state.flip;
  $('sound').checked = state.sound;
  drawSetup();
  $('setup').showModal();
}
$('players').onclick = openSetup;
$('target').oninput = e => { game().target = Math.max(0, Math.floor(+e.target.value) || 0); game().won = false; update(); };
$('sound').onchange = e => { state.sound = e.target.checked; save(); };
$('flip').onchange = e => { state.flip = e.target.checked; $('board').classList.toggle('flip', state.flip); save(); };

// Safari on iPad still needs the webkit names; iPhone browsers may have neither
const root = document.documentElement;
const enterFull = root.requestFullscreen || root.webkitRequestFullscreen;
const exitFull = document.exitFullscreen || document.webkitExitFullscreen;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
$('full').onclick = async () => {
  if (!enterFull) return $('tip').showModal();
  try { await (isFull() ? exitFull.call(document) : enterFull.call(root)); } catch { $('tip').showModal(); }
};
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(type, () => { $('full').textContent = isFull() ? 'Exit full' : 'Full screen'; });
}
// Opened from the home screen, the app already fills the screen
$('full').hidden = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let lock = null;
async function keepAwake() {
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* unsupported */ }
}

drawBoard();
if (firstRun) openSetup();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
