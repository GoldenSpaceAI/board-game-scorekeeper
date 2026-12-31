'use strict';
const COLORS = ['#b3382c', '#1f5fa8', '#2c7a4b', '#8a5a00', '#6b4a9e', '#0f7380'];
const KEY = 'scorekeeper';
const $ = id => document.getElementById(id);

const state = { n: 2, names: Array(6).fill(''), scores: Array(6).fill(0), target: 0, flip: false, sound: true, won: false, history: [] };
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
      el('span', { className: 'name' }), el('span', { className: 'score' }), el('span', { className: 'goal' }));
    const minus = el('button', { type: 'button', className: 'minus', textContent: '−', onclick: () => change(i, -1) });
    const panel = el('section', { className: 'panel' }, tap, minus);
    panel.style.setProperty('--c', COLORS[i]);
    return panel;
  }));
  update();
}

function update(popped) {
  if (!state.target || !state.scores.some(s => s >= state.target)) state.won = false;
  [...$('board').children].forEach((panel, i) => {
    const score = panel.querySelector('.score');
    panel.querySelector('.name').textContent = nameOf(i);
    score.textContent = state.scores[i];
    panel.querySelector('.goal').textContent = state.target ? `of ${state.target}` : '';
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
  if (by > 0 && state.target && !state.won && state.scores[i] >= state.target) celebrate(i);
}

function newGame() {
  state.scores.fill(0);
  state.history = [];
  update();
}

function celebrate(i) {
  state.won = true;
  save();
  const win = $('win');
  const box = $('board').children[i].getBoundingClientRect();
  win.style.setProperty('--c', COLORS[i]);
  win.style.setProperty('--x', `${box.x + box.width / 2}px`);
  win.style.setProperty('--y', `${box.y + box.height / 2}px`);
  $('win-title').textContent = `${nameOf(i)} won!`;
  $('standings').replaceChildren(...state.scores.slice(0, state.n)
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
  $('sound').checked = state.sound;
  drawSetup();
  $('setup').showModal();
}
$('players').onclick = openSetup;
$('target').oninput = e => { state.target = Math.max(0, Math.floor(+e.target.value) || 0); state.won = false; update(); };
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
