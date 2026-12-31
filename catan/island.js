// The harbor island behind the CATAN scorekeeper, in 3D. Every shape is original and built here in code.
// The page tells it what the players have; it builds the towns, passes the time of day and throws the dice.
import * as T from './three.js';

const { sin, cos, PI, sqrt, abs, max, min, floor } = Math;
const RAD = PI / 180, ROW = sqrt(3);
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) ** 3;
const easeBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let seed = 20;
const rand = (a = 0, b = 1) => { seed = seed * 16807 % 2147483647; return a + seed / 2147483647 * (b - a); };
const wild = (a = 0, b = 1) => a + Math.random() * (b - a);

/* ---------- Shapes ---------- */
const m4 = new T.Matrix4(), quat = new T.Quaternion(), euler = new T.Euler(), v1 = new T.Vector3(), v2 = new T.Vector3();
const matrix = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  m4.compose(v1.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), v2.set(sx, sy, sz));

// Paints a shape one color, with a little change from face to face
function dye(shape, color, vary = 0) {
  const g = shape.index ? shape.toNonIndexed() : shape, n = g.attributes.position.count;
  const paint = new Float32Array(n * 3), base = new T.Color(color), c = new T.Color();
  for (let i = 0; i < n; i += 3) {
    c.copy(base).multiplyScalar(1 + rand(-vary, vary));
    for (let k = 0; k < 3; k++) c.toArray(paint, (i + k) * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(paint, 3));
  return g;
}
const move = (shape, ...to) => shape.applyMatrix4(matrix(...to));
// Joins painted shapes into one, so the whole island draws in a few steps
function join(parts) {
  const g = new T.BufferGeometry();
  for (const name of ['position', 'color']) {
    const all = parts.map(p => p.attributes[name].array), joined = new Float32Array(all.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of all) { joined.set(a, at); at += a.length; }
    g.setAttribute(name, new T.BufferAttribute(joined, 3));
  }
  g.computeVertexNormals();
  return g;
}
const box = (w, h, d, color, ...to) => move(dye(new T.BoxGeometry(w, h, d), color, .03), ...to);
const tube = (top, bottom, h, sides, color, ...to) => move(dye(new T.CylinderGeometry(top, bottom, h, sides), color, .03), ...to);
const cone = (r, h, sides, color, ...to) => move(dye(new T.ConeGeometry(r, h, sides), color, .04), ...to);
// Two slanted boards that meet at the top
const gable = (w, d, rise, y, color, x = 0, z = 0) => {
  const run = d / 2, long = sqrt(run * run + rise * rise), lean = Math.atan2(rise, run);
  return [1, -1].map(side => move(dye(new T.BoxGeometry(w, .035, long + .03), color, .02), x, y + rise / 2 + .012, z + side * run / 2, side * lean));
};
// The wall that closes the end of a gable roof
function gableWall(w, d, rise, y, color, x = 0, z = 0) {
  const g = new T.BufferGeometry(), a = w / 2, b = d / 2;
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([a, 0, b, a, 0, -b, a, rise, 0, -a, 0, -b, -a, 0, b, -a, rise, 0]), 3));
  return move(dye(g, color), x, y, z);
}

// A hull from the waterline up: two outlines with planks between them
function hull(size, color, inside) {
  const outline = [[0, .46], [.13, .24], [.17, -.02], [.14, -.34], [-.14, -.34], [-.17, -.02], [-.13, .24]].map(([x, z]) => [x * size, z * size]);
  const ring = (scale, y) => outline.map(([x, z]) => [x * scale, y * size, z * scale]), low = ring(.62, -.1), top = ring(1, .1), deck = ring(.86, .075), at = [];
  outline.forEach((_, i) => {
    const j = (i + 1) % outline.length;
    at.push(...top[i], ...low[i], ...top[j], ...top[j], ...low[i], ...low[j], ...top[i], ...top[j], ...deck[i], ...deck[i], ...top[j], ...deck[j]);
  });
  const wood = new T.BufferGeometry();
  wood.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3));
  const floorAt = [];
  for (let i = 1; i < deck.length - 1; i++) floorAt.push(...deck[0], ...deck[i], ...deck[i + 1]);
  const planks = new T.BufferGeometry();
  planks.setAttribute('position', new T.BufferAttribute(new Float32Array(floorAt), 3));
  return [dye(wood, color, .05), dye(planks, inside)];
}

/* ---------- The map ---------- */
// Column, row, height and kind of every tile. Towns have two tiles each: a front one and a back one.
const TOWNS = [
  [[-1, .5, .36], [-1, -.5, .64]], [[-2, 1, .27], [-2, 0, .48]], [[-3, .5, .22], [-3, -.5, .4]],
  [[1, .5, .38], [1, -.5, .6]], [[2, 1, .25], [2, 0, .46]], [[3, .5, .24], [3, -.5, .36]]
];
const WILD = [
  [0, 0, .3, 'square'], [0, -1, 1.02, 'hill'], [0, -2, 1.2, 'mountain'], [-1, -1.5, 1.08, 'forest'], [1, -1.5, 1.14, 'forest'],
  [-2, -1, .98, 'cliff'], [2, -1, .84, 'mill'], [-1, 1.5, .12, 'sand'], [1, 1.5, .12, 'sand'], [-3, -1.5, .62, 'forest'], [1, -2.5, .66, 'forest']
];
const tileAt = ([q, k, h, kind = 'grass']) => ({ x: 1.5 * q, z: ROW * k, h, kind });
const towns = TOWNS.map(pair => pair.map(tileAt));
const wilds = Object.fromEntries(['square', 'hill', 'mountain', 'cliff', 'mill'].map(kind => [kind, tileAt(WILD.find(t => t[3] === kind))]));
const tiles = [...towns.flat(), ...WILD.map(tileAt)];
const corner = (t, k, r, y) => [t.x + r * cos(k * PI / 3), y, t.z + r * sin(k * PI / 3)];

const TOP = { grass: '#8fbf5f', square: '#dccba4', hill: '#82b45c', mountain: '#98a58c', forest: '#669f56', cliff: '#8cb468', mill: '#b3c763', sand: '#f0dba6' };
function tileShape(t) {
  const at = [], colors = [], c = new T.Color(), sand = t.kind === 'sand';
  const tri = (a, b, d, color, vary = .05) => {
    at.push(...a, ...b, ...d);
    c.set(color).multiplyScalar(1 + rand(-vary, vary));
    for (let i = 0; i < 3; i++) colors.push(c.r, c.g, c.b);
  };
  const band = (r1, y1, r2, y2, color, vary) => {
    for (let k = 0; k < 6; k++) {
      const a = corner(t, k, r1, y1), b = corner(t, k + 1, r1, y1), d = corner(t, k, r2, y2), e = corner(t, k + 1, r2, y2);
      tri(a, b, d, color, vary);
      tri(b, e, d, color, vary);
    }
  };
  const mid = [t.x, t.h, t.z];
  for (let k = 0; k < 6; k++) tri(mid, corner(t, k + 1, .93, t.h), corner(t, k, .93, t.h), TOP[t.kind], .035);
  if (sand) {
    band(.93, t.h, 1.06, t.h - .06, '#f3e2b6', .02);
    band(1.06, t.h - .06, 1.3, -.35, '#dcc48d', .03);
  } else {
    const turf = t.kind === 'square' ? '#c9b68c' : '#a6cf74';
    band(.93, t.h, .985, t.h - .045, turf, .02);
    band(.985, t.h - .045, .965, t.h - .13, t.kind === 'square' ? '#b09c78' : '#6c9f4c', .05);
    const low = max(.06, t.h * .42);
    band(.955, t.h - .13, .945, low, '#b08659', .07);
    band(.95, low, .99, -.5, '#8f8478', .08);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(colors), 3));
  return g;
}

function peak(x, y, z, r, h, sides, snow) {
  const g = new T.ConeGeometry(r, h, sides, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // the same push for corners that meet, so no gaps open
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i), push = sin(a * 9 + b * 5) * cos(c * 8 - b * 7) * .13 * (b < h * .49 ? 1 : 0);
    p.setXYZ(i, a * (1 + push), b + push * .25, c * (1 + push));
  }
  const rock = dye(g, '#a2a5ac', .07), at = rock.attributes.position, paint = rock.attributes.color, c = new T.Color();
  for (let i = 0; i < at.count; i += 3) {
    const level = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3 / h + .5 + rand(-.05, .05);
    if (level > snow) for (let k = 0; k < 3; k++) c.set('#ffffff').toArray(paint.array, (i + k) * 3);
    else if (level < .2) for (let k = 0; k < 3; k++) c.set('#7f9b6a').toArray(paint.array, (i + k) * 3);
  }
  return move(rock, x, y + h / 2, z, 0, rand(0, 2));
}
const stone = (x, y, z, size, color = '#9d9a94') => move(dye(new T.DodecahedronGeometry(size), color, .08), x, y, z, rand(0, 3), rand(0, 3), 0, 1, .75, 1);

