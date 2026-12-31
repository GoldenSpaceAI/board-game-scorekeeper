'use strict';
// Used by both the points page and the CATAN page. Each page calls run() with its own rules.
const WHITE = '#fff', DARK = '#1b1f26';
const COLORS = [
  ['Red', '#b3382c', WHITE], ['Blue', '#1f5fa8', WHITE], ['Green', '#2c7a4b', WHITE], ['Brown', '#8a5a00', WHITE],
  ['Purple', '#6b4a9e', WHITE], ['Teal', '#0f7380', WHITE], ['Orange', '#f08a2c', DARK], ['White', '#f3f1ea', DARK],
  ['Yellow', '#f2c230', DARK], ['Pink', '#b83a74', WHITE], ['Black', '#2d323b', WHITE], ['Sky blue', '#8cc8ee', DARK]
];
const $ = id => document.getElementById(id);
const six = value => Array(6).fill(value);

document.body.insertAdjacentHTML('beforeend', `
<dialog id="ask" aria-labelledby="ask-title">
  <form method="dialog">
    <h1 id="ask-title"></h1>
    <p id="ask-text"></p>
    <div class="actions">
      <button value="no" id="ask-no"></button>
      <button value="yes" class="primary">New game</button>
    </div>
  </form>
</dialog>
<dialog id="win" aria-labelledby="win-title">
  <div id="confetti" aria-hidden="true"></div>
  <form method="dialog">
    <svg class="trophy" viewBox="0 0 96 96" aria-hidden="true"><path fill="none" stroke="var(--cup)" stroke-width="7" d="M27 20H11c0 18 7 27 20 28M69 20h16c0 18-7 27-20 28"/><path fill="var(--cup)" d="M25 10h46v24c0 17-9 28-23 28S25 51 25 34zM43 60h10v14H43zM29 74h38v12H29z"/></svg>
    <p class="congrats">Congratulations!</p>
    <h1 id="win-title"></h1>
    <ol id="standings"></ol>
    <button class="primary" value="new">New game</button>
    <div class="actions">
      <button value="keep">Keep playing</button>
      <button value="undo">Undo last tap</button>
    </div>
  </form>
</dialog>
<dialog id="tip" aria-labelledby="tip-title">
  <form method="dialog">
    <h1 id="tip-title">Full screen on this device</h1>
    <p>This browser can't switch to full screen. Open the browser's Share or menu button, choose Add to Home Screen, then open the app from there.</p>
    <button class="primary" value="ok">OK</button>
  </form>
</dialog>`);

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


let app;   // the page's rules: key, blank(), scoreOf(play, i), draw(), update(popped), newGameText
let state; // what is saved on this device

function run(rules, defaults) {
  app = rules;
  state = { n: 2, names: six(''), colors: [0, 1, 2, 3, 4, 5], sound: true, target: 0, won: false, history: [], play: app.blank(), ...defaults };
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(app.key)) || app.legacy(JSON.parse(localStorage.getItem('scorekeeper')));
  } catch { /* storage unavailable: play without saving */ }
  if (saved) Object.assign(state, saved);
  app.draw();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  return !!saved;
}
const save = () => { try { localStorage.setItem(app.key, JSON.stringify(state)); } catch { /* ignore */ } };
const nameOf = i => state.names[i].trim() || `Player ${i + 1}`;
const scoreOf = i => app.scoreOf(state.play, i);
const allScores = () => Array.from({ length: state.n }, (_, i) => scoreOf(i));

function refresh(popped) {
  if (!state.target || !allScores().some(s => s >= state.target)) state.won = false;
  app.update(popped);
  $('undo').disabled = !state.history.length;
  save();
}

// Every change goes through here, so undo, saving and winning work the same on each page
function change(i, edit) {
  const before = scoreOf(i);
  state.history.push(JSON.stringify(state.play));
  if (state.history.length > 100) state.history.shift();
  edit(state.play);
  if (navigator.vibrate) navigator.vibrate(15);
  refresh(i);
  keepAwake();
  if (state.target && !state.won && scoreOf(i) > before && scoreOf(i) >= state.target) {
    for (const open of document.querySelectorAll('dialog[open]')) open.close();
    celebrate(i);
  }
}
$('undo').onclick = () => {
  if (!state.history.length) return;
  const before = allScores();
  state.play = JSON.parse(state.history.pop());
  refresh(allScores().findIndex((s, i) => s !== before[i]));
};
function newGame() {
  Object.assign(state, { play: app.blank(), won: false, history: [] });
  refresh();
}
function ask(title, text, no) {
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-no').textContent = no;
  $('ask').returnValue = '';
  $('ask').showModal();
}
$('new').onclick = () => ask('Start a new game?', app.newGameText, 'Cancel');
$('ask').addEventListener('close', () => { if ($('ask').returnValue === 'yes') newGame(); });

