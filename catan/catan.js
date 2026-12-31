'use strict';
const plateList = () => [...document.querySelectorAll('.plate')];
const wait = ms => new Promise(done => setTimeout(done, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let island = null;                       // the 3D view, once it has loaded
const lands = () => island && !calm;     // whether pieces drop in, with their sounds when they land

/* ---------- Rules ---------- */
const LIMITS = { r: 15, s: 5, c: 4, k: 20, v: 5 }; // pieces and cards in the box
// key, button, full name, note, sound
const PIECES = [
  ['r', 'Road', 'Longest road', 'Roads in one unbroken line', 'road'],
  ['s', 'Settlement', 'Settlements', '1 point each', 'settlement'],
  ['c', 'City', 'Cities', '2 points each', 'city'],
  ['k', 'Knight', 'Knights played', '', 'knight'],
  ['v', 'Point card', 'Victory point cards', '1 point each', 'card']
];
const AWARDS = [['road', 'r', 5, 'Longest Road'], ['army', 'k', 3, 'Largest Army']];
const canAdd = (p, k, i) => p[k][i] < LIMITS[k] && (k !== 'c' || p.s[i] > 0); // a city replaces a settlement
const canRemove = (p, k, i) => p[k][i] > 0 && (k !== 'c' || p.s[i] < LIMITS.s);
const step = (k, i, by) => play => { play[k][i] += by; if (k === 'c') play.s[i] -= by; };

// The card goes to whoever leads alone with enough. The holder keeps it on a tie; if others tie, nobody has it.
function holder(counts, now, least) {
  const list = counts.slice(0, state.n), most = Math.max(...list);
  if (most < least) return -1;
  if (now >= 0 && list[now] === most) return now;
  return list.indexOf(most) === list.lastIndexOf(most) ? list.indexOf(most) : -1;
}

/* ---------- Drawing ---------- */
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = (n, face, pip) => `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="18" fill="${face}"/>${
  PIPS[n].map(k => `<circle cx="${26 + k % 3 * 24}" cy="${26 + Math.floor(k / 3) * 24}" r="10" fill="${pip}"/>`).join('')}</svg>`;

function draw() {
  const plates = Array.from({ length: state.n }, (_, i) => {
    const has = PIECES.map(([k]) => { const s = el('span', {}, icon(k), el('b')); s.dataset.k = k; return s; });
    const plate = el('button', { type: 'button', className: 'plate', onclick: () => tapPlayer(i) },
      el('span', { className: 'hex' }), el('bdi', { className: 'who' }), el('span', { className: 'has' }, ...has), el('span', { className: 'track' }, el('i')));
    paint(plate, state.colors[i]);
    return plate;
  });
  $('west').replaceChildren(...plates.slice(0, Math.ceil(state.n / 2)));
  $('east').replaceChildren(...plates.slice(Math.ceil(state.n / 2)));
  $('build').replaceChildren(...PIECES.map(([k, label]) => {
    const b = el('button', { type: 'button', onclick: () => build(k) }, el('span', { className: 'top' }, icon(k), el('span')), el('small', { textContent: label }));
    b.dataset.k = k;
    return b;
  }));
  refresh();
}

let drawnTurn = null;
function update() {
  const p = state.play, scores = allScores(), turn = p.turn, own = state.ownDice;
  plateList().forEach((plate, i) => {
    const hex = plate.querySelector('.hex'), was = hex.textContent, gain = scores[i] - was;
    hex.textContent = scores[i];
    if (was !== '' && gain) {
      const tag = el('span', { className: `gain${gain < 0 ? ' less' : ''}`, textContent: gain > 0 ? `+${gain}` : `−${-gain}` });
      plate.querySelectorAll('.gain').forEach(old => old.remove());
      plate.append(tag);
      setTimeout(() => tag.remove(), 1400);
    }
    plate.querySelector('.who').textContent = nameOf(i);
    plate.querySelector('.track').hidden = !state.target;
    plate.querySelector('.track i').style.setProperty('--w', `${Math.min(100, scores[i] / state.target * 100)}%`);
    for (const [k] of PIECES) {
      const span = plate.querySelector(`[data-k=${k}]`), award = k === 'r' && p.road === i || k === 'k' && p.army === i;
      span.hidden = !p[k][i] || k === 'r' && p.r[i] < 2;
      span.lastChild.textContent = p[k][i];
      span.classList.toggle('award', award);
    }
    plate.classList.toggle('now', i === turn);
    plate.setAttribute('aria-label', turn < 0 ? `${nameOf(i)} goes first`
      : `${nameOf(i)}: ${scores[i]}${state.target ? ` of ${state.target}` : ''} points${i === turn ? ', playing now' : ''}. Change pieces`);
  });

  // This turn
  const now = $('now'), waiting = turn < 0, begun = Math.max(...scores) > 2;
  $('hint').hidden = !waiting;
  $('build').hidden = waiting;
  $('hint').textContent = begun ? 'Tap the player whose turn it is' : 'Tap a player, or let us pick';
  const say = (...words) => { if ($('now-text').textContent !== words.map(w => w.textContent || w).join('')) $('now-text').replaceChildren(...words); };
  if (waiting) {
    for (const name of ['--c', '--ink', '--edge']) now.style.removeProperty(name);
    say(begun ? 'Whose turn is it?' : 'Who goes first?');
  } else {
    paint(now, state.colors[turn]);
    paint($('build'), state.colors[turn]);
    say(el('bdi', { textContent: nameOf(turn) }), '’s turn');
    for (const [k, label, name] of PIECES) {
      const b = $('build').querySelector(`[data-k=${k}]`);
      b.querySelector('.top span').textContent = p[k][turn];
      b.disabled = !canAdd(p, k, turn);
      b.setAttribute('aria-label', `${label}: add one for ${nameOf(turn)}. ${name}: ${p[k][turn]}`);
    }
  }
  const showLast = !waiting && p.rolled && state.last;
  $('last').hidden = !showLast;
  if (showLast) $('last').innerHTML = `${die(state.last[0], '#fff4d8', '#10242f')}${die(state.last[1], '#fff4d8', '#10242f')}<span>${state.last[0] + state.last[1]}</span>`;
  const go = waiting ? ['dice', 'Pick for us'] : p.rolled || own ? ['next', 'End turn'] : ['dice', 'Roll'];
  $('go').replaceChildren(icon(go[0]), go[1]);
  if (drawnTurn !== turn) { now.classList.remove('swap'); void now.offsetWidth; now.classList.add('swap'); drawnTurn = turn; }
  if (island && showing !== 'title' && !settling) island.sync(picture());
}

// What the island shows. The day runs from morning to dusk as the leader closes in on the winning point.
function picture() {
  const p = state.play, goal = state.target || 10;
  return { n: state.n, colors: state.colors.slice(0, state.n).map(c => COLORS[c][1]), s: p.s, c: p.c, v: p.v, r: p.r, k: p.k, road: p.road, army: p.army,
    day: state.won ? 1 : Math.min(1, Math.max(0, (Math.max(...allScores()) - 2) / Math.max(1, goal - 2))) * .92 };
}
const EXAMPLE = { n: 4, colors: [0, 1, 6, 7].map(c => COLORS[c][1]), s: [3, 2, 3, 2], c: [1, 2, 1, 1], v: six(0), r: [6, 4, 3, 5], k: [2, 0, 3, 1], road: 0, army: 2, day: 1 };
const EMPTY = { ...EXAMPLE, s: six(0), c: six(0), r: six(0), k: six(0), road: -1, army: -1, day: 0 };

let newsTimer = 0;
function news(title, text, stay = 3600) {
  $('news').replaceChildren(el('strong', { textContent: title }), el('span', { textContent: text }));
  $('news').classList.add('on');
  clearTimeout(newsTimer);
  newsTimer = setTimeout(() => $('news').classList.remove('on'), stay);
}

/* ---------- Turns ---------- */
function tapPlayer(i) {
  if (picking1) return;
  if (state.play.turn < 0) giveTurn(i); else openPieces(i);
}
function giveTurn(i) {
  remember();
  state.play.turn = i;
  state.play.rolled = false;
  refresh();
  keepAwake();
  play('turn');
  if (island) island.turn(i);
  findWinner(i, allScores());
}
let picking1 = false;
async function pickFirst() {
  const lucky = Math.floor(Math.random() * state.n), steps = calm ? 0 : state.n * Math.ceil(9 / state.n) + lucky;
  picking1 = true;
  $('go').disabled = true;
  for (let s = 0; s <= steps && steps; s++) {
    plateList().forEach((plate, i) => plate.classList.toggle('picked', i === s % state.n));
    play('tick', s / steps);
    await wait(60 + 300 * (s / steps) ** 3);
  }
  plateList().forEach(plate => plate.classList.remove('picked'));
  picking1 = false;
  $('go').disabled = false;
  giveTurn(lucky);
}
function build(k) {
  const i = state.play.turn;
  change(i, step(k, i, 1));
  if (k === 'r' && !state.knowsRoads) {
    state.knowsRoads = true;
    save();
    news('Count your longest line', 'Tap Road only when it makes your unbroken road longer.');
  }
}

let rolling = false, clearRoll = 0;
async function rollDice() {
  if (rolling) return;
  rolling = true;
  $('go').disabled = true;
  hideRoll();
  const i = state.play.turn, throwDie = () => 1 + Math.floor(Math.random() * 6), dice = [throwDie(), throwDie()], total = dice[0] + dice[1], box = $('roll');
  const [, fill, ink] = COLORS[state.colors[i]];
  keepAwake();
  box.className = '';
  box.innerHTML = island ? '' : `<div class="dice">${die(dice[0], '#fff4d8', '#10242f')}${die(dice[1], fill, ink)}</div>`;
  if (island) await Promise.race([island.roll(dice, fill, ink, i < Math.ceil(state.n / 2)), wait(4000)]);
  else { box.hidden = false; play('clack', 1); await wait(calm ? 0 : 550); play('clack', .7); }
  state.last = dice;
  state.rolls.push(total);
  state.play.rolled = true;
  rolling = false;
  refresh();
  setTimeout(() => { $('go').disabled = false; }, 350); // so a hurried second tap on Roll doesn't end the turn
  box.classList.add('on');
  box.append(el('b', { textContent: total }));
  if (total === 7) {
    news('Move the robber', 'More than 7 cards? Discard half.', 6000);
    play('robber');
    if (island) island.storm();
  } else play('total', total);
  box.hidden = false;
  if (navigator.vibrate) navigator.vibrate(total === 7 ? [60, 50, 140] : 30);
  clearRoll = setTimeout(hideRoll, total === 7 ? 2600 : 1900);
}
function hideRoll() {
  clearTimeout(clearRoll);
  $('roll').hidden = true;
  if (island) island.clearDice();
}
// The next tap anywhere clears the dice, and still does what it was meant to do
addEventListener('pointerdown', () => { if (!$('roll').hidden && !rolling) hideRoll(); }, true);
$('go').onclick = () => {
  const p = state.play;
  if (p.turn < 0) pickFirst();
  else if (p.rolled || state.ownDice) giveTurn((p.turn + 1) % state.n);
  else rollDice();
};

/* ---------- After every change ---------- */
function changed(i, before, old) {
  const p = state.play, more = PIECES.filter(([k]) => p[k].some((v, x) => v > old[k][x])), fewer = PIECES.some(([k]) => p[k].some((v, x) => v < old[k][x]));
  if (p.turn !== old.turn) { play('tick'); if (island) island.turn(p.turn); }
  for (const [k, , , , noise] of more) if (k === 'v' || !lands()) play(noise);
  if (!more.length && fewer) play('remove');
  AWARDS.forEach(([key, , , title], nth) => {
    if (p[key] === old[key]) return;
    setTimeout(() => {
      if (p[key] >= 0) { news(`${nameOf(p[key])} takes ${title}`, old[key] >= 0 ? `2 points from ${nameOf(old[key])}` : 'Worth 2 points'); play('award'); }
      else news(`Nobody has ${title}`, 'It goes to the next player who leads alone');
    }, lands() ? 1200 + nth * 600 : 100);
  });
  // Someone may reach the winning point during another player's turn
  const ready = allScores().findIndex((s, x) => state.target && !state.won && x !== p.turn && s >= state.target && before[x] < state.target);
  if (ready >= 0) {
    $('hold').dataset.player = ready;
    $('hold-title').textContent = `${nameOf(ready)} has ${scoreOf(ready)} points`;
    $('hold-turn').textContent = `Give ${nameOf(ready)} the turn`;
    $('hold').returnValue = '';
    $('hold').showModal();
  }
}
$('hold').addEventListener('close', () => { if ($('hold').returnValue === 'turn') giveTurn(+$('hold').dataset.player); });

/* ---------- One player's pieces ---------- */
function openPieces(i) {
  paint($('pieces'), state.colors[i]);
  $('pieces-name').textContent = nameOf(i);
  $('take-turn').textContent = `Give ${nameOf(i)} the turn`;
  $('take-turn').hidden = i === state.play.turn;
  $('take-turn').onclick = () => { $('pieces').close(); giveTurn(i); };
  drawPieces(i);
  $('pieces').showModal();
}
function drawPieces(i) {
  const p = state.play;
  $('pieces-score').textContent = `${scoreOf(i)}${state.target ? ` of ${state.target}` : ''} points`;
  // Redrawing replaces the buttons, so put keyboard focus back on the same one
  const focused = document.activeElement && document.activeElement.dataset.key;
  const button = (key, text, label, enabled, edit) => {
    const b = el('button', { type: 'button', textContent: text, disabled: !enabled, onclick: () => { change(i, edit); if ($('pieces').open) drawPieces(i); } });
    b.dataset.key = key;
    b.setAttribute('aria-label', label);
    return b;
  };
  $('pieces-rows').replaceChildren(...PIECES.map(([k, , name, text]) => {
    const award = AWARDS.find(([, piece]) => piece === k);
    const note = award ? p[award[0]] === i ? `${award[3]}, 2 points` : `${award[2]} or more for ${award[3]}` : text;
    return el('div', { className: 'piece' }, icon(k), el('div', {}, name, el('small', { textContent: note })), el('div', { className: 'step' },
      button(`${k}-`, '−', `${name}: remove one`, canRemove(p, k, i), step(k, i, -1)),
      el('b', { textContent: p[k][i] }),
      button(`${k}+`, '+', `${name}: add one`, canAdd(p, k, i), step(k, i, 1))));
  }));
  const again = focused && $('pieces-rows').querySelector(`[data-key="${focused}"]`);
  if (again) again.focus();
}

/* ---------- Menu, costs and dice history ---------- */
function drawQuiet() { $('quiet').replaceChildren(icon(state.sound ? 'sound' : 'mute'), el('span', { textContent: state.sound ? 'Sounds on' : 'Sounds off' })); $('quiet').setAttribute('aria-pressed', state.sound); }
$('open-menu').onclick = () => { drawQuiet(); $('menu').showModal(); };
$('quiet').onclick = () => { state.sound = !state.sound; save(); drawQuiet(); play('add'); };
for (const id of ['players', 'open-odds', 'open-costs', 'full', 'new']) $(id).addEventListener('click', () => $('menu').close());

const RESOURCES = { brick: ['Brick', '#b3512c'], lumber: ['Lumber', '#2c7a4b'], wool: ['Wool', '#7f9f8a'], grain: ['Grain', '#c98a12'], ore: ['Ore', '#5f6b78'] };
const COSTS = [['r', 'Road', { brick: 1, lumber: 1 }], ['s', 'Settlement', { brick: 1, lumber: 1, wool: 1, grain: 1 }], ['c', 'City', { ore: 3, grain: 2 }], ['v', 'Development card', { ore: 1, wool: 1, grain: 1 }]];
$('costs-list').replaceChildren(...COSTS.map(([k, name, cost]) => el('li', {}, icon(k), el('b', { textContent: name }),
  el('small', { textContent: Object.entries(cost).map(([what, n]) => `${n} ${RESOURCES[what][0].toLowerCase()}`).join(', ') }),
  el('span', { className: 'pay' }, ...Object.entries(cost).flatMap(([what, n]) => Array.from({ length: n }, () => { const i = icon(what); i.style.color = RESOURCES[what][1]; return i; }))))));
$('open-costs').onclick = () => $('costs').showModal();

$('open-odds').onclick = () => {
  const rolls = state.rolls, count = t => rolls.filter(r => r === t).length, totals = Array.from({ length: 11 }, (_, k) => k + 2);
  const chance = t => (6 - Math.abs(7 - t)) / 36, top = Math.max(1, ...totals.map(t => Math.max(count(t), chance(t) * rolls.length)));
  const about = t => `${t} came up ${count(t)} ${count(t) === 1 ? 'time' : 'times'}. By chance it would be about ${(chance(t) * rolls.length).toFixed(1)}.`;
  const best = Math.max(...totals.map(count)), often = totals.filter(t => count(t) === best);
  const intro = !rolls.length ? 'No rolls yet. Tap Roll on your turn and each total is counted here.'
    : `${rolls.length} ${rolls.length === 1 ? 'roll' : 'rolls'}. ${often.length > 3 ? 'No number stands out yet.' : `Most often: ${often.join(' and ')}.`}`;
  $('odds-text').textContent = intro;
  $('odds-chart').replaceChildren(...rolls.length ? [
    el('div', { className: 'bars' }, ...totals.map(t => {
      const b = el('button', { type: 'button' }, el('b', { textContent: count(t) || '' }), el('i'), el('span', { className: 'fair' }));
      b.style.setProperty('--share', count(t) / top);
      b.style.setProperty('--fair', chance(t) * rolls.length / top);
      b.setAttribute('aria-label', about(t));
      b.onpointerenter = b.onfocus = b.onclick = () => { $('odds-text').textContent = about(t); };
      return b;
    })),
    el('div', { className: 'totals' }, ...totals.map(t => el('span', { textContent: t }))),
    el('div', { className: 'key' }, el('span', {}, el('i'), 'Times rolled'), el('span', {}, el('i', { className: 'fair' }), 'Expected by chance'))
  ] : []);
  $('odds').showModal();
};

/* ---------- Sounds ---------- */
sounds.extend(({ note, bell, parts }) => {
  // A burst of filtered noise
  const rush = (at, length, level, type, from, to = from, q = 1) => {
    const { ctx, out, hiss } = parts(), source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), t = ctx.currentTime + .01 + at;
    source.buffer = hiss;
    source.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + Math.min(.01, length / 4));
    gain.gain.exponentialRampToValueAtTime(.0001, t + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random() * .5);
    source.stop(t + length + .02);
  };
  // Takes the edge off brassy notes
  const soft = cut => { const { ctx, out } = parts(), filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cut; filter.connect(out); return filter; };
  const knock = (f, at, level) => { note(f, { at, to: f * .55, length: .09, level, type: 'triangle' }); rush(at, .03, level * .6, 'bandpass', f * 4, f * 4, 1.5); };
  const thud = (at, level) => { note(150, { at, to: 55, length: .2, level, hold: .2 }); rush(at, .07, level * .7, 'lowpass', 700, 200); };
  return {
    clack(loud = 1) { knock(620 + Math.random() * 160, 0, .85 * loud); knock(980 + Math.random() * 200, .035, .5 * loud); },
    total(sum = 8) { bell(392 * 2 ** (sum / 12), 0, .5, .24); bell(392 * 2 ** ((sum + 7) / 12), .09, .7, .2); },
    settlement(quiet) { thud(0, quiet ? .35 : .75); knock(420, .03, quiet ? .15 : .35); if (!quiet) { bell(659, .12, .35, .2); bell(880, .21, .5, .2); } },
    city(quiet) { thud(0, quiet ? .4 : .85); knock(300, .04, .4); if (!quiet) [523, 659, 784, 1047].forEach((f, k) => bell(f, .12 + k * .08, .55, .18)); },
    road(quiet) { [520, 600, 700].slice(quiet ? 2 : 0).forEach((f, k) => knock(f, k * .075, .42)); },
    knight() { rush(0, .28, .3, 'bandpass', 2600, 7500, 3); [2093, 3136, 4699].forEach((f, k) => note(f, { at: .05 + k * .012, length: .6 - k * .12, level: .1 - k * .02 })); thud(.02, .3); },
    card() { rush(0, .11, .35, 'bandpass', 1800, 5200, 1.2); [784, 988, 1175, 1568].forEach((f, k) => bell(f, .09 + k * .07, .5, .15)); },
    award() {
      const into = soft(2600);
      [[392, 0, .13], [523, .14, .13], [659, .28, .13], [784, .42, .6]].forEach(([f, at, long]) => [1, 1.5, .5].forEach((k, n) => note(f * k, { at, length: long, level: [.26, .13, .16][n], type: 'sawtooth', hold: .6, attack: .02, into })));
      rush(.42, .7, .08, 'highpass', 6000, 9000);
    },
    robber() {
      const into = soft(900);
      [98, 104, 147].forEach(f => note(f, { to: f * .8, length: 1.3, level: .3, type: 'sawtooth', hold: .3, attack: .05, into }));
      rush(.05, 1.5, .5, 'lowpass', 420, 90);
      [330, 311, 233].forEach((f, k) => note(f, { at: .1 + k * .2, length: .4, level: .3, type: 'triangle', hold: .3 }));
    },
    turn() { bell(988, 0, .5, .26); bell(988, .17, .9, .24); },
    tick(far = 1) { knock(700 + 500 * far, 0, .5); },
    start() { // a wave, a ship's horn and bells
      const into = soft(1100);
      rush(0, 2, .3, 'lowpass', 260, 1500);
      [220, 330, 440].forEach((f, k) => note(f, { at: .1, length: 1.3, level: .2 - k * .04, type: 'sawtooth', hold: .6, attack: .12, into }));
      [659, 880, 1109, 1319].forEach((f, k) => bell(f, .8 + k * .12, .8, .16));
    },
    firework() { note(110, { to: 42, length: .3, level: .35, hold: .1 }); rush(0, .55, .3, 'lowpass', 2400, 260); for (let k = 0; k < 7; k++) rush(.22 + Math.random() * .7, .03, .12, 'highpass', 3500); }
  };
});