function landShapes() {
  const out = tiles.map(tileShape), { square, hill, mountain, cliff, mill } = wilds;
  out.push(peak(mountain.x - .06, mountain.h - .04, mountain.z - .05, .86, 1.75, 7, .62), peak(mountain.x + .5, mountain.h - .04, mountain.z + .3, .42, .8, 6, .8),
    peak(mountain.x - .55, mountain.h - .04, mountain.z + .28, .36, .6, 6, .95));

  // Keep on the hill
  const k = [hill.x, hill.h, hill.z - .12];
  out.push(tube(.34, .38, .12, 8, '#a59c8c', k[0], k[1] + .06, k[2]), tube(.22, .26, .72, 8, '#d9cfba', k[0], k[1] + .46, k[2]), tube(.29, .24, .1, 8, '#c4b9a2', k[0], k[1] + .86, k[2]));
  for (let i = 0; i < 8; i++) out.push(box(.085, .09, .06, '#d9cfba', k[0] + .25 * sin(i * PI / 4), k[1] + .95, k[2] + .25 * cos(i * PI / 4), 0, i * PI / 4));
  out.push(box(.13, .22, .05, '#6b4a35', k[0], k[1] + .22, k[2] + .24), tube(.014, .018, .66, 5, '#efe3c8', k[0], k[1] + 1.2, k[2]));
  out.push(stone(hill.x - .55, hill.h + .03, hill.z + .35, .1), stone(hill.x + .6, hill.h + .03, hill.z - .2, .12));

  // Lighthouse on the cliff: only its stone parts; the bands and lamp are separate
  const l = [cliff.x - .1, cliff.h, cliff.z + .02];
  out.push(tube(.3, .34, .1, 8, '#a59c8c', l[0], l[1] + .05, l[2]));
  for (let i = 0; i < 5; i += 2) out.push(tube(.205 - i * .017, .222 - i * .017, .23, 10, '#f6efe0', l[0], l[1] + .21 + i * .23, l[2]));
  out.push(tube(.19, .16, .05, 10, '#33505f', l[0], l[1] + 1.27, l[2]), tube(.105, .105, .17, 8, '#33505f', l[0], l[1] + 1.38, l[2]), cone(.17, .17, 8, '#2b4454', l[0], l[1] + 1.55, l[2]));
  out.push(stone(cliff.x + .55, cliff.h + .04, cliff.z + .4, .13), stone(cliff.x - .65, cliff.h + .03, cliff.z - .25, .1));

  // Windmill and its wheat
  out.push(tube(.14, .22, .62, 8, '#f3e8d2', mill.x + .3, mill.h + .31, mill.z - .2), cone(.2, .2, 8, '#9a6a45', mill.x + .3, mill.h + .71, mill.z - .2), box(.1, .17, .04, '#6b4a35', mill.x + .3, mill.h + .09, mill.z + .01));
  for (let row = 0; row < 5; row++) for (let i = 0; i < 7; i++) {
    const x = -.62 + i * .11, z = -.42 + row * .19;
    if (abs(x) * 1.1 + abs(z) * .7 < .78) out.push(box(.085, rand(.11, .16), .075, '#e9c04f', mill.x + x, mill.h + .06, mill.z + z));
  }

  // Harbor square: pier, stalls, crates
  for (let i = 0; i < 10; i++) out.push(box(.46, .04, .15, i % 2 ? '#b98a5c' : '#a87a4f', square.x, .17, square.z + .93 + i * .178));
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) out.push(tube(.032, .032, .55, 6, '#7a5638', square.x + side * .24, .02, square.z + 1.02 + i * .5));
  out.push(box(.4, .05, .2, '#a87a4f', square.x, .235, square.z + .85));
  for (const [x, z, cloth] of [[-.42, .05, '#f3ead6'], [.44, -.12, '#8fb9b4']]) {
    out.push(box(.3, .13, .16, '#a87a4f', square.x + x, square.h + .065, square.z + z), box(.36, .025, .27, cloth, square.x + x, square.h + .31, square.z + z + .02, .28));
    for (const s of [-1, 1]) out.push(tube(.01, .01, .32, 4, '#7a5638', square.x + x + s * .15, square.h + .16, square.z + z + .11), tube(.01, .01, .34, 4, '#7a5638', square.x + x + s * .15, square.h + .17, square.z + z - .07));
  }
  for (const [x, z, s] of [[-.1, .45, .1], [.03, .47, .08], [.55, .3, .11]]) out.push(box(s, s, s, '#c39a63', square.x + x, square.h + s / 2, square.z + z, 0, x * 5));

  // On the beaches: a rowing boat, driftwood and an old net frame
  const [west, east] = tiles.filter(t => t.kind === 'sand');
  out.push(...hull(.95, '#5f8f95', '#d8b483').map(g => move(g, west.x - .1, west.h + .09, west.z + .22, 0, .9, .12)));
  out.push(tube(.035, .045, .5, 6, '#b59a76', east.x + .1, east.h + .03, east.z + .3, PI / 2, 0, .8), tube(.02, .03, .22, 5, '#b59a76', east.x + .02, east.h + .09, east.z + .28, .9, 0, .3));
  for (const s of [-1, 1]) out.push(tube(.014, .014, .3, 4, '#7a5638', east.x - .3 + s * .17, east.h + .15, east.z - .02, 0, 0, s * .12));
  out.push(box(.36, .012, .012, '#7a5638', east.x - .3, east.h + .28, east.z - .02), stone(west.x + .45, west.h + .02, west.z - .3, .09), stone(west.x + .56, west.h + .02, west.z - .18, .06), stone(east.x + .5, east.h + .02, east.z + .12, .08));

  // Rocks along the coast
  for (const [x, z, s] of [[-3.1, 3.05, .2], [-3.35, 2.85, .13], [5.65, -.1, .2], [5.85, .15, .12], [-5.75, 1.4, .17], [3.9, 2.65, .16], [-4.9, -3.6, .22], [2.9, -4.3, .2], [-1.4, -4.1, .24], [0.1, -4.75, .18]])
    out.push(stone(x, .02, z, s, '#8c8983'));
  return out;
}

const pineShape = () => join([tube(.03, .045, .14, 5, '#7a5638', 0, .07, 0), cone(.2, .28, 7, '#3f8a5b', 0, .25, 0), cone(.16, .25, 7, '#489766', 0, .4, 0, 0, .5), cone(.11, .22, 7, '#57a874', 0, .55, 0, 0, 1)]);
const leafShape = () => join([tube(.025, .04, .18, 5, '#7a5638', 0, .09, 0), move(dye(new T.IcosahedronGeometry(.19, 0), '#7fb24f', .08), 0, .32, 0, .3, .5), move(dye(new T.IcosahedronGeometry(.12, 0), '#93c25c', .08), .1, .43, .05, 1, .2)]);

// A settlement is a cottage; a city has a hall and a tower. Roofs are white here and take the player's color.
const WALL = '#f8ecd2';
const settlement = {
  body: () => [box(.44, .05, .34, '#aaa294', 0, .025, 0), box(.38, .22, .28, WALL, 0, .15, 0), gableWall(.38, .28, .17, .26, WALL), box(.08, .13, .02, '#7a5638', -.07, .115, .145), box(.055, .15, .055, '#b48b74', .11, .4, -.05)],
  roof: () => gable(.47, .34, .2, .235, '#ffffff'),
  glass: () => [box(.07, .07, .012, '#ffffff', .09, .16, .143), box(.012, .07, .07, '#ffffff', .193, .16, 0), box(.012, .07, .07, '#ffffff', -.193, .16, 0)]
};
const city = {
  body: () => [box(.62, .06, .46, '#aaa294', 0, .03, 0), box(.36, .34, .34, WALL, -.1, .23, 0), gableWall(.36, .34, .2, .4, WALL, -.1), box(.1, .16, .02, '#7a5638', -.1, .14, .175),
    box(.2, .66, .2, '#efe0c0', .18, .39, .03), box(.25, .05, .25, '#c9bda3', .18, .72, .03), box(.16, .16, .14, WALL, -.12, .14, .25), box(.06, .16, .06, '#b48b74', -.2, .6, -.07), tube(.008, .008, .2, 4, '#efe3c8', .18, 1.1, .03)],
  roof: () => [...gable(.42, .4, .23, .375, '#ffffff', -.1), move(dye(new T.ConeGeometry(.2, .3, 4), '#ffffff', .02), .18, .89, .03, 0, PI / 4), box(.2, .025, .17, '#ffffff', -.12, .235, .26, .25), box(.11, .06, .008, '#ffffff', .24, 1.16, .03)],
  glass: () => [box(.06, .08, .012, '#ffffff', -.2, .32, .172), box(.06, .08, .012, '#ffffff', 0, .32, .172), box(.012, .08, .07, '#ffffff', -.283, .24, 0),
    box(.06, .08, .012, '#ffffff', .18, .24, .132), box(.06, .08, .012, '#ffffff', .18, .42, .132), box(.06, .08, .012, '#ffffff', .18, .6, .132), box(.012, .08, .06, '#ffffff', .282, .5, .03)]
};

