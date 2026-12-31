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
const darker = hex => `rgb(${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * .68)).join()})`;
function paint(node, color) {
  const [, fill, ink] = COLORS[color];
  node.style.setProperty('--c', fill);
  node.style.setProperty('--ink', ink);
  node.style.setProperty('--edge', darker(fill));
  node.style.setProperty('--veil', ink === WHITE ? 'rgba(0,0,0,.25)' : 'rgba(27,31,38,.13)');
  node.style.setProperty('--cup', ink === WHITE ? '#ffd45c' : DARK);
}

// The page's rules. Always: key, blank(), scoreOf(play, i), draw(), update(popped), newGameText, legacy(old).
// If the page needs them: mend(state), settle(play), changed(i, before, old), winner(i), win(i), celebrated(i), fresh().
let app;
let state; // what is saved on this device

function run(rules, defaults) {
  app = rules;
  state = { n: 2, names: six(''), colors: [0, 1, 2, 3, 4, 5], sound: true, target: 0, won: false, history: [], play: app.blank(), ...defaults };
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(app.key)) || app.legacy(JSON.parse(localStorage.getItem('scorekeeper')));
  } catch { /* storage unavailable: play without saving */ }
  if (saved) Object.assign(state, saved);
  if (app.mend) app.mend(state);
  app.draw();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  return !!saved;
}
const save = () => { try { localStorage.setItem(app.key, JSON.stringify(state)); } catch { /* ignore */ } };
const play = (...sound) => { if (state.sound) sounds.play(...sound); };
const nameOf = i => state.names[i].trim() || `Player ${i + 1}`;
const scoreOf = i => app.scoreOf(state.play, i);
const allScores = () => Array.from({ length: state.n }, (_, i) => scoreOf(i));

function refresh(popped) {
  if (app.settle) app.settle(state.play);
  if (!state.target || !allScores().some(s => s >= state.target)) state.won = false;
  app.update(popped);
  $('undo').disabled = !state.history.length;
  save();
}

function remember() {
  state.history.push(JSON.stringify(state.play));
  if (state.history.length > 100) state.history.shift();
}
// Every change goes through here, so undo, saving and winning work the same on each page
function change(i, edit) {
  const before = allScores(), old = JSON.parse(JSON.stringify(state.play));
  remember();
  edit(state.play);
  if (navigator.vibrate) navigator.vibrate(15);
  refresh(i);
  keepAwake();
  if (!findWinner(i, before) && app.changed) app.changed(i, before, old);
}
function findWinner(i, before) {
  if (!state.target || state.won) return false;
  const winner = app.winner ? app.winner() : scoreOf(i) > before[i] && scoreOf(i) >= state.target ? i : -1;
  if (winner < 0) return false;
  state.won = true;
  save();
  for (const open of document.querySelectorAll('dialog[open]')) open.close();
  (app.win || celebrate)(winner);
  return true;
}
$('undo').onclick = () => {
  if (!state.history.length) return;
  const before = allScores(), old = state.play;
  state.play = JSON.parse(state.history.pop());
  if (app.settle) app.settle(state.play);
  const i = allScores().findIndex((s, k) => s !== before[k]);
  refresh(i);
  if (app.changed) app.changed(i, before, old);
};
function newGame() {
  Object.assign(state, { play: app.blank(), won: false, history: [] }, app.fresh ? app.fresh() : {});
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
  const win = $('win');
  const box = document.querySelectorAll('.panel, .plate')[i].getBoundingClientRect();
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
  play('win');
  if (app.celebrated) app.celebrated(i);
}
$('win').addEventListener('close', () => {
  sounds.hush();
  $('confetti').replaceChildren();
  if ($('win').returnValue === 'new') newGame();
  if ($('win').returnValue === 'undo') $('undo').click();
});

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
