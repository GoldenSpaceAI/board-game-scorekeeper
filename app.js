'use strict';
const board = $('board');

function draw() {
  board.dataset.n = state.n;
  board.classList.toggle('flip', state.flip);
  board.replaceChildren(...Array.from({ length: state.n }, (_, i) => {
    const tap = el('button', { type: 'button', className: 'tap', onclick: () => addPoint(i, 1) },
      el('span', { className: 'name' }), el('span', { className: 'score' }), el('span', { className: 'goal' }));
    const minus = el('button', { type: 'button', className: 'minus', textContent: '−', onclick: () => addPoint(i, -1) });
    const panel = el('section', { className: 'panel' }, tap, minus);
    paint(panel, state.colors[i]);
    return panel;
  }));
  refresh();
}

function update(popped) {
  [...board.children].forEach((panel, i) => {
    const score = panel.querySelector('.score'), minus = panel.querySelector('.minus');
    panel.querySelector('.name').textContent = nameOf(i);
    score.textContent = scoreOf(i);
    panel.querySelector('.goal').textContent = state.target ? `of ${state.target}` : '';
    panel.querySelector('.tap').setAttribute('aria-label', `${nameOf(i)}: ${scoreOf(i)}. Add a point`);
    minus.setAttribute('aria-label', `Remove a point from ${nameOf(i)}`);
    minus.disabled = scoreOf(i) === 0;
    if (i === popped) { score.classList.remove('pop'); void score.offsetWidth; score.classList.add('pop'); }
  });
}
function addPoint(i, by) {
  if (scoreOf(i) + by >= 0) change(i, play => { play.scores[i] += by; });
}

const returning = run({
  key: 'scorekeeper-points',
  blank: () => ({ scores: six(0) }),
  scoreOf: (play, i) => play.scores[i],
  draw, update,
  newGameText: 'All scores go back to 0. Names and colors stay.',
  // Games saved before the two pages were split
  legacy(old) {
    if (!old) return null;
    const { n, names, flip, sound = true } = old;
    if (old.scores) return { n, names, flip, sound, target: old.target, won: !!old.won, play: { scores: old.scores } };
    return { n, names, flip, sound, ...old.games.points };
  }
}, { flip: false });

$('flip').checked = state.flip;
$('flip').onchange = e => { state.flip = e.target.checked; board.classList.toggle('flip', state.flip); save(); };
if (!returning) openSetup();
