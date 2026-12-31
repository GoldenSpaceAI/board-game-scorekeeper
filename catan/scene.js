'use strict';
// Draws the title picture: a harbor town on hex-shaped cliffs at night. All artwork here is original.
(() => {
  const R = 74, SQUASH = 0.56, OX = 1090, OY = 610;
  const at = (q, r) => [OX + 1.5 * R * q, OY + Math.sqrt(3) * R * (r + q / 2) * SQUASH];
  const corner = (x, y, k, size = R) => [x + size * Math.cos(k * Math.PI / 3), y + size * Math.sin(k * Math.PI / 3) * SQUASH];
  const poly = (points, fill, extra = '') => `<polygon points="${points.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="${fill}" ${extra}/>`;
  const down = (p, h) => [p[0], p[1] + h];

  // [top, right side, front, left side]
  const LAND = {
    grass: ['#4f9277', '#1f4d4a', '#2c6459', '#397a68'],
    wood: ['#2f7362', '#173f41', '#21524d', '#2a6559'],
    rock: ['#8193a1', '#35485a', '#4a6072', '#5e7586'],
    sand: ['#d9bd8b', '#7a6a58', '#a08a6c', '#bba27c']
  };
  const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0h6v8h-6z" fill="#3b2d2b"/><path d="M0-46 16-14H8L20 2H-20L-8-14h-8z" fill="#174844"/><path d="M0-46 16-14H8L20 2H0z" fill="#0f3638"/></g>`;
  const house = (x, y, s, roof) => `<g transform="translate(${x} ${y}) scale(${s})">` +
    '<path d="M-22-18 0-8V16L-22 5z" fill="#f0dfc0"/><path d="M0-8 26-20V4L0 16z" fill="#bda98b"/>' +
    `<path d="M-22-18-10-38 16-49 26-20 0-8z" fill="${roof}"/><path d="M-22-18-10-38 0-8z" fill="#f0dfc0"/>` +
    '<path class="lit" d="M6-6l6-3v9l-6 3zM16-10l6-3v9l-6 3zM-14-9l7 3v9l-7-3z" fill="#ffc65c"/></g>';
  const lighthouse = (x, y) => `<g transform="translate(${x} ${y})">` +
    '<g class="beam"><path d="M0-150-900-265V-60z" fill="url(#beam)"/></g>' +
    '<path d="M-19 6-12-132h24L19 6q-19 9-38 0z" fill="#f2ead9"/><path d="M3 10 2-132h10L19 6q-8 4-16 4z" fill="#b9b3a8"/>' +
    '<path d="M-17-34-15-66h30l2 32zM-14-96l-1-24h27l1 24z" fill="#c04a3b"/><path d="M-17-132h34v6h-34z" fill="#22323f"/>' +
    '<path d="M-10-158h20v26h-20z" fill="#ffe09a"/><path d="M-14-158 0-178l14 20z" fill="#22323f"/><circle cy="-146" r="42" fill="url(#glow)"/></g>';
  const boat = (x, y, s, wait) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="boat" style="animation-delay:${wait}s">` +
    '<path d="M-2-78h4V4h-4z" fill="#4a3a35"/><path d="M4-76Q46-44 38-12H4z" fill="#f2e6cc"/><path d="M-4-66Q-32-40-28-12h24z" fill="#d8c8a8"/>' +
    '<path d="M-44-4h92Q38 20 22 20h-44Q-38 18-44-4z" fill="#8a4b34"/><path d="M-44-4h92l-3 6h-86z" fill="#b9694a"/><circle cx="42" cy="-12" r="5" fill="#ffc65c"/></g>' +
    '<path d="M-52 24q26 7 52 0t52 0" stroke="#9fd0cc" stroke-width="3" fill="none" opacity=".5"/></g>';

  // q, r, height, land, what stands on it (drawn around the middle of the tile)
  const tiles = [
    [-1, -1, 66, 'wood', (x, y) => pine(x - 26, y + 4, 1) + pine(x + 24, y - 4, 1.1) + pine(x, y + 18, 1.2)],
    [0, -2, 104, 'rock'], [1, -2, 150, 'rock', (x, y) => lighthouse(x, y)], [2, -2, 84, 'grass', (x, y) => pine(x + 20, y, 1)],
    [-2, 0, 34, 'grass', (x, y) => house(x + 2, y + 4, 1, '#a8523f')],
    [0, -1, 76, 'grass', (x, y) => house(x - 14, y, 1, '#4b6f8f') + pine(x + 40, y + 6, .9)],
    [1, -1, 96, 'wood', (x, y) => pine(x - 30, y + 2, 1.1) + pine(x + 6, y - 8, 1) + pine(x + 32, y + 12, 1.2)],
    [2, -1, 46, 'grass', (x, y) => house(x - 4, y + 2, 1.05, '#a8523f')],
    [-1, 0, 48, 'grass', (x, y) => house(x - 26, y - 4, .95, '#a8523f') + house(x + 26, y + 10, 1.1, '#4b6f8f')],
    [0, 0, 58, 'grass', (x, y) => house(x - 28, y + 6, 1.1, '#a8523f') + house(x + 24, y - 4, 1, '#b98035')],
    [1, 0, 40, 'grass', (x, y) => house(x, y + 4, 1.15, '#4b6f8f')],
    [3, -2, 26, 'sand'], [-1, 1, 20, 'sand'], [0, 1, 22, 'sand', (x, y) => house(x - 4, y, .9, '#b98035')], [-3, 1, 16, 'sand', (x, y) => pine(x, y + 4, .9)]
  ];
  const island = tiles.map(t => [...t, at(t[0], t[1])]).sort((a, b) => a[5 - (a.length < 6)][1] - b[5 - (b.length < 6)][1]).map(t => {
    const [, , h, land] = t, [x, base] = t[t.length - 1], stands = typeof t[4] === 'function' ? t[4] : null;
    const y = base - h, c = Array.from({ length: 6 }, (_, k) => corner(x, y, k)), [top, right, front, left] = LAND[land];
    return poly([c[0], c[1], down(c[1], h), down(c[0], h)], right) + poly([c[1], c[2], down(c[2], h), down(c[1], h)], front) +
      poly([c[2], c[3], down(c[3], h), down(c[2], h)], left) + poly(c, top, 'stroke="#fff" stroke-opacity=".12" stroke-width="2"') + (stands ? stands(x, y) : '');
  }).join('');
  const surf = tiles.map(t => at(t[0], t[1])).map(([x, y]) => poly(Array.from({ length: 6 }, (_, k) => corner(x, y + 6, k, R + 16)), '#8fcac5', 'opacity=".35"')).join('');

  let seed = 7;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = Array.from({ length: 110 }, (_, k) => `<circle class="${k % 4 ? '' : 'star'}" style="animation-delay:-${(rand() * 5).toFixed(1)}s" cx="${(rand() * 2400 - 400).toFixed()}" cy="${(rand() * 780 - 420).toFixed()}" r="${(rand() * 1.8 + .7).toFixed(1)}" fill="#fff" opacity="${(rand() * .6 + .3).toFixed(2)}"/>`).join('');
  const waves = Array.from({ length: 34 }, (_, k) => {
    const y = 432 + (k / 33) ** 1.5 * 560, size = 14 + (y - 420) * .11, x = rand() * 2400 - 400;
    return `<path class="wave" style="animation-delay:-${(rand() * 7).toFixed(1)}s" d="M${x.toFixed()} ${y.toFixed()}q${size} ${size * .22} ${size * 2} 0t${size * 2} 0" stroke="#a9dcd6" stroke-width="${(1 + size / 28).toFixed(1)}" stroke-linecap="round" fill="none" opacity=".32"/>`;
  }).join('');
  const shine = Array.from({ length: 13 }, (_, k) => `<rect x="${850 - 60 - rand() * 50}" y="${428 + k * 17}" width="${120 + rand() * 90}" height="${3 + k * .4}" rx="3" fill="#f6edcf" opacity="${(.5 - k * .033).toFixed(2)}"/>`).join('');

  const scene = document.getElementById('scene');
  scene.innerHTML = `<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#081826"/><stop offset=".62" stop-color="#16465a"/><stop offset="1" stop-color="#4b9490"/></linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2a6d76"/><stop offset=".35" stop-color="#17495a"/><stop offset="1" stop-color="#0a2130"/></linearGradient>
    <linearGradient id="beam" x1="1" y1="0" x2="0" y2="0"><stop stop-color="#ffe6a8" stop-opacity=".75"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#ffe6a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></radialGradient></defs>
    <rect x="-1200" y="-500" width="4000" height="922" fill="url(#sky)"/>${stars}
    <g class="moon" transform="translate(850 185)"><circle r="112" fill="#f6edcf" opacity=".08"/><circle r="70" fill="#f6edcf"/><path d="M-24-34a16 16 0 1 0 .1 0zM24 8a11 11 0 1 0 .1 0zM-8 32a7 7 0 1 0 .1 0z" fill="#ddd2b2"/></g>
    <path d="M-1200 422V392Q-700 340-300 396T260 388 640 402 1300 372 1900 392 2800 370V422z" fill="#123a4c"/>
    <rect x="-1200" y="420" width="4000" height="1300" fill="url(#sea)"/>${shine}${waves}${surf}${island}
    ${boat(560, 640, 1.1, 0)}${boat(1500, 800, 1.35, -1.5)}${boat(640, 462, .42, -2.5)}`;

  // A tall screen gets a tall crop of the same picture, so the island stays in view
  const tall = matchMedia('(max-aspect-ratio: 1/1)');
  const crop = () => {
    scene.setAttribute('viewBox', tall.matches ? '700 -190 760 1240' : '0 60 1600 800');
    scene.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  };
  tall.addEventListener('change', crop);
  crop();
})();