/* ---------- Light through the day ---------- */
//  time  sky top    horizon    sunlight  power high turn  sky glow   ground     glow  deep sea   shallows   lamps
const DAY = [
  [0.00, '#86b4de', '#ffe3cd', '#ffdcb4', 3.2, 33, -52, '#e3ecfa', '#a89a7c', 2.1, '#2b8fb4', '#92e6d8', .05],
  [0.28, '#4a9ad6', '#d8f0f6', '#fff1d6', 3.2, 52, -34, '#e6f3ff', '#a09a74', 1.9, '#1f8bb3', '#7be0d6', 0],
  [0.55, '#4f97cf', '#eaf2e4', '#ffe8bd', 3.2, 44, 32, '#e6f0fa', '#a29873', 1.8, '#2187ad', '#80dfd2', 0],
  [0.75, '#5a7fb5', '#ffd29a', '#ffc27a', 3.6, 30, 54, '#e6e0f0', '#b08f70', 1.95, '#2c80a6', '#a3dccb', .2],
  [0.90, '#3b4478', '#f49a70', '#ffa270', 3.5, 21, 60, '#d3c3e6', '#947088', 2, '#40659a', '#a3b9c4', .75],
  [1.00, '#081729', '#2f6b7f', '#bcd3ff', 2, 48, -36, '#7fa6cf', '#2a3d50', 1.5, '#0f405b', '#46979b', 1]
];

const FOV = 27;

