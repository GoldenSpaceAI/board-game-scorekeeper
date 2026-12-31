'use strict';
const COLORS = ['#b3382c', '#1f5fa8', '#2c7a4b', '#8a5a00', '#6b4a9e', '#0f7380'];
const KEY = 'scorekeeper';
const $ = id => document.getElementById(id);

const state = { n: 2, names: Array(6).fill(''), scores: Array(6).fill(0), target: 0, flip: false, history: [] };
let firstRun = true;
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) { Object.assign(state, saved); firstRun = false; }
} catch { /* storage unavailable: play without saving */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } };
const nameOf = i => state.names[i].trim() || `Player ${i + 1}`;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function drawBoard() {
  const board = $('board');
  board.dataset.n = state.n;
  board.classList.toggle('flip', state.flip);
  board.replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const tap = el('button', { type: 'button', className: 'tap', onclick: () => change(i, 1) },
      el('span', { className: 'name' }), el('span', { className: 'score' }));
    const minus = el('button', { type: 'button', className: 'minus', textContent: '−', onclick: () => change(i, -1) });
    const panel = el('section', { className: 'panel' }, tap, minus);
    panel.style.setProperty('--c', COLORS[i]);
    return panel;
  }));
  update();
}

function update(popped) {
  [...$('board').children].forEach((panel, i) => {
    const score = panel.querySelector('.score');
    panel.querySelector('.name').textContent = nameOf(i);
    score.textContent = state.scores[i];
    panel.querySelector('.tap').setAttribute('aria-label', `${nameOf(i)}: ${state.scores[i]}. Add a point`);
    const minus = panel.querySelector('.minus');
    minus.setAttribute('aria-label', `Remove a point from ${nameOf(i)}`);
    minus.disabled = state.scores[i] === 0;
    if (i === popped) { score.classList.remove('pop'); void score.offsetWidth; score.classList.add('pop'); }
  });
  $('undo').disabled = !state.history.length;
  save();
}

function change(i, by) {
  if (state.scores[i] + by < 0) return;
  state.scores[i] += by;
  state.history.push([i, by]);
  if (state.history.length > 200) state.history.shift();
  if (navigator.vibrate) navigator.vibrate(15);
  update(i);
  keepAwake();
  if (by > 0 && state.target && state.scores[i] === state.target) {
    ask(`${nameOf(i)} wins!`, `First to ${state.target} points.`, 'Keep playing');
  }
}

function ask(title, text, no) {
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-no').textContent = no;
  $('ask').returnValue = '';
  $('ask').showModal();
}
$('ask').addEventListener('close', () => {
  if ($('ask').returnValue !== 'yes') return;
  state.scores.fill(0);
  state.history = [];
  update();
});

// Close by script so the dialogs also work in sandboxed previews
for (const b of document.querySelectorAll('dialog button[value]')) {
  b.addEventListener('click', e => { e.preventDefault(); b.closest('dialog').close(b.value); });
}

$('undo').onclick = () => {
  const last = state.history.pop();
  if (!last) return;
  state.scores[last[0]] -= last[1];
  update(last[0]);
};
$('new').onclick = () => ask('Start a new game?', 'All scores go back to 0. Player names stay.', 'Cancel');

function drawSetup() {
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
    const row = el('div', { className: 'field' }, el('i'), input);
    row.style.setProperty('--c', COLORS[i]);
    return row;
  }));
}
function setCount(n) {
  state.n = n;
  state.scores.fill(0, n);
  state.history = state.history.filter(([i]) => i < n);
  drawSetup();
  drawBoard();
  $('counts').children[n - 2].focus();
}
function openSetup() {
  $('target').value = state.target || '';
  $('flip').checked = state.flip;
  drawSetup();
  $('setup').showModal();
}
$('players').onclick = openSetup;
$('target').oninput = e => { state.target = Math.max(0, Math.floor(+e.target.value) || 0); save(); };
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