function celebrate(i) {
  state.won = true;
  save();
  const win = $('win');
  const box = document.querySelectorAll('.panel, .card')[i].getBoundingClientRect();
  paint(win, state.colors[i]);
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


// Close by script so the dialogs also work in sandboxed previews
for (const b of document.querySelectorAll('dialog button[value]')) {
  b.addEventListener('click', e => { e.preventDefault(); b.closest('dialog').close(b.value); });
}

let picking = -1; // the player whose color palette is open
function drawSetup() {
  $('target').value = state.target || '';
  $('counts').replaceChildren(...[2, 3, 4, 5, 6].map(n => {
    const b = el('button', { type: 'button', textContent: n, onclick: () => setCount(n) });
    b.setAttribute('aria-pressed', n === state.n);
    b.setAttribute('aria-label', `${n} players`);
    return b;
  }));
  $('names').replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const input = el('input', {
      value: state.names[i], placeholder: `Player ${i + 1}`, maxLength: 20, autocomplete: 'off',
      oninput: () => { state.names[i] = input.value; refresh(); }
    });
    input.setAttribute('aria-label', `Name of player ${i + 1}`);
    const color = state.colors[i];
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
  const { colors } = state;
  return el('div', { className: 'palette' }, ...COLORS.map(([name], c) => {
    const owner = colors.slice(0, state.n).indexOf(c);
    const b = el('button', { type: 'button', className: 'swatch', textContent: owner === i ? '✓' : '', onclick: () => {
      const other = colors.indexOf(c);
      if (other >= 0) colors[other] = colors[i]; // someone has it already: swap
      colors[i] = c;
      picking = -1;
      drawSetup();
      app.draw();
      $('names').querySelectorAll('.field .swatch')[i].focus();
    } });
    b.title = name;
    b.setAttribute('aria-label', owner >= 0 && owner !== i ? `${name}, swap with ${nameOf(owner)}` : name);
    paint(b, c);
    return b;
  }));
}
function setCount(n) {
  if (n === state.n) return;
  state.n = n;
  picking = -1;
  // Players who leave lose their points, so undo can't bring them back
  const blank = app.blank();
  for (const key in blank) {
    if (Array.isArray(blank[key])) state.play[key].splice(n, 6, ...blank[key].slice(n));
    else if (state.play[key] >= n) state.play[key] = -1;
  }
  state.history = [];
  drawSetup();
  app.draw();
  $('counts').children[n - 2].focus();
}
function openSetup() {
  picking = -1;
  $('sound').checked = state.sound;
  drawSetup();
  $('setup').showModal();
}
$('players').onclick = openSetup;
$('target').oninput = e => { state.target = Math.max(0, Math.floor(+e.target.value) || 0); state.won = false; refresh(); };
$('sound').onchange = e => { state.sound = e.target.checked; save(); };

// Safari on iPad still needs the webkit names; iPhone browsers may have neither
const root = document.documentElement;
const enterFull = root.requestFullscreen || root.webkitRequestFullscreen;
const exitFull = document.exitFullscreen || document.webkitExitFullscreen;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function goFull() {
  await enterFull.call(root);
  if (app.landscape) try { await screen.orientation.lock('landscape'); } catch { /* only phones and tablets can turn */ }
}
$('full').onclick = async () => {
  if (!enterFull) return $('tip').showModal();
  try { await (isFull() ? exitFull.call(document) : goFull()); } catch { $('tip').showModal(); }
};
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(type, () => { ($('full').querySelector('span') || $('full')).textContent = isFull() ? 'Exit full' : 'Full screen'; });
}
// Opened from the home screen, the app already fills the screen
$('full').hidden = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let lock = null;
async function keepAwake() {
  if (lock && !lock.released) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* unsupported */ }
}