export function buildIsland(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, 1, 420);
  scene.fog = new T.Fog('#ffffff', 30, 90);

  const sun = new T.DirectionalLight('#ffffff', 3), glow = new T.HemisphereLight('#ffffff', '#888888', 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 50 });
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0006;
  scene.add(sun, sun.target, glow);
  sun.target.position.set(0, 0, -.5);

  /* Land */
  const painted = new T.MeshLambertMaterial({ vertexColors: true });
  const solid = (geometry, material = painted) => { const m = new T.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  solid(join(landShapes()));

  const { hill, cliff, mill } = wilds;
  const lamp = { x: cliff.x - .1, y: cliff.h + 1.38, z: cliff.z + .02 };
  const PLAIN = '#cdbfa3'; // the bands and flag while nobody holds the award
  const bands = solid(join([1, 3].map(i => tube(.205 - i * .017, .222 - i * .017, .23, 10, '#ffffff', lamp.x, cliff.h + .21 + i * .23, lamp.z))), new T.MeshLambertMaterial({ vertexColors: true, color: PLAIN }));
  const lampLight = new T.Mesh(new T.CylinderGeometry(.112, .112, .11, 8), new T.MeshBasicMaterial({ color: '#ffe2a0' }));
  lampLight.position.set(lamp.x, lamp.y, lamp.z);
  scene.add(lampLight);

  const sails = new T.Group();
  const blades = [];
  for (let i = 0; i < 4; i++) {
    const turn = i * PI / 2, g = join([box(.022, .5, .02, '#7a5638', 0, .25, 0), box(.11, .36, .008, '#fbf4e4', .06, .3, .005)]);
    blades.push(g.applyMatrix4(new T.Matrix4().makeRotationZ(turn)));
  }
  sails.add(new T.Mesh(join([...blades, move(dye(new T.CylinderGeometry(.035, .035, .08, 8), '#7a5638'), 0, 0, 0, PI / 2)]), painted));
  sails.position.set(mill.x + .3, mill.h + .62, mill.z - .01);
  scene.add(sails);

  // Flag on the keep: flies for the Largest Army
  const flagShape = new T.PlaneGeometry(.46, .27, 8, 1);
  flagShape.translate(.23, 0, 0);
  const flagRest = flagShape.attributes.position.array.slice();
  const flag = new T.Mesh(flagShape, new T.MeshLambertMaterial({ color: PLAIN, side: T.DoubleSide }));
  flag.position.set(hill.x + .015, hill.h + 1.38, hill.z - .12);
  flag.scale.setScalar(0);
  scene.add(flag);

  /* Trees. Building spots start with trees, which make room for houses. */
  const spots = []; // spots[town][0..8]
  const trees = { pine: [], leaf: [] };
  const plant = (x, y, z, size) => { const kind = rand() < .68 ? 'pine' : 'leaf', t = { kind, at: trees[kind].length, x, y, z, size, turn: rand(0, 6), grown: 1 }; trees[kind].push(t); return t; };
  const RING5 = [[-.47, .1], [.47, .1], [-.27, -.4], [.27, -.4], [0, .46]], RING4 = [[-.36, -.3], [.36, -.3], [-.36, .32], [.36, .32]];
  towns.forEach(pair => {
    const list = [];
    pair.forEach((t, k) => (k ? RING4 : RING5).forEach(([dx, dz]) => {
      const x = t.x + dx, z = t.z + dz;
      list.push({ x, y: t.h, z, turn: rand(-.35, .35), kind: 0, show: 0, sink: 0, squash: 1,
        trees: [plant(x + rand(-.1, 0), t.h, z + rand(-.09, .09), rand(.72, .95)), plant(x + rand(.1, .17), t.h, z + rand(-.02, .12), rand(.42, .62))] });
    }));
    spots.push(list);
  });
  const clearOf = (list, x, z, gap) => list.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > gap * gap);
  const forest = (t, count, avoid = []) => {
    const put = [...avoid];
    for (let tries = 0; tries < 200 && count; tries++) {
      const a = rand(0, 2 * PI), r = sqrt(rand()) * .74, x = t.x + r * cos(a), z = t.z + r * sin(a);
      if (!clearOf(put, x, z, .27)) continue;
      put.push([x, z]); count--;
      plant(x, t.h, z, rand(.75, 1.2));
    }
  };
  for (const t of tiles) {
    if (t.kind === 'forest') forest(t, 8);
    if (t.kind === 'hill') forest(t, 4, [[t.x, t.z - .12], [t.x + .2, t.z - .1], [t.x - .2, t.z - .1], [t.x, t.z + .25], [t.x, t.z + .5]]);
    if (t.kind === 'cliff') forest(t, 4, [[t.x - .1, t.z], [t.x - .3, t.z], [t.x + .1, t.z], [t.x - .1, t.z + .3]]);
    if (t.kind === 'sand') forest(t, 1, [[t.x, t.z], [t.x, t.z + .3], [t.x - .3, t.z], [t.x + .3, t.z + .3], [t.x - .3, t.z + .3]]);
    if (t.kind === 'mill') forest(t, 2, [[t.x, t.z], [t.x + .3, t.z - .2], [t.x - .4, t.z], [t.x - .3, t.z - .3], [t.x + .3, t.z + .1]]);
  }
  const many = (geometry, material, count, shadow = true) => {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const NONE = new T.Matrix4().makeScale(0, 0, 0);
  const grove = { pine: many(pineShape(), painted, trees.pine.length), leaf: many(leafShape(), painted, trees.leaf.length) };
  const setTree = t => { const s = t.size * t.grown; grove[t.kind].setMatrixAt(t.at, s ? matrix(t.x, t.y, t.z, 0, t.turn, 0, s) : NONE); grove[t.kind].instanceMatrix.needsUpdate = true; };
  Object.values(trees).flat().forEach(setTree);

  /* Buildings, roads and guards: one set of each per town, 54 building spots in all */
  const tinted = () => new T.MeshLambertMaterial({ vertexColors: true });
  const windows = new T.MeshBasicMaterial({ color: '#ffffff' });
  const kinds = [null, settlement, city].map(k => k && ({
    body: many(join(k.body()), painted, 54), roof: many(join(k.roof()), tinted(), 54), glass: many(join(k.glass()), windows, 54, false)
  }));
  const pools = many(new T.CircleGeometry(.62, 20).rotateX(-PI / 2), null, 54, false);
  const softDot = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(.35, 'rgba(255,255,255,.45)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();
  pools.material = new T.MeshBasicMaterial({ map: softDot, color: '#ffb650', transparent: true, blending: T.AdditiveBlending, depthWrite: false });

  const SCALE = [0, 1.08, 1.02];
  function setSpot(town, s) {
    const p = spots[town][s], id = town * 9 + s;
    [1, 2].forEach(kind => {
      const size = p.kind === kind ? p.show * SCALE[kind] : 0;
      const at = size ? matrix(p.x, p.y + p.sink, p.z, 0, p.turn, 0, size / sqrt(p.squash), size * p.squash, size / sqrt(p.squash)) : NONE;
      for (const part of Object.values(kinds[kind])) { part.setMatrixAt(id, at); part.instanceMatrix.needsUpdate = true; }
    });
    pools.setMatrixAt(id, p.kind && !p.sink ? matrix(p.x, p.y + .012, p.z + .08, 0, 0, 0, p.show * (p.kind === 2 ? 1.25 : 1)) : NONE);
    pools.instanceMatrix.needsUpdate = true;
  }
  spots.forEach((list, town) => list.forEach((_, s) => setSpot(town, s)));

  // Roads run around the rim of a town's tiles; the last three step out over the water
  const roadShape = join([box(.86, .055, .19, '#ffffff', 0, .0275, 0)]);
  const plankShape = join(Array.from({ length: 6 }, (_, i) => box(.112, .022, .085, i % 2 ? '#f0dcb2' : '#e2c997', -.34 + i * .136, .062, 0)));
  const roads = { base: many(roadShape, tinted(), 90), top: many(plankShape, painted, 90) };
  const EDGES = [1, 0, 2, 5, 3, 4];
  const roadSpots = towns.map((pair, town) => {
    const list = [];
    pair.forEach(t => EDGES.forEach(k => {
      const a = (k + .5) * PI / 3;
      list.push({ x: t.x + .775 * cos(a), y: t.h, z: t.z + .775 * sin(a), turn: -(a + PI / 2), show: 0, lift: 0 });
    }));
    const t = pair[0], out = [[.2, 1], [-.75, .66], [-1, .1], [-.2, 1], [.75, .66], [1, .1]][town], long = Math.hypot(...out);
    for (let i = 0; i < 3; i++) {
      const r = 1.25 + i * .86;
      list.push({ x: t.x + out[0] / long * r, y: .1, z: t.z + out[1] / long * r, turn: -Math.atan2(out[1], out[0]), show: 0, lift: 0 });
    }
    return list;
  });
  function setRoad(town, i) {
    const p = roadSpots[town][i], id = town * 15 + i, at = p.show ? matrix(p.x, p.y + p.lift, p.z, 0, p.turn, 0, p.show, 1, 1) : NONE;
    for (const part of Object.values(roads)) { part.setMatrixAt(id, at); part.instanceMatrix.needsUpdate = true; }
  }
  roadSpots.forEach((list, town) => list.forEach((_, i) => setRoad(town, i)));

  // Lanterns on the pier and the square light up after dark
  const { square } = wilds, lanterns = [[-.24, .36, 1.02], [.24, .36, 1.52], [-.24, .36, 2.02], [.24, .36, 2.52], [-.62, .5, -.35], [.66, .5, .25]].map(([x, y, z]) => [square.x + x, y + (y > .4 ? square.h - .1 : 0), square.z + z]);
  const lanternGlow = lanterns.map(at => { const g = new T.Sprite(new T.SpriteMaterial({ map: softDot, color: '#ffb84d', transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); g.position.set(...at); g.scale.setScalar(.75); scene.add(g); return g; });
  scene.add(new T.Mesh(join(lanterns.map(([x, y, z]) => move(dye(new T.IcosahedronGeometry(.045, 0), '#ffffff'), x, y, z))), windows));
  solid(join(lanterns.slice(4).map(([x, y, z]) => tube(.012, .016, .4, 5, '#5b4636', x, y - .2, z))));

  // A guard flag for every knight
  const pennant = new T.BufferGeometry();
  pennant.setAttribute('position', new T.BufferAttribute(new Float32Array([.012, .5, 0, .012, .33, 0, .22, .415, .02]), 3));
  pennant.computeVertexNormals();
  const guards = { pole: many(join([tube(.013, .016, .52, 5, '#f3e8d2', 0, .26, 0), move(dye(new T.IcosahedronGeometry(.026, 0), '#ffcf6b'), 0, .53, 0)]), painted, 72), cloth: many(pennant, new T.MeshLambertMaterial({ side: T.DoubleSide }), 72) };
  const guardSpots = towns.map(pair => pair.flatMap(t => [1, 2, 0, 3, 5, 4].map(k => { const [x, , z] = corner(t, k, .87, 0); return { x, y: t.h - .01, z, show: 0 }; })));
  function setGuard(town, i) {
    const p = guardSpots[town][i], id = town * 12 + i, at = p.show ? matrix(p.x, p.y, p.z, 0, -.25, 0, 1.05 * p.show) : NONE;
    for (const part of Object.values(guards)) { part.setMatrixAt(id, at); part.instanceMatrix.needsUpdate = true; }
  }
  guardSpots.forEach((list, town) => list.forEach((_, i) => setGuard(town, i)));

  /* Sea, with a map of how far each point is from the shore */
  const REACH = 34, GRID = 192;
  const shore = new Uint8Array(GRID * GRID);
  const hexGap = (x, z, r) => max(abs(z), abs(x) * ROW / 2 + abs(z) / 2) - r * ROW / 2; // how far outside a tile
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const x = (i + .5) / GRID * REACH - REACH / 2, z = (j + .5) / GRID * REACH - REACH / 2;
    let near = 9;
    for (const t of tiles) near = min(near, hexGap(x - t.x, z - t.z, t.kind === 'sand' ? 1.14 : .97));
    shore[j * GRID + i] = clamp(near / 6) * 255;
  }
  const shoreMap = new T.DataTexture(shore, GRID, GRID, T.RedFormat);
  shoreMap.minFilter = shoreMap.magFilter = T.LinearFilter;
  shoreMap.needsUpdate = true;
  const water = { uTime: { value: 0 }, uShore: { value: shoreMap }, uDeep: { value: new T.Color() }, uNear: { value: new T.Color() }, uFoam: { value: new T.Color('#ffffff') } };
  const N = 110, seaShape = new T.PlaneGeometry(2, 2, N, N).rotateX(-PI / 2), sp = seaShape.attributes.position;
  for (let i = 0; i < sp.count; i++) { // small facets near the island, large ones far out
    const spread = u => u * (.2 + .8 * u ** 4) * 170, x = spread(sp.getX(i)), z = spread(sp.getZ(i)), loose = .15 + Math.hypot(x, z) * .008;
    sp.setXYZ(i, x + rand(-loose, loose), 0, z + rand(-loose, loose));
  }
  const seaMaterial = new T.MeshStandardMaterial({ roughness: .3, metalness: .05, flatShading: true });
  seaMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, water);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying vec2 vSea;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vSea = position.xz;
      transformed.y += smoothstep(60., 14., length(vSea)) * (sin(vSea.x * 1.3 + uTime * 1.1) * .04 + sin(vSea.y * 1.9 - uTime * .9 + vSea.x * .7) * .045 + sin((vSea.x + vSea.y) * 3.1 + uTime * 1.6) * .028 + sin((vSea.x - vSea.y) * 4.3 - uTime * 1.3) * .018);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; uniform sampler2D uShore; uniform vec3 uDeep, uNear, uFoam; varying vec2 vSea;`).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 at = vSea / ${REACH.toFixed(1)} + .5;
      float far = (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) ? 6. : texture2D(uShore, at).r * 6.;
      float wob = sin(vSea.x * 4.1 + uTime * .8) * .035 + sin(vSea.y * 3.7 - uTime * .6) * .035;
      vec3 tone = mix(uNear, uDeep, smoothstep(.05, 1.9, far));
      float roll = fract((far + wob) * .85 + uTime * .11);
      float foam = max(smoothstep(.15, .09, far + wob), smoothstep(.9, .95, roll) * smoothstep(1., .985, roll) * smoothstep(1.7, .5, far) * .75);
      diffuseColor.rgb = mix(tone, uFoam, foam * .85);`);
  };
  const sea = new T.Mesh(seaShape, seaMaterial);
  sea.receiveShadow = true;
  sea.frustumCulled = false;
  scene.add(sea);

  /* Sky */
  const skyColors = { uTop: { value: new T.Color() }, uLow: { value: new T.Color() } };
  const sky = new T.Mesh(new T.SphereGeometry(180, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: skyColors,
    vertexShader: 'varying float vUp; void main() { vUp = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uTop, uLow; varying float vUp;
      void main() {
        gl_FragColor = vec4(mix(uLow, uTop, smoothstep(-.01, .3, vUp)), 1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -10;
  const STARS = 520, starAt = new Float32Array(STARS * 3), starGlow = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const a = rand(0, 2 * PI), h = rand(.02, .8) ** 1.3, r = sqrt(1 - h * h) * 170;
    starAt.set([r * cos(a), h * 170, r * sin(a)], i * 3);
    starGlow.fill(rand(.25, 1), i * 3, i * 3 + 3);
  }
  const starShape = new T.BufferGeometry();
  starShape.setAttribute('position', new T.BufferAttribute(starAt, 3));
  starShape.setAttribute('color', new T.BufferAttribute(starGlow, 3));
  const stars = new T.Points(starShape, new T.PointsMaterial({ size: 3.4, vertexColors: true, sizeAttenuation: false, map: softDot, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  const moon = new T.Group(), moonDisc = new T.Mesh(new T.CircleGeometry(4.6, 40), new T.MeshBasicMaterial({ color: '#fbf0cd', fog: false, transparent: true, toneMapped: false }));
  const halo = new T.Sprite(new T.SpriteMaterial({ map: softDot, color: '#cfe0ff', transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
  halo.scale.setScalar(40);
  moon.add(moonDisc, halo);
  moon.position.set(-30, 17, -150);
  const heaven = new T.Group();
  heaven.add(sky, stars, moon);
  scene.add(heaven);

  /* Lighthouse beam */
  const beamShape = new T.ConeGeometry(1.2, 12, 28, 1, true).translate(0, -6, 0).rotateZ(PI / 2);
  const beamGlow = { uColor: { value: new T.Color('#ffdf9a') }, uPower: { value: 1 } };
  const beam = new T.Mesh(beamShape, new T.ShaderMaterial({
    uniforms: beamGlow, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    vertexShader: `varying float vFar; varying vec3 vNormalSeen, vEye;
      void main() { vFar = position.x / 12.; vec4 at = modelViewMatrix * vec4(position, 1.); vEye = -at.xyz; vNormalSeen = normalMatrix * normal; gl_Position = projectionMatrix * at; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uPower; varying float vFar; varying vec3 vNormalSeen, vEye;
      void main() { float edge = abs(dot(normalize(vNormalSeen), normalize(vEye))); gl_FragColor = vec4(uColor * uPower * pow(1. - vFar, 1.7) * smoothstep(0., .9, edge), 1.); }`
  }));
  beam.position.copy(lampLight.position);
  const flare = new T.Sprite(new T.SpriteMaterial({ map: softDot, color: '#ffd98a', transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  flare.position.copy(lampLight.position);
  flare.scale.setScalar(1.5);
  scene.add(beam, flare);

  /* Boats and gulls */
  const cloth = (color, ...at) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(at), 3)); return dye(g, color); };
  const boatShape = sail => join([...hull(1, '#a8583c', '#d8b483'), box(.014, .8, .014, '#6b4a35', 0, .45, .04),
    cloth(sail, 0, .84, .02, .05, .19, -.3, 0, .19, .02), cloth('#ffffff', 0, .72, .06, 0, .16, .07, .05, .16, .4)]);
  const sailCloth = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const boats = [['#fff6e0', 7.1, 4.9, .055, 0], ['#ffe3b0', 8.4, 6, -.04, 2.4], ['#f3ead6', 0, 0, 0, .35, 1.98], ['#dfeee9', 0, 0, 0, -.42, 1.35]].map(([sail, rx, rz, speed, phase, z]) => {
    const m = new T.Mesh(boatShape(sail), sailCloth);
    scene.add(m);
    return { m, rx, rz, speed, phase, z };
  });
  const gulls = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, transparent: true }));
  gulls.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(5 * 18), 3).setUsage(T.DynamicDrawUsage));
  gulls.frustumCulled = false;
  scene.add(gulls);

  /* Dust, gold sparks and fireworks */
  const puffs = many(new T.IcosahedronGeometry(.075, 0), new T.MeshLambertMaterial({ color: '#f4ead2' }), 48, false);
  const dust = Array.from({ length: 48 }, () => ({ life: 0 }));
  let nextPuff = 0;
  const poof = (x, y, z, count = 9) => {
    for (let i = 0; i < count; i++) { const a = i / count * 2 * PI + wild(0, .5); Object.assign(dust[nextPuff++ % 48], { x: x + cos(a) * .2, y: y + .03, z: z + sin(a) * .2, vx: cos(a) * wild(.5, .9), vz: sin(a) * wild(.5, .9), life: 1, size: wild(.6, 1.2) }); }
  };
  const SPARKS = 720, spark = Array.from({ length: SPARKS }, () => ({ life: 0 }));
  const sparkShape = new T.BufferGeometry();
  sparkShape.setAttribute('position', new T.BufferAttribute(new Float32Array(SPARKS * 3), 3).setUsage(T.DynamicDrawUsage));
  sparkShape.setAttribute('color', new T.BufferAttribute(new Float32Array(SPARKS * 3), 3).setUsage(T.DynamicDrawUsage));
  const sparks = new T.Points(sparkShape, new T.PointsMaterial({ size: .62, map: softDot, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  let nextSpark = 0, sparksOn = false;
  const throwSpark = (x, y, z, vx, vy, vz, color, long, weight) => { Object.assign(spark[nextSpark++ % SPARKS], { x, y, z, vx, vy, vz, color, life: 1, fade: 1 / long, weight }); sparksOn = true; };
  const GOLD = new T.Color('#ffc65c');
  const glitter = (x, y, z) => { for (let i = 0; i < 46; i++) { const a = wild(0, 2 * PI), r = wild(0, .55); throwSpark(x + r * cos(a), y + wild(0, .3), z + r * sin(a), wild(-.15, .15), wild(.7, 1.9), wild(-.15, .15), GOLD, wild(.8, 1.7), .5); } };
  const boom = new T.PointLight('#ffffff', 0, 0, 0);
  scene.add(boom);
  const burst = (x, y, z, color, count = 110) => {
    boom.position.set(x, y, z);
    boom.color.copy(color);
    tween(.9, k => { boom.intensity = 1.3 * (1 - k) ** 2; });
    for (let i = 0; i < count; i++) { const up = 1 - 2 * (i + .5) / count, a = i * 2.39996, r = sqrt(1 - up * up), v = i % 3 ? wild(3.6, 4.2) : wild(1.6, 2.2); throwSpark(x, y, z, r * cos(a) * v, up * v, r * sin(a) * v, i % 3 ? color : GOLD, wild(1.4, 2.3), 1.5); }
  };

  /* ---------- Things that change over time ---------- */
  const running = new Set();
  let clock = 0, busyUntil = 0;
  const busy = (seconds = 2.5) => { busyUntil = max(busyUntil, clock + seconds); };
  // Runs `each` with 0 to 1 over some seconds, after a wait
  const tween = (seconds, each, { wait = 0, done } = {}) => {
    const t = { from: clock + wait, seconds, each, done };
    running.add(t);
    busy(wait + seconds + .6);
    return t;
  };

  let day = 1, dayGoal = 1, dayShown = -1;
  const pair = [new T.Color(), new T.Color()], mixInto = (target, a, b, t) => target.copy(pair[0].set(a)).lerp(pair[1].set(b), t);
  let lampPower = 1;
  function light(time) {
    let i = 1;
    while (i < DAY.length - 1 && DAY[i][0] < time) i++;
    const a = DAY[i - 1], b = DAY[i], t = clamp((time - a[0]) / (b[0] - a[0]));
    mixInto(skyColors.uTop.value, a[1], b[1], t);
    mixInto(skyColors.uLow.value, a[2], b[2], t);
    scene.fog.color.copy(skyColors.uLow.value);
    mixInto(sun.color, a[3], b[3], t);
    sun.intensity = lerp(a[4], b[4], t);
    const high = lerp(a[5], b[5], t) * RAD, turn = lerp(a[6], b[6], t) * RAD;
    sun.position.set(sin(turn) * cos(high), sin(high), cos(turn) * cos(high)).multiplyScalar(22).add(sun.target.position);
    mixInto(glow.color, a[7], b[7], t);
    mixInto(glow.groundColor, a[8], b[8], t);
    glow.intensity = lerp(a[9], b[9], t);
    mixInto(water.uDeep.value, a[10], b[10], t);
    mixInto(water.uNear.value, a[11], b[11], t);
    lampPower = lerp(a[12], b[12], t);
    water.uFoam.value.set('#ffffff').multiplyScalar(lerp(1, .62, lampPower));
    mixInto(windows.color, '#4d6470', '#ffd27a', clamp(lampPower * 1.3));
    pools.material.opacity = lampPower * .55;
    for (const g of lanternGlow) g.material.opacity = lampPower * .8;
    beamGlow.uPower.value = lampPower * .42;
    beam.visible = lampPower > .1;
    flare.material.opacity = .15 + lampPower * .85;
    stars.material.opacity = clamp(lampPower * 2 - 1);
    moonDisc.material.opacity = halo.material.opacity = clamp(lampPower * 3 - 2);
    halo.material.opacity *= .35;
    gulls.material.opacity = 1 - clamp(lampPower * 2);
    gulls.visible = gulls.material.opacity > 0;
    dayShown = time;
    renderer.shadowMap.needsUpdate = true;
  }

  /* ---------- Camera ---------- */
  const reach = tiles.flatMap(t => Array.from({ length: 6 }, (_, k) => corner(t, k, 1, t.h))).concat(towns.flat().map(t => [t.x, t.h + .75, t.z]),
    [[lamp.x, lamp.y + .3, lamp.z], [wilds.mountain.x, wilds.mountain.h + 1.7, wilds.mountain.z], [hill.x, hill.h + 1.5, hill.z], [0, 0, 2.6]]);
  const HOME = [0, .35, -.45];
  let width = 1, height = 1, frame = { left: 0, top: 0, right: canvas.clientWidth, bottom: canvas.clientHeight }, mode = 'title';
  const cam = { x: HOME[0], y: HOME[1], z: HOME[2], far: 30, yaw: 0, pitch: .2, sx: 0, sy: 0 };
  let home = { ...cam }, focus = null, drag = 0, dragged = 0, lean = 0, pace = 2.4, settled = false;

  // The closest view from an angle that keeps the whole island inside the free part of the screen
  function fit(yaw, pitch, area) {
    const f = height / 2 / Math.tan(FOV / 2 * RAD), cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
    const seen = reach.map(([x, y, z]) => { x -= HOME[0]; y -= HOME[1]; z -= HOME[2]; return [x * cy - z * sy, -x * sp * sy + y * cp - z * sp * cy, x * sy * cp + y * sp + z * cy * cp]; });
    let near = 8, far = 120, bounds;
    for (let i = 0; i < 22; i++) {
      const d = (near + far) / 2;
      bounds = [1e9, -1e9, 1e9, -1e9];
      for (const [x, y, z] of seen) { const k = f / (d - z), px = x * k, py = -y * k; bounds = [min(bounds[0], px), max(bounds[1], px), min(bounds[2], py), max(bounds[3], py)]; }
      if (bounds[1] - bounds[0] > area.right - area.left || bounds[3] - bounds[2] > area.bottom - area.top) near = d; else far = d;
    }
    return { x: HOME[0], y: HOME[1], z: HOME[2], far, yaw, pitch, sx: (area.left + area.right) / 2 - width / 2 - (bounds[0] + bounds[1]) / 2, sy: (area.top + area.bottom) / 2 - height / 2 - (bounds[2] + bounds[3]) / 2 };
  }
  function aim() {
    if (mode === 'table') {
      const steep = 47 * RAD, across = fit(0, steep, frame), along = fit(-PI / 2, 54 * RAD, frame);
      home = along.far < across.far * .84 ? along : across; // a tall screen looks along the island
    } else home = fit(width > height ? .1 : .62, (width > height ? 10 : 15) * RAD, frame);
  }
  function setCamera(dt) {
    const sway = calm ? 0 : mode === 'table' ? sin(clock * .13) * .035 : sin(clock * .09) * .22;
    if (!dragged && drag) drag = abs(drag) < .002 ? 0 : drag * Math.exp(-dt * .9);
    const f = focus && focus.until > clock ? focus : null;
    const goal = f ? { ...home, x: f.x, y: f.y, z: f.z, far: home.far * f.zoom, sx: (frame.left + frame.right) / 2 - width / 2, sy: (frame.top + frame.bottom) / 2 - height / 2 } : home;
    const k = calm || !settled ? 1 : 1 - Math.exp(-dt * (f ? 4.2 : pace));
    settled = true;
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'sx', 'sy']) cam[key] = lerp(cam[key], goal[key], k);
    cam.far = Math.exp(lerp(Math.log(cam.far), Math.log(goal.far), k));
    lean = lerp(lean, leanGoal, 1 - Math.exp(-dt * 2));
    const yaw = cam.yaw + sway + drag + (mode === 'table' ? lean : 0);
    camera.position.set(cam.x + sin(yaw) * cos(cam.pitch) * cam.far, cam.y + sin(cam.pitch) * cam.far, cam.z + cos(yaw) * cos(cam.pitch) * cam.far);
    camera.lookAt(cam.x, cam.y, cam.z);
    heaven.position.set(camera.position.x, 0, camera.position.z);
    camera.setViewOffset(width, height, -cam.sx, -cam.sy, width, height);
    scene.fog.near = cam.far + 12;
    scene.fog.far = cam.far + 75;
  }
  let leanGoal = 0;
  const lookAt = (x, y, z, zoom = .55, seconds = 1.7) => { if (!calm && mode === 'table') { focus = { x, y, z, zoom, until: clock + seconds }; busy(seconds + 1.5); } };

  /* ---------- What the players have ---------- */
  let shown = null, townOf = [], heard = () => {};
  // Players on the left of the screen get the left side of the island
  function plan(n) {
    const left = Math.ceil(n / 2), pick = count => [[1], [2, 0], [2, 1, 0]][count - 1] || [];
    return [...pick(left), ...pick(n - left).map(t => t + 3)];
  }
  const tone = new T.Color();
  function setTown(town, color) {
    tone.set(color);
    for (let s = 0; s < 9; s++) for (const kind of [1, 2]) kinds[kind].roof.setColorAt(town * 9 + s, tone);
    for (let i = 0; i < 15; i++) roads.base.setColorAt(town * 15 + i, tone);
    for (let i = 0; i < 12; i++) guards.cloth.setColorAt(town * 12 + i, tone);
    for (const mesh of [kinds[1].roof, kinds[2].roof, roads.base, guards.cloth]) mesh.instanceColor.needsUpdate = true;
  }
  const shade = () => { renderer.shadowMap.needsUpdate = true; };
  function grow(spot, to, wait = 0) {
    for (const t of spot.trees) { const from = t.grown; if (from !== to) tween(.25, k => { t.grown = lerp(from, to, k); setTree(t); shade(); }, { wait }); }
  }
  // Drops a building onto its spot, or takes it away
  function raise(town, s, kind, wait, quiet) {
    const p = spots[town][s], id = p.job = {};
    const mine = each => k => { if (p.job === id) { each(k); setSpot(town, s); shade(); } };
    if (!kind) return tween(.28, mine(k => { p.show = 1 - k; if (k === 1) { p.kind = 0; grow(p, 1); } }), { wait });
    grow(p, 0, wait);
    const drop = quiet ? 1.4 : 2.2;
    tween(.34, mine(k => { p.kind = kind; p.show = min(1, .4 + k * 2); p.squash = 1; p.sink = drop * (1 - k * k); }), { wait: wait + .06, done: () => {
      if (p.job !== id) return;
      poof(p.x, p.y, p.z, quiet ? 5 : 10);
      heard(kind === 2 ? 'city' : 'settlement', quiet);
      tween(.42, mine(k => { p.sink = 0; p.squash = 1 - sin(k * PI * 2.2) * .32 * (1 - k); }));
    } });
  }
  function lay(town, i, on, wait) {
    const p = roadSpots[town][i];
    if (!on) return tween(.2, k => { p.show = 1 - k; setRoad(town, i); shade(); }, { wait });
    tween(.26, k => { p.show = min(1, .5 + k); p.lift = .9 * (1 - k * k); setRoad(town, i); shade(); }, { wait, done: () => { p.lift = 0; setRoad(town, i); poof(p.x, p.y, p.z, 4); heard('road', wait > .3); } });
  }
  function post(town, i, on, wait) {
    const p = guardSpots[town][i], from = p.show;
    tween(on ? .4 : .2, k => { p.show = on ? easeBack(k) : from * (1 - k); setGuard(town, i); shade(); }, { wait });
    if (on) tween(.01, () => {}, { wait: wait + .05, done: () => heard('knight') });
  }

  function sync(next, animate = true) {
    const quick = !animate || !shown || calm, fresh = !shown || shown.n !== next.n;
    if (fresh || next.colors.some((c, i) => c !== shown.colors[i])) { townOf = plan(next.n); townOf.forEach((town, i) => setTown(town, next.colors[i])); }
    const owner = Array(6).fill(-1);
    townOf.forEach((town, i) => { owner[town] = i; });
    let wait = 0, gone = 0, last = null; // new pieces land one after another; old ones leave almost together
    const amount = (list, i) => (i < 0 ? 0 : list[i]);
    let changes = 0;
    owner.forEach((i, town) => { const c = amount(next.c, i), s = amount(next.s, i); spots[town].forEach((p, k) => { if ((k < c ? 2 : k < c + s ? 1 : 0) !== (p.want || 0)) changes++; }); });
    const crowd = changes > 3; // a whole table of houses at once lands quickly and quietly
    owner.forEach((i, town) => {
      const c = amount(next.c, i), s = amount(next.s, i), r = min(15, amount(next.r, i)), g = min(12, amount(next.k, i));
      spots[town].forEach((p, k) => {
        const kind = k < c ? 2 : k < c + s ? 1 : 0;
        if (kind === (p.want || 0)) return;
        p.want = kind;
        if (quick) { p.job = null; Object.assign(p, { kind, show: kind ? 1 : 0, sink: 0, squash: 1 }); p.trees.forEach(t => { t.grown = kind ? 0 : 1; setTree(t); }); setSpot(town, k); return; }
        if (!kind) { raise(town, k, 0, gone); gone += .02; return; }
        raise(town, k, kind, wait, crowd);
        last = p;
        wait += crowd ? .09 : .2;
      });
      roadSpots[town].forEach((p, k) => {
        const on = k < r;
        if (on === !!p.want) return;
        p.want = on;
        if (quick) { p.show = on ? 1 : 0; p.lift = 0; setRoad(town, k); } else if (on) { lay(town, k, true, wait); last = p; wait += .1; } else { lay(town, k, false, gone); gone += .02; }
      });
      guardSpots[town].forEach((p, k) => {
        const on = k < g;
        if (on === !!p.want) return;
        p.want = on;
        if (quick) { p.show = on ? 1 : 0; setGuard(town, k); } else if (on) { post(town, k, true, wait); last = p; wait += .1; } else { post(town, k, false, gone); gone += .02; }
      });
    });
    if (last && !crowd) lookAt(last.x, last.y + .25, last.z);
    const cardFor = !quick && next.v.findIndex((v, i) => v > (shown.v[i] ?? 0));
    if (typeof cardFor === 'number' && cardFor >= 0) { const t = towns[townOf[cardFor]][0]; glitter(t.x, t.h + .3, t.z); lookAt(t.x, t.h + .3, t.z, .6); }

    // The lighthouse wears the colors of the Longest Road, the keep flies the flag of the Largest Army
    const after = last ? wait + 1.15 : 0;
    if (fresh || next.road !== shown.road || next.colors[next.road] !== shown.colors[shown.road]) {
      const from = bands.material.color.clone(), to = new T.Color(next.road < 0 ? PLAIN : next.colors[next.road]);
      if (quick) bands.material.color.copy(to);
      else { tween(.6, k => bands.material.color.copy(from).lerp(to, k), { wait: after + .3 }); if (next.road >= 0 && next.road !== shown.road) tween(.01, () => {}, { wait: after, done: () => { lookAt(lamp.x, lamp.y - .5, lamp.z, .55, 1.9); glitter(lamp.x, lamp.y - .3, lamp.z); } }); }
    }
    if (fresh || next.army !== shown.army || next.colors[next.army] !== shown.colors[shown.army]) {
      const to = next.army < 0 ? 0 : 1;
      if (quick) { flag.scale.setScalar(to); if (to) flag.material.color.set(next.colors[next.army]); }
      else {
        const from = flag.scale.x, y = hill.h + 1.38;
        tween(.25, k => flag.scale.setScalar(from * (1 - k)), { wait: after, done: () => {
          if (!to) return;
          flag.material.color.set(next.colors[next.army]);
          lookAt(hill.x, hill.h + .9, hill.z, .55, 1.9);
          tween(.8, k => { flag.scale.setScalar(min(1, k * 3)); flag.position.y = lerp(y - .5, y, easeOut(k)); });
          glitter(hill.x, hill.h + .9, hill.z);
        } });
      }
    }
    dayGoal = next.day;
    if (!shown || calm) day = dayGoal;
    shown = { ...next, colors: [...next.colors], v: [...next.v] };
    shade();
    busy();
  }

  // The town whose turn it is gives a little hop, and the camera leans its way
  function turn(i) {
    if (i < 0 || !townOf.length) { leanGoal = 0; return; }
    const town = townOf[i];
    leanGoal = towns[town][0].x < 0 ? -.1 : .1;
    if (calm) return;
    spots[town].forEach((p, s) => { if (p.kind && !p.sink) tween(.38, k => { p.sink = sin(k * PI) * .22; setSpot(town, s); shade(); }, { wait: s * .05 + .1, done: () => { p.sink = 0; setSpot(town, s); } }); });
  }

  /* ---------- Dice ---------- */
  const tray = new T.Scene(), trayCamera = new T.PerspectiveCamera(30, 1, .1, 60);
  const trayLight = new T.DirectionalLight('#fff3dc', 3.4), dim = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshBasicMaterial({ color: '#04121c', transparent: true, opacity: 0, depthWrite: false }));
  trayLight.position.set(-4, 10, 5);
  trayLight.castShadow = true;
  trayLight.shadow.mapSize.set(1024, 1024);
  Object.assign(trayLight.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  trayLight.shadow.radius = 5;
  const floor3 = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-PI / 2), new T.ShadowMaterial({ opacity: .5 }));
  floor3.receiveShadow = true;
  dim.renderOrder = -1;
  tray.add(trayLight, new T.HemisphereLight('#ffffff', '#7a8a94', 2), floor3, dim);
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function face(value, back, pip) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 256;
    g.fillStyle = back; g.fillRect(0, 0, 256, 256);
    for (const k of PIPS[value]) {
      const x = 62 + k % 3 * 66, y = 62 + floor(k / 3) * 66;
      g.fillStyle = pip; g.beginPath(); g.arc(x, y, 25, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(x, y, 25, PI, 2 * PI); g.arc(x, y + 7, 25.5, 2 * PI, PI, true); g.fill();
    }
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  const SIDES = [3, 4, 1, 6, 2, 5]; // values on +x, -x, +y, -y, +z, -z
  const OUT = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => new T.Vector3(...a)), UP = new T.Vector3(0, 1, 0);
  const dieShape = new T.RoundedBoxGeometry(1.5, 1.5, 1.5, 5, .22);
  const dice = [0, 1].map(() => { const m = new T.Mesh(dieShape, SIDES.map(() => new T.MeshStandardMaterial({ roughness: .38 }))); m.castShadow = m.receiveShadow = true; m.visible = false; tray.add(m); return m; });
  const dress = (die, back, pip) => die.material.forEach((m, i) => { if (m.map) m.map.dispose(); m.map = face(SIDES[i], back, pip); m.needsUpdate = true; });
  dress(dice[0], '#fff4d8', '#1c2c36');
  let trayOn = 0, dressed = '';
  function roll(values, back, pip, fromLeft) {
    if (dressed !== back) { dress(dice[1], back, pip); dressed = back; }
    const side = fromLeft ? -1 : 1, wasOn = trayOn;
    trayOn = 1;
    tween(.18, k => { dim.material.opacity = lerp(wasOn ? .62 : 0, .62, k); });
    return Promise.all(dice.map((die, i) => new Promise(done => {
      const rest = quat.clone().setFromUnitVectors(OUT[SIDES.indexOf(values[i])], UP);
      rest.premultiply(new T.Quaternion().setFromAxisAngle(UP, wild(-.5, .5)));
      const spin = new T.Vector3(wild(-.5, .5), wild(-.25, .25), -side).normalize(), turns = wild(3.1, 4) * PI, x1 = i ? 1.25 : -1.25, z1 = wild(-.35, .35), z0 = z1 + wild(1, 3), x0 = side * 9;
      const q = new T.Quaternion(), hits = [.3, .56, .75, .88], tall = [2.6, 1.15, .5, .16];
      let hit = 0;
      const length = 1.15 + i * .12;
      if (calm) { die.visible = true; die.scale.setScalar(1); die.position.set(x1, .75, z1); die.quaternion.copy(rest); return done(); }
      tween(length, k => {
        die.visible = true;
        die.scale.setScalar(1);
        const slow = 1 - (1 - k) ** 2.4;
        q.setFromAxisAngle(spin, turns * (1 - slow));
        die.quaternion.copy(q).multiply(rest);
        const e = m4.makeRotationFromQuaternion(die.quaternion).elements, stand = .75 * (abs(e[1]) + abs(e[5]) + abs(e[9])) - .09 * (abs(e[1]) + abs(e[5]) + abs(e[9]) - 1) * 2;
        let up = 0;
        if (k < hits[0]) up = tall[0] * (1 - (k / hits[0]) ** 2);
        else for (let b = 0; b < 3; b++) if (k >= hits[b] && k < hits[b + 1]) { const u = (k - hits[b]) / (hits[b + 1] - hits[b]); up = tall[b + 1] * 4 * u * (1 - u); }
        if (hit < 4 && k >= hits[hit]) heard('clack', 1 - hit++ * .22);
        die.position.set(lerp(x0, x1, slow), stand + up, lerp(z0, z1, slow));
        shade();
      }, { done });
    })));
  }
  function clearDice() {
    if (!trayOn) return;
    tween(calm ? .01 : .22, k => { dim.material.opacity = .62 * (1 - k); dice.forEach(d => d.scale.setScalar(max(.001, 1 - k))); }, { done: () => { trayOn = 0; dice.forEach(d => { d.visible = false; }); } });
  }
  // A seven darkens the island for a moment
  const storm = () => { if (!calm) tween(2.2, k => { renderer.toneMappingExposure = 1 - .5 * sin(min(1, k * 1.6) * PI / 2) * (1 - max(0, k - .6) / .4); }, { done: () => { renderer.toneMappingExposure = 1; } }); };

  /* ---------- Winning ---------- */
  let party = null;
  function celebrate(i) {
    party = { color: new T.Color(shown.colors[i]).lerp(new T.Color('#ffffff'), .18), next: clock + .5, town: townOf[i], jump: clock + .6 };
    dayGoal = 1;
  }

  /* ---------- Drawing ---------- */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    width = w; height = h;
    renderer.setPixelRatio(min(devicePixelRatio || 1, 2) * quality);
    renderer.setSize(w, h, false);
    camera.aspect = trayCamera.aspect = w / h;
    const wide = max(1, .8 / camera.aspect);
    trayCamera.position.set(0, 12.5 * wide, 7.6 * wide);
    trayCamera.lookAt(0, .2, .35);
    dim.position.copy(trayCamera.position).multiplyScalar(-1);
    dim.quaternion.copy(trayCamera.quaternion);
    aimDice();
  }
  // The dice land in the middle of the free area too
  const aimDice = () => trayCamera.setViewOffset(width, height, 0, height / 2 - (frame.top + frame.bottom) / 2, width, height);
  let quality = 1, slowFrames = 0, countedFrames = 0;

  function step(dt) {
    clock += dt;
    for (const t of [...running]) {
      const k = (clock - t.from) / t.seconds;
      if (k < 0) continue;
      t.each(clamp(k));
      if (k >= 1) { running.delete(t); if (t.done) t.done(); }
    }
    if (day !== dayGoal) { const k = 1 - Math.exp(-dt * 1.5); day = abs(day - dayGoal) < .002 ? dayGoal : lerp(day, dayGoal, k); }
    if (day !== dayShown) light(day);

    water.uTime.value = calm ? 0 : clock;
    if (!calm) {
      sails.rotation.z = clock * .7;
      beam.rotation.set(0, clock * .35, 0);
      const p = flagShape.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, sin(flagRest[i * 3] * 11 - clock * 7) * .05 * flagRest[i * 3] * 3);
      p.needsUpdate = true;
      flagShape.computeVertexNormals();
      const wing = gulls.geometry.attributes.position;
      if (gulls.visible) {
        for (let i = 0; i < 5; i++) {
          const a = clock * (.16 + i * .012) + i * 1.35, r = 4.6 + i * .5, x = cos(a) * r, z = sin(a) * r * .8 - .6, y = 2.5 + i * .16 + sin(clock * .5 + i) * .2, dx = -sin(a), dz = cos(a), f = sin(clock * (5 + i * .4) + i) * .07 + .025, s = .15;
          const nose = [x + dx * .045, y, z + dz * .045], tail = [x - dx * .025, y, z - dz * .025];
          wing.array.set([...nose, ...tail, x + dz * s - dx * .04, y + f, z - dx * s - dz * .04, ...tail, ...nose, x - dz * s - dx * .04, y + f, z + dx * s - dz * .04], i * 18);
        }
        wing.needsUpdate = true;
      }
      for (const b of boats) {
        const bob = sin(clock * 1.3 + b.phase * 5);
        if (b.speed) { const a = clock * b.speed + b.phase; b.m.position.set(cos(a) * b.rx, bob * .025, sin(a) * b.rz - .4); b.m.rotation.set(bob * .04, -Math.atan2(cos(a) * b.rz * Math.sign(b.speed), -sin(a) * b.rx * Math.sign(b.speed)) + PI / 2, bob * .06); }
        else { b.m.position.set(b.phase * 1.32, bob * .02, b.z + .35); b.m.rotation.set(0, b.phase > 0 ? .25 : -.2 + PI, bob * .07); b.m.scale.setScalar(.72); }
      }
    }
    if (party && clock > party.next && !calm) {
      const a = wild(-.9, .9);
      burst(HOME[0] + a * 7, wild(3.4, 6), wild(-7, -3), party.color);
      heard('firework');
      party.next = clock + wild(.35, .85);
      busy(3);
      if (clock > party.jump) { turn(townOf.indexOf(party.town)); party.jump = clock + 1.6; }
    }
    dust.forEach((d, i) => {
      if (d.life <= 0 && !d.drawn) return;
      d.life -= dt * 2.1;
      d.drawn = d.life > 0;
      if (d.drawn) { d.x += d.vx * dt * d.life; d.z += d.vz * dt * d.life; d.y += dt * .22; }
      puffs.setMatrixAt(i, d.drawn ? matrix(d.x, d.y, d.z, i, i, 0, d.size * sin(d.life * PI) * 1.1) : NONE);
      puffs.instanceMatrix.needsUpdate = true;
    });
    if (sparksOn) {
      sparksOn = false;
      const p = sparkShape.attributes.position.array, c = sparkShape.attributes.color.array;
      spark.forEach((s, i) => {
        if (s.life > 0) {
          s.life -= dt * s.fade;
          s.vy -= s.weight * dt;
          const drag3 = Math.exp(-dt * (s.weight > 1 ? 1.1 : .4));
          s.vx *= drag3; s.vy *= drag3; s.vz *= drag3;
          s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
          sparksOn = true;
        }
        const on = max(0, s.life || 0), bright = min(1, on * 1.8) * 1.4;
        p[i * 3] = s.x || 0; p[i * 3 + 1] = on ? s.y : -50; p[i * 3 + 2] = s.z || 0;
        if (s.color) { c[i * 3] = s.color.r * bright; c[i * 3 + 1] = s.color.g * bright; c[i * 3 + 2] = s.color.b * bright; }
      });
      sparkShape.attributes.position.needsUpdate = sparkShape.attributes.color.needsUpdate = true;
      busy(.5);
    }
    sparks.visible = sparksOn;
    setCamera(dt);
    moon.quaternion.copy(camera.quaternion);
  }
  function draw() {
    renderer.clear();
    renderer.render(scene, camera);
    if (trayOn) { renderer.clearDepth(); shade(); renderer.render(tray, trayCamera); }
  }

  let before = 0, asleep = false, handle = 0;
  function loop(now) {
    handle = requestAnimationFrame(loop);
    const idle = clock > busyUntil && !dragged;
    // Slower drawing while nothing happens, to save battery
    if (now - before < (!idle ? 10 : clock > busyUntil + 60 ? 48 : 32)) return;
    const dt = min(.12, (now - before) / 1000);
    if (!idle && before) { // sharpness drops on phones that can't keep up
      countedFrames++;
      if (now - before > 42) slowFrames++;
      if (countedFrames === 50) { if (slowFrames > 25 && renderer.getPixelRatio() > .9) { quality *= .75; if (renderer.getPixelRatio() < 1.1) sun.castShadow = false; resize(); } countedFrames = slowFrames = 0; }
    }
    before = now;
    step(dt);
    draw();
  }

  resize();
  new ResizeObserver(() => { resize(); aim(); busy(1); }).observe(canvas);
  light(1);

  return {
    sync, turn, roll, clearDice, storm, celebrate,
    set onSound(listener) { heard = listener; },
    // Shows the title, the table or the winner, keeping the island inside the free area of the screen
    show(what, area, { jump = false } = {}) {
      if (what !== mode) { pace = 1.5; tween(2.6, () => {}, { done: () => { pace = 2.4; } }); focus = null; if (what !== 'won') party = null; }
      mode = what;
      frame = area;
      aim();
      aimDice();
      if (jump) settled = false;
      if (what === 'title') { day = dayGoal = 1; }
      busy(3);
    },
    drag(amount, holding) { dragged = holding; drag = clamp(drag + amount, -1.5, 1.5); busy(2); },
    pause(on) { if (on === asleep) return; asleep = on; if (on) cancelAnimationFrame(handle); else { before = 0; handle = requestAnimationFrame(loop); } },
    start() { handle = requestAnimationFrame(loop); },
    // For tests: moves time on by hand and draws once
    advance(seconds, frames = 20) { for (let i = 0; i < frames; i++) step(seconds / frames); draw(); },
    get info() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, quality, day, busy: clock < busyUntil }; }
  };
}