/* ---------- Title, table and winner ---------- */
let showing = 'title', settling = false; // settling: waiting for the first houses
// The part of the screen that the plates and buttons leave free for the island
function area() {
  const w = innerWidth, h = innerHeight, wide = w > h;
  if (showing === 'title') return wide ? { left: w * .43, top: h * .2, right: w - 6, bottom: h * .95 } : { left: -w * .2, top: h * .46, right: w * 1.2, bottom: h * .8 };
  if (showing === 'won') return wide ? { left: w * .1, top: h * .4, right: w * .9, bottom: h - 66 } : { left: -w * .12, top: h * .4, right: w * 1.12, bottom: h - 190 };
  const s = $('stage').getBoundingClientRect(), under = wide ? 12 : 0;
  return { left: s.left - under, right: s.right + under, top: s.top + (wide ? 44 : 50), bottom: s.bottom + (wide ? 2 : -4) };
}
function show(what) {
  showing = what;
  document.body.classList.toggle('on-title', what === 'title');
  document.body.classList.toggle('playing', what === 'table');
  if (island) island.show(what, area());
}

const returning = run({
  key: 'scorekeeper-catan',
  landscape: true,
  // Everyone starts with two settlements and two roads that don't touch
  blank: () => ({ s: six(2), c: six(0), v: six(0), r: six(1), k: six(0), road: -1, army: -1, turn: -1, rolled: false }),
  scoreOf: (p, i) => p.s[i] + p.c[i] * 2 + p.v[i] + (p.road === i ? 2 : 0) + (p.army === i ? 2 : 0),
  settle(p) { for (const [key, k, least] of AWARDS) p[key] = holder(p[k], p[key], least); },
  draw, update, changed,
  winner() { const { turn } = state.play; return turn >= 0 && scoreOf(turn) >= state.target ? turn : -1; },
  win(i) { setTimeout(() => celebrate(i), lands() ? 1000 : 0); }, // lets the last piece land first
  celebrated(i) {
    if (!island) return;
    $('win').classList.add('scenic');
    show('won');
    island.celebrate(i);
  },
  fresh: () => ({ rolls: [], last: null }),
  newGameText: 'Everyone goes back to 2 settlements. Names and colors stay.',
  // Games saved before roads, knights and turns were counted
  mend(s) {
    if (s.play.r) return;
    s.play.r = six(1);
    s.play.k = six(0);
    if (s.play.road >= 0) s.play.r[s.play.road] = 5;
    if (s.play.army >= 0) s.play.k[s.play.army] = 3;
    s.play.turn = -1;
    s.play.rolled = false;
    s.history = [];
  },
  // A game saved before CATAN had its own page
  legacy: old => old && old.games && old.mode === 'catan' ? { n: old.n, names: old.names, sound: old.sound, ...old.games.catan } : null
}, { n: 3, colors: [0, 1, 7, 6, 2, 3], target: 10, rolls: [], last: null, ownDice: false });

$('app-dice').checked = !state.ownDice;
$('app-dice').onchange = e => { state.ownDice = !e.target.checked; refresh(); };
$('win').addEventListener('close', () => { if (showing === 'won') { show('table'); refresh(); } $('win').classList.remove('scenic'); });

const inProgress = returning && (state.play.turn >= 0 || Math.max(...allScores()) > 2);
if (inProgress) {
  $('title-press').textContent = 'Press to continue';
  $('title-saved').textContent = allScores().map((s, i) => `${nameOf(i)} ${s}`).join(', ');
}
let started = false;
$('title').onclick = () => {
  if (started) return;
  started = true;
  play('start');
  // On a phone, fill the screen and turn it sideways where the browser allows it
  if (enterFull && !isFull() && !$('full').hidden && matchMedia('(pointer: coarse)').matches) goFull().catch(() => {});
  if (inProgress) return enter();
  openSetup();
  $('setup').addEventListener('close', enter, { once: true });
};
// From the title to the table: the example town makes way, morning comes and the players' first houses land
async function enter() {
  $('game').inert = false;
  if (inProgress || !lands()) { show('table'); refresh(); return; }
  show('table');
  island.sync({ ...picture(), ...EMPTY, n: state.n, colors: picture().colors });
  settling = true;
  await wait(1300);
  settling = false;
  refresh();
}

/* ---------- The 3D island ---------- */
import('/catan/island.js').then(({ buildIsland }) => {
  const made = buildIsland($('island'));
  made.onSound = (what, ...more) => play(what, ...more);
  island = made;
  island.sync(showing === 'title' && !inProgress ? EXAMPLE : { ...picture(), ...(showing === 'title' ? { day: 1 } : {}) }, false);
  island.show(showing, area(), { jump: true });
  island.start();
  document.body.classList.add('has-island');
}).catch(() => {
  // No 3D on this device: a flat picture and simple dice instead
  document.body.classList.add('flat');
  document.body.append(el('script', { src: '/catan/scene.js' }));
});
const place = () => { if (island) island.show(showing, area()); };
new ResizeObserver(place).observe($('stage'));
addEventListener('resize', place);

// Drag the island to look around it
let grip = null;
$('stage').onpointerdown = e => { grip = e.clientX; $('stage').setPointerCapture(e.pointerId); };
$('stage').onpointermove = e => { if (grip === null || !island) return; island.drag((grip - e.clientX) / 220, true); grip = e.clientX; };
$('stage').onpointerup = $('stage').onpointercancel = () => { grip = null; if (island) island.drag(0, false); };
