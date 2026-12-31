// The street photos of the other two captchas: one photo cut into 4 by 4 squares, or nine small ones. Drawn on a canvas and
// then made as bad as the real ones: few pixels, grain, washed out colors. What is where is worked out without a page.
import { chance } from './chance.js';

export const SIDE = 400; // a photo is this wide and high, in its own units

/** What to look for. many: how the question calls it. one: what a screen reader says for a photo of it. */
export const THINGS = {
  lights: { many: 'traffic lights', one: 'A traffic light' },
  bus: { many: 'buses', one: 'A bus' },
  bicycle: { many: 'bicycles', one: 'A bicycle' },
  hydrant: { many: 'fire hydrants', one: 'A fire hydrant' },
  crosswalk: { many: 'crosswalks', one: 'A crosswalk' },
  car: { many: 'cars', one: 'A car' },
  boat: { many: 'boats', one: 'A boat' },
  palm: { many: 'palm trees', one: 'A palm tree' },
};
const IN_STREET = ['lights', 'bus', 'bicycle', 'hydrant', 'crosswalk'];
const IN_PHOTOS = ['bus', 'boat', 'lights', 'palm', 'bicycle', 'car', 'hydrant'];

// ---------------------------------------------------------------- what is where

/** The camera of every street: x to the right, y up and z away from it, in meters. */
const LENS = 330;
const HORIZON = 188;
let eye = 0; // where the camera stands: 0 is the middle of the road
const at = (x, y, z) => [200 + (LENS * (x - eye)) / z, HORIZON - (LENS * (y - 1.6)) / z];

/** The thing in this street: what has to be found (core), and what belongs to it but nobody can agree on (rest). Boxes are x, y, w, h. */
export function streetOf(round) {
  const rnd = chance(round * 31 + 5);
  const what = IN_STREET[round % IN_STREET.length];
  const flip = rnd() < 0.5;
  const mirror = (boxes) => (flip ? boxes.map(([x, y, w, h]) => [SIDE - x - w, y, w, h]) : boxes);
  const scene = { what, flip, seed: round };
  if (what === 'lights') {
    const pole = rnd.from(318, 352);
    const top = rnd.from(26, 56);
    const far = rnd.from(70, 140);
    const heads = [[far, top, 1.3], [pole - rnd.from(92, 112), top, 1.3], [pole, rnd.from(186, 206), 1.15]].map(([x, y, k]) => ({ x, y, k }));
    Object.assign(scene, { pole, top, far, heads });
    scene.core = heads.map(({ x, y, k }) => [x - 17 * k, y, 34 * k, 86 * k]);
    scene.rest = [[pole - 6, top - 14, 12, 330], [far - 12, top - 14, pole - far + 12, 14]];
  } else if (what === 'bus') {
    const z = rnd.from(6.4, 7.8);
    const x = rnd.from(-1.9, -0.6);
    const [x0, y0] = at(x - 1.25, 3.15, z);
    const [x1, y1] = at(x + 1.25, 0.25, z);
    Object.assign(scene, { x, z });
    scene.core = [[x0, y0, x1 - x0, y1 - y0]];
    scene.rest = [[x0 - 16, y0 - 4, x1 - x0 + 40, y1 - y0 + 18]];
  } else if (what === 'bicycle') {
    const k = rnd.from(1.75, 2.15);
    const x = rnd.from(150, 250);
    const y = rnd.from(340, 378);
    Object.assign(scene, { x, y, k });
    scene.core = [[x - 54 * k, y - 46 * k, 46 * k, 46 * k], [x + 8 * k, y - 46 * k, 46 * k, 46 * k], [x - 22 * k, y - 62 * k, 48 * k, 46 * k]];
    scene.rest = [[x - 56 * k, y - 78 * k, 112 * k, 80 * k]];
  } else if (what === 'hydrant') {
    const k = rnd.from(1.8, 2.25);
    const x = rnd.from(110, 180);
    const y = rnd.from(350, 385);
    Object.assign(scene, { x, y, k });
    scene.core = [[x - 17 * k, y - 78 * k, 34 * k, 78 * k]];
    scene.rest = [[x - 30 * k, y - 90 * k, 60 * k, 92 * k]];
  } else {
    const z = rnd.from(3.1, 3.7);
    const long = rnd.from(1.5, 2.1);
    const [, y0] = at(0, 0, z + long);
    const [, y1] = at(0, 0, z);
    const [x0] = at(-4.5, 0, z + long * 0.5);
    const [x1] = at(4.5, 0, z + long * 0.5);
    Object.assign(scene, { z, long });
    scene.core = [[Math.max(0, x0), y0, Math.min(SIDE, x1) - Math.max(0, x0), y1 - y0]];
    scene.rest = [[0, y0 - 4, SIDE, y1 - y0 + 8]];
  }
  scene.core = mirror(scene.core);
  scene.rest = mirror(scene.rest);
  return scene;
}

const shared = ([x, y, w, h], [a, b, c, d]) => Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) * Math.max(0, Math.min(y + h, b + d) - Math.max(y, b));

/** Which squares must be picked, and which may be: a square with only a corner of it, or with the pole, is right both ways. */
export function squaresOf(scene, across = 4) {
  const size = SIDE / across;
  const must = new Set();
  const may = new Set();
  for (let i = 0; i < across * across; i++) {
    const cell = [(i % across) * size, Math.floor(i / across) * size, size, size];
    // A good part of the square is full of it, or a good part of the thing is in this square.
    if (scene.core.some((box) => shared(cell, box) >= Math.min(0.2 * size ** 2, 0.36 * box[2] * box[3]))) must.add(i);
    else if ([...scene.core, ...scene.rest].some((box) => shared(cell, box) > 0)) may.add(i);
  }
  return { must, may };
}

/** Nine photos: three or four of them show it. */
export function photosOf(round) {
  const rnd = chance(round * 17 + 3);
  const what = IN_PHOTOS[round % IN_PHOTOS.length];
  const many = rnd() < 0.5 ? 3 : 4;
  const others = rnd.shuffle(IN_PHOTOS.filter((name) => name !== what));
  const shown = rnd.shuffle(Array.from({ length: 9 }, (_, i) => (i < many ? what : others[i % others.length])));
  return { what, shown, must: new Set(shown.flatMap((name, i) => (name === what ? [i] : []))), may: new Set() };
}

/** right: everything and nothing else. some: nothing wrong yet, but there is more. wrong: something that is not it. */
export function judge({ must, may }, picked) {
  if ([...picked].some((i) => !must.has(i) && !may.has(i))) return 'wrong';
  return [...must].every((i) => picked.has(i)) ? 'right' : 'some';
}

// ---------------------------------------------------------------- the pen

const mix = (a, b, k) => {
  const [x, y] = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const dark = (c, k) => mix(c, '#14161a', k);
const pale = (c, k) => mix(c, '#ffffff', k);

function pen(g) {
  const down = (y, h, colors) => { const f = g.createLinearGradient(0, y, 0, y + h); colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c)); return f; };
  const across = (x, w, colors) => { const f = g.createLinearGradient(x, 0, x + w, 0); colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c)); return f; };
  return {
    g, down, across,
    box(fill, x, y, w, h, r = 0) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); },
    oval(fill, x, y, rx, ry = rx, turn = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); g.fill(); },
    poly(fill, points) { g.fillStyle = fill; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); },
    path(fill, d) { g.fillStyle = fill; g.fill(new Path2D(d)); },
    line(color, width, d) { g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(new Path2D(d)); },
    put(x, y, k, draw, flip = false) { g.save(); g.translate(x, y); g.scale(flip ? -k : k, k); draw(this); g.restore(); },
    glow(color, x, y, r) { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, color); f.addColorStop(1, 'rgb(0 0 0 / 0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); },
  };
}

// ---------------------------------------------------------------- the things. Each stands on 0, 0 and goes up to about -100

/** One head of a traffic light, hanging from its top at 0, 0. lit: 0 red, 1 amber, 2 green. */
function lightHead(p, lit, shell) {
  p.box(dark(shell, 0.45), -17, 0, 34, 86, 4);
  p.box(p.across(-15, 30, [pale(shell, 0.16), shell, dark(shell, 0.3)]), -15, 1.5, 30, 83, 3);
  ['#f0412e', '#f7b52b', '#37d98a'].forEach((color, i) => {
    const y = 15.500 + i * 27.500;
    p.oval('#0c0e0f', 0, y, 11.5);
    p.oval(i === lit ? color : dark(color, 0.76), 0, y + 0.6, 9.6);
    if (i === lit) { p.oval(pale(color, 0.62), -1.500, y - 1, 4.6); p.glow(`${color}88`, 0, y, 30); }
    p.path(dark(shell, 0.62), `M-13 ${y + 1}C-13 ${y - 17} 13 ${y - 17} 13 ${y + 1}C10 ${y - 9}-10 ${y - 9}-13 ${y + 1}Z`);
  });
}
function lightPost(p, rnd) {
  p.box(p.across(-3, 6, ['#8a9090', '#555c5e', '#2f3436']), -3, -72, 6, 90);
  p.put(0, -106, 0.92, () => lightHead(p, rnd.pick([0, 0, 2, 1]), rnd.pick(['#d9a520', '#2b3032', '#2f4a3b'])));
}

/** A bicycle from the side, 108 wide. */
function bicycle(p, rnd) {
  const paint = rnd.pick(['#b3322b', '#2a5d8f', '#2d6b4a', '#22262a', '#c9b23a']);
  p.oval('rgb(10 12 16 / 0.35)', 0, 0, 58, 4);
  for (const x of [-31, 31]) {
    p.g.strokeStyle = 'rgb(190 196 200 / 0.75)';
    p.g.lineWidth = 0.6;
    p.g.beginPath();
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; p.g.moveTo(x, -23); p.g.lineTo(x + 20 * Math.cos(a), -23 + 20 * Math.sin(a)); }
    p.g.stroke();
    p.g.strokeStyle = '#a9b0b3';
    p.g.lineWidth = 1.2;
    p.g.beginPath(); p.g.arc(x, -23, 19.4, 0, 7); p.g.stroke();
    p.g.strokeStyle = '#16181a';
    p.g.lineWidth = 3.4;
    p.g.beginPath(); p.g.arc(x, -23, 21.5, 0, 7); p.g.stroke();
    p.oval('#7d8588', x, -23, 2.6);
  }
  p.line('#4a4f52', 1.4, 'M-31-25L-4-26M-31-21L-4-17'); // the chain
  p.line(dark(paint, 0.25), 3.4, 'M-31-23L-13-52M-31-23L-4-21');
  p.line(paint, 4, 'M-4-21L-15-58M-4-21L20-54M-13-52L19-56M18-62L31-23');
  p.line(pale(paint, 0.45), 1, 'M-12-53L18-57');
  p.oval('#3a3f42', -4, -21, 6);
  p.line('#22262a', 2.4, 'M-4-21L3-11M0-10.500H7');
  p.line('#5b6265', 2.6, 'M-15-58L-17-65');
  p.path('#17191b', 'M-29-68Q-18-71-7-67Q-5-65-9-64.500Q-20-62-28-63.500Z');
  p.line('#5b6265', 2.8, 'M18-62L16-70');
  p.line('#1b1d1f', 3.2, 'M16-70Q24-76 31-70Q32-65 27-64');
}

/** A fire hydrant, 90 high. */
function hydrant(p, rnd) {
  const paint = rnd.pick(['#c3271f', '#d8391f', '#d9a21b', '#b81f2d']);
  const round = (x, w) => p.across(x, w, [dark(paint, 0.35), pale(paint, 0.2), paint, dark(paint, 0.55)]);
  p.oval('rgb(10 12 16 / 0.4)', 4, 0, 32, 5);
  p.box(round(-19, 38), -19, -8, 38, 8, 2);
  p.box(round(-13, 26), -13, -58, 26, 52);
  p.box(round(-17, 34), -17, -62, 34, 7, 2);
  p.path(round(-15, 30), 'M-15-62C-15-76-8-82 0-82S15-76 15-62Z');
  p.box(round(-4, 8), -4, -89, 8, 9, 1.5);
  for (const s of [-1, 1]) { p.box(p.down(-51, 14, [pale(paint, 0.25), paint, dark(paint, 0.5)]), s < 0 ? -24 : 12, -51, 12, 14, 2); p.box(p.down(-49, 10, [pale(paint, 0.1), dark(paint, 0.5)]), s < 0 ? -28 : 24, -49, 4, 10, 1); }
  p.oval(dark(paint, 0.5), 0, -39, 10.5);
  p.oval(round(-9, 18), 0, -39.500, 9);
  p.box(dark(paint, 0.4), -3, -42.500, 6, 6, 1);
  p.box('rgb(255 255 255 / 0.28)', -8, -57, 3, 46, 1.5);
  p.line('#3b3f42', 1.2, 'M9-36Q18-26 14-14');
}

/** The front of a bus, 100 wide and 118 high. */
function busFront(p, rnd, paint = rnd.pick(['#c8322a', '#e2b01c', '#2e6db0', '#e9e6dc', '#2f8a63'])) {
  p.oval('rgb(8 10 14 / 0.5)', 0, 0, 58, 6);
  p.box('#101214', -43, -12, 17, 13, 3);
  p.box('#101214', 26, -12, 17, 13, 3);
  p.box(p.down(-118, 112, [pale(paint, 0.25), paint, dark(paint, 0.25)]), -50, -118, 100, 112, 9);
  p.box('#0e1113', -40, -113, 80, 13, 3);
  p.g.fillStyle = '#ffb545';
  p.g.font = '700 10px Verdana, sans-serif';
  p.g.textAlign = 'center';
  p.g.save();
  if (p.g.getTransform().a < 0) p.g.scale(-1, 1); // the photo is turned round, the letters are not
  p.g.fillText(`${Math.floor(rnd.from(2, 98))} ${rnd.pick(['CENTRAL', 'HARBOR', 'MARKET', 'AIRPORT'])}`, 0, -102.500);
  p.g.restore();
  p.box(p.down(-97, 52, ['#8fa9b8', '#40525e', '#1c252b']), -46, -97, 92, 50, 5);
  p.path('rgb(255 255 255 / 0.18)', 'M-40-97H-8L-26-47H-46V-80Z');
  p.box(dark(paint, 0.4), -1.500, -97, 3, 50);
  p.oval('#22292d', -20, -60, 7, 8); // whoever drives it
  p.line('#14181b', 1.6, 'M-34-48L-12-62M12-48L34-62');
  p.box(dark(paint, 0.18), -50, -40, 100, 4);
  for (const s of [-1, 1]) { p.oval('#23282b', s * 37, -26, 8.5, 7); p.oval('#fff3cf', s * 37, -26, 6.6, 5.4); p.box('#e57a1f', s * 37 - 5, -36, 10, 3.6, 1); p.box('#15181a', s < 0 ? -61 : 54, -96, 7, 21, 2.5); p.line('#15181a', 2, s < 0 ? 'M-50-104L-58-96' : 'M50-104L58-96'); }
  p.box('#22282b', -24, -31, 48, 12, 2);
  p.box('#eceae0', -11, -15, 22, 7, 1);
  p.box(dark(paint, 0.5), -50, -9, 100, 4, 2);
}

/** A bus from the side, 190 wide. */
function busSide(p, rnd) {
  const paint = rnd.pick(['#e2ab17', '#c8322a', '#2e6db0', '#e6e2d6']);
  p.oval('rgb(8 10 14 / 0.45)', 0, 0, 100, 5);
  p.box(p.down(-80, 72, [pale(paint, 0.3), paint, dark(paint, 0.3)]), -95, -80, 190, 72, 8);
  p.box('#1a2126', -90, -72, 180, 27, 3);
  for (let i = 0; i < 7; i++) p.box(p.down(-70, 23, ['#a9c0cc', '#566b78', '#27333b']), -87 + i * 25.500, -70, 22, 23, 2);
  p.box(p.down(-70, 58, ['#8ea4b0', '#2b373e']), 66, -70, 21, 57, 2);
  p.box(dark(paint, 0.4), 75.500, -70, 2, 57);
  p.box(dark(paint, 0.45), -95, -36, 158, 3);
  p.box(dark(paint, 0.45), -95, -28, 158, 2);
  p.box('#f8e8b0', 90, -26, 5, 8, 1);
  p.box('#b32018', -95, -28, 4, 9, 1);
  for (const x of [-58, 42]) { p.oval(dark(paint, 0.7), x, -11, 15); p.oval('#121416', x, -11, 12); p.oval('#8d9599', x, -11, 5.5); }
}

/** A car from the side, 150 wide. */
function carSide(p, rnd) {
  const paint = rnd.pick(['#8e1f22', '#c9ccce', '#25415e', '#e8b821', '#3e4a44', '#d8d4c6']);
  p.oval('rgb(8 10 14 / 0.45)', 0, 0, 80, 5);
  p.path(p.down(-48, 42, [pale(paint, 0.3), paint, dark(paint, 0.45)]), 'M-75-12Q-77-27-66-30L-44-32Q-32-50-14-50H14Q30-50 42-32L66-28Q77-25 75-11Q74-7 68-7H-70Q-75-7-75-12Z');
  p.path(p.down(-46, 16, ['#a4b8c2', '#2c3940']), 'M-37-32Q-28-46-13-46H-3V-31.500Z');
  p.path(p.down(-46, 16, ['#a4b8c2', '#2c3940']), 'M1-46H13Q25-46 35-31.500H1Z');
  p.line(dark(paint, 0.5), 1, 'M-1-32V-10M-38-30V-14M36-30V-18');
  p.box(dark(paint, 0.4), 6, -28, 8, 2, 1);
  p.oval('#fff1c4', 70, -22, 4, 3.6);
  p.oval('#b3211b', -73, -23, 3, 4);
  p.box('#25292b', -76, -13, 152, 4, 2);
  for (const x of [-45, 46]) { p.oval('#0b0c0d', x, -12, 15); p.oval('#17191b', x, -11.500, 12.5); p.oval('#a4abae', x, -11.500, 7); p.oval('#4d5457', x, -11.500, 2.6); }
}

/** A small sailing boat, 118 high. It lies in the water, so 0 is the waterline. */
function boat(p, rnd) {
  const paint = rnd.pick(['#e9e6de', '#2b4d74', '#a5312a']);
  p.line('#5d5348', 2.4, 'M2-16V-118');
  p.path(p.across(4, 44, ['#fbf8ee', '#d5cfbd']), 'M5-114C22-86 38-48 46-26H5Z');
  p.path(p.across(-34, 34, ['#c9c3b2', '#f5f1e4']), 'M-1-106C-12-80-26-46-36-28H-1Z');
  p.line('rgb(90 84 70 / 0.35)', 0.8, 'M5-88L22-82M5-62L33-57M5-42L41-39');
  p.path(p.down(-22, 22, [pale(paint, 0.25), paint, dark(paint, 0.5)]), 'M-58-22H62Q56-4 40 2H-38Q-52-4-58-22Z');
  p.line(dark(paint, 0.55), 1.6, 'M-56-18H60');
  p.box('#e8e2d2', -28, -31, 34, 10, 3);
  p.box('#2a3942', -22, -28, 8, 4.5, 1);
  p.box('#2a3942', -10, -28, 8, 4.5, 1);
}

/** A palm tree, 118 high. */
function palm(p, rnd) {
  const lean = rnd.from(-12, 12);
  p.oval('rgb(8 10 14 / 0.3)', 8, 0, 26, 4);
  p.path(p.across(-6, 14, ['#a58a68', '#7b6248', '#4c3b2b']), `M-6 2C-3-30 ${lean - 5}-60 ${lean - 3}-88H${lean + 3}C${lean + 4}-58 4-30 7 2Z`);
  for (let i = 0; i < 13; i++) p.line('rgb(50 36 24 / 0.5)', 1, `M${-4 + (lean * i) / 14} ${-6 - i * 6.200}h7`);
  for (const [i, a] of [-3.35, 0.2, -2.9, -0.25, -2.45, -0.7, -1.95, -1.15, -1.55].entries()) {
    const long = rnd.from(40, 50);
    const [ex, ey] = [lean + long * Math.cos(a), -88 + long * Math.sin(a) * 0.72 + 15];
    const [mx, my] = [lean + long * 0.55 * Math.cos(a), -88 + long * 0.62 * Math.sin(a) - 9];
    const green = i % 3 ? '#3f6b34' : '#2c5029';
    p.path(green, `M${lean}-90Q${mx} ${my - 5} ${ex} ${ey}Q${mx + 2} ${my + 8} ${lean}-86Z`);
    for (let t = 0.25; t < 1; t += 0.09) { const u = 1 - t; const x = u * u * lean + 2 * u * t * mx + t * t * ex; const y = u * u * -89 + 2 * u * t * my + t * t * ey; p.line(dark(green, i % 2 ? 0 : 0.2), 2, `M${x} ${y}l${2 * Math.cos(a)} ${10 - 5 * t}`); }
  }
  p.oval('#5a4426', lean - 3, -85, 3.4);
  p.oval('#6a5230', lean + 3, -84, 3.4);
}

// ---------------------------------------------------------------- the street

const MOODS = [
  { sky: ['#7fa6c4', '#b9ccd3', '#dfe1d8'], haze: '#cfd6d3', cast: [1.04, 1, 0.92], sun: 0.2 },
  { sky: ['#a6adb0', '#c3c7c5', '#d9d8d0'], haze: '#c9cbc7', cast: [0.98, 1.01, 0.99], sun: 0 },
  { sky: ['#6f8fb0', '#c7b9a6', '#eccfa2'], haze: '#dac6a8', cast: [1.1, 0.99, 0.84], sun: 0.3 },
];

/** A box in the street, seen from the camera: its side and the end that faces us. */
function block(p, x0, x1, z0, z1, h, side, front) {
  const near = x0 > 0 ? x0 : x1; // the side towards the middle of the road
  p.poly(side, [at(near, 0, z0), at(near, h, z0), at(near, h, z1), at(near, 0, z1)]);
  p.poly(front, [at(x0, 0, z0), at(x0, h, z0), at(x1, h, z0), at(x1, 0, z0)]);
}

function house(p, rnd, s, z0, z1, mood) {
  const wall = rnd.pick(['#a7674d', '#c2a67e', '#8d7a6a', '#b9b3a4', '#7d8a8c', '#c98f6a', '#a3a78f']);
  const h = rnd.from(8, 17);
  const far = (z) => Math.min(0.72, z / 62);
  const tone = (c, z) => mix(c, mood.haze, far(z));
  const lit = s > 0 ? 0 : 0.24;
  const side = tone(dark(wall, 0.12 + lit), (z0 + z1) / 2);
  block(p, s > 0 ? 7.4 : -30, s > 0 ? 30 : -7.4, z0, z1, h, side, tone(dark(wall, 0.4), z0));
  const x = 7.4 * s;
  const quad = (fill, a, b, y0, y1) => p.poly(fill, [at(x, y0, a), at(x, y1, a), at(x, y1, b), at(x, y0, b)]);
  quad(tone(dark(wall, 0.45), z0), z0, z1, h - 0.6, h);
  const glass = tone(rnd.pick(['#2d3a42', '#3a464a', '#27323a']), z0);
  for (let y = 4.4; y < h - 2; y += 3) {
    for (let z = z0 + 0.8; z < z1 - 1.2; z += 2.3) {
      quad(tone(pale(wall, 0.35), z), z - 0.12, z + 1.32, y - 0.2, y + 1.9);
      quad(rnd() < 0.16 ? tone('#d8c489', z) : glass, z, z + 1.2, y, y + 1.7);
    }
  }
  quad(tone('#23292c', z0), z0 + 0.5, z1 - 0.5, 0.5, 2.9);
  quad(tone(rnd.pick(['#7d2a26', '#2b5a48', '#30527a', '#b98a2f']), z0), z0 + 0.4, z1 - 0.4, 2.9, 3.6);
  if (rnd() < 0.6) { const c = tone(rnd.pick(['#b23b2e', '#dfd6bf', '#2f6a55']), z0); p.poly(c, [at(x, 3, z0 + 0.6), at(x - 1.3 * s, 2.4, z0 + 0.6), at(x - 1.3 * s, 2.4, z1 - 0.6), at(x, 3, z1 - 0.6)]); }
}

function parked(p, rnd, s, z, mood) {
  const paint = mix(rnd.pick(['#8c8f92', '#6e2326', '#2c3f55', '#d5d2c8', '#1f2326', '#53604f']), mood.haze, Math.min(0.6, z / 55));
  const x0 = s > 0 ? 2.9 : -4.5;
  const x1 = x0 + 1.6;
  const [cx, cy] = at((x0 + x1) / 2, 0, z);
  const k = LENS / z;
  p.oval('rgb(8 10 14 / 0.4)', cx, cy, 1.05 * k, 0.12 * k);
  block(p, x0, x1, z, z + 4, 0.85, dark(paint, 0.25), paint);
  p.poly(pale(paint, 0.14), [at(x0, 0.85, z), at(x1, 0.85, z), at(x1, 0.85, z + 4), at(x0, 0.85, z + 4)]);
  p.poly(dark(paint, 0.2), [at(x0 + 0.1, 0.85, z + 0.7), at(x0 + 0.28, 1.38, z + 1.2), at(x1 - 0.28, 1.38, z + 1.2), at(x1 - 0.1, 0.85, z + 0.7)]);
  p.poly('#2a353b', [at(x0 + 0.2, 0.9, z + 0.75), at(x0 + 0.34, 1.32, z + 1.15), at(x1 - 0.34, 1.32, z + 1.15), at(x1 - 0.2, 0.9, z + 0.75)]);
  const near = s > 0 ? x0 : x1;
  p.poly('#263036', [at(near, 0.88, z + 1), at(near, 1.34, z + 1.4), at(near, 1.34, z + 3), at(near, 0.88, z + 3.5)]);
  const lamp = s > 0 ? '#b0281f' : '#f7ecc8';
  for (const lx of [x0 + 0.22, x1 - 0.22]) { const [a, b] = at(lx, 0.62, z); p.oval(lamp, a, b, 0.13 * k, 0.08 * k); }
  for (const lx of [x0 + 0.18, x1 - 0.18]) { const [a, b] = at(lx, 0.14, z); p.box('#111315', a - 0.11 * k, b - 0.04 * k, 0.22 * k, 0.2 * k, 1); }
  { const [a, b] = at((x0 + x1) / 2, 0.42, z); p.box('#e2dfd2', a - 0.22 * k, b, 0.44 * k, 0.11 * k); }
}

function tree(p, rnd, s, z, mood) {
  const [x, y] = at(6.1 * s, 0, z);
  const k = LENS / z;
  const leaf = mix(rnd.pick(['#4d6a3a', '#5e7440', '#3f5c3a']), mood.haze, Math.min(0.65, z / 50));
  p.box(mix('#4a3b2e', mood.haze, Math.min(0.6, z / 50)), x - 0.12 * k, y - 2.8 * k, 0.24 * k, 2.8 * k);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.3; const r = Math.sqrt(rnd()) * 1.35; p.oval(i % 3 ? dark(leaf, rnd() * 0.3) : pale(leaf, 0.16), x + r * k * Math.cos(a), y - 4 * k + r * 0.95 * k * Math.sin(a), rnd.from(0.3, 0.62) * k); }
}

/** The empty street: sky, houses, road, trees and parked cars. from: how near the first of them may stand. */
function street(p, rnd, mood, { cars = true, from = 9, walk = false } = {}) {
  eye = walk ? 5.3 : 0;
  p.box(p.down(0, HORIZON + 10, mood.sky), 0, 0, SIDE, HORIZON + 14);
  for (let i = 0; i < 9; i++) p.oval('rgb(255 255 255 / 0.13)', rnd.from(0, 400), rnd.from(5, 120), rnd.from(40, 90), rnd.from(8, 18));
  for (let i = 0; i < 9; i++) { const w = rnd.from(16, 38); const h = rnd.from(12, 46); p.box(mix('#6f7c84', mood.haze, rnd.from(0.5, 0.75)), 110 + i * 20, HORIZON - h, w, h + 6); }
  p.box(mix('#8c8a84', mood.haze, 0.25), 0, HORIZON, SIDE, SIDE - HORIZON);
  p.poly(p.down(HORIZON, 212, [mix('#6a6c6e', mood.haze, 0.55), '#66686a', '#505356']), [at(-4.6, 0, 200), at(4.6, 0, 200), at(4.6, 0, 1.2), at(-4.6, 0, 1.2)]);
  for (const s of [-1, 1]) {
    p.poly(p.down(HORIZON, 212, [mix('#a5a29a', mood.haze, 0.5), '#a8a59c', '#8f8c84']), [at(4.6 * s, 0, 200), at(7.5 * s, 0, 200), at(7.5 * s, 0, 1.2), at(4.6 * s, 0, 1.2)]);
    p.poly('#c5c2b8', [at(4.6 * s, 0, 200), at(4.8 * s, 0, 200), at(4.8 * s, 0, 1.2), at(4.6 * s, 0, 1.2)]);
  }
  for (let z = 2.2; z < 60; z += 3.4) p.poly(mix('#d9d4bd', mood.haze, Math.min(0.7, z / 40)), [at(-0.08, 0, z), at(0.08, 0, z), at(0.08, 0, z + 1.6), at(-0.08, 0, z + 1.6)]);
  for (let i = 0; i < 16; i++) p.oval('rgb(30 32 36 / 0.14)', rnd.from(0, 400), rnd.from(230, 400), rnd.from(8, 40), rnd.from(2, 7)); // patches and oil
  for (const s of [-1, 1]) {
    const ends = [];
    for (let z = rnd.from(3.4, 5); z < 58;) { const long = rnd.from(7, 11); ends.push([z, z + long]); z += long + (rnd() < 0.25 ? 4 : 0); }
    for (const [a, b] of ends.reverse()) house(p, rnd, s, a, b, mood);
  }
  for (let z = 34; z > from; z -= rnd.from(5.5, 7.5)) for (const s of [-1, 1]) {
    if (rnd() < 0.6 && !(walk && s > 0)) tree(p, rnd, s, z, mood);
    if (cars && rnd() < 0.72) parked(p, rnd, s, z - 1, mood);
  }
  if (walk) for (let z = 1.4; z < 30; z += 1.5) p.poly('rgb(70 68 62 / 0.4)', [at(4.8, 0, z), at(7.4, 0, z), at(7.4, 0, z + 0.03), at(4.8, 0, z + 0.03)]); // the slabs
  if (mood.sun) p.glow(`rgb(255 236 190 / ${mood.sun})`, 215, 150, 190);
  eye = 0;
}

const DRAW = {
  lights(p, rnd, { pole, top, far, heads }) {
    const metal = p.across(pole - 5, 10, ['#9aa1a2', '#666e70', '#34393b']);
    p.box(metal, pole - 5, top - 14, 10, 330);
    p.box('#565d5f', pole - 9, 330, 18, 22, 2);
    p.poly('#6c7476', [[pole, top - 14], [pole, top - 5], [far - 10, top - 6], [far - 10, top - 11]]);
    const shell = rnd.pick(['#d6a21e', '#2b3032', '#2f4a3b']);
    const lit = rnd.pick([0, 2]);
    for (const { x, y, k } of heads) { p.box('#4c5355', x - 2, y - 8, 4, 10); p.put(x, y, k, () => lightHead(p, lit, shell)); }
  },
  bus(p, rnd, { x, z }) {
    const paint = rnd.pick(['#c8322a', '#e2b01c', '#2e6db0', '#2f8a63']);
    const side = x + 1.25;
    p.poly(dark(paint, 0.4), [at(side, 0.35, z), at(side, 3.15, z), at(side, 3.15, z + 10), at(side, 0.35, z + 10)]);
    p.poly('#1d262b', [at(side, 1.5, z + 0.4), at(side, 2.7, z + 0.4), at(side, 2.7, z + 9.6), at(side, 1.5, z + 9.6)]);
    const k = (2.5 * LENS) / z / 100;
    const [cx, cy] = at(x, 0.05, z);
    p.put(cx, cy, k, () => busFront(p, rnd, paint));
  },
  bicycle(p, rnd, { x, y, k }) { p.put(x, y, k, () => bicycle(p, rnd)); },
  hydrant(p, rnd, { x, y, k }) { p.put(x, y, k, () => hydrant(p, rnd)); },
  crosswalk(p, rnd, { z, long }) {
    for (let x = -4.3; x < 4.2; x += 0.95) p.poly(rnd.pick(['#e4e1d6', '#d8d5ca', '#dedbd0']), [at(x, 0, z), at(x + 0.52, 0, z), at(x + 0.52, 0, z + long), at(x, 0, z + long)]);
    for (let i = 0; i < 60; i++) p.oval('rgb(80 82 84 / 0.4)', rnd.from(0, 400), rnd.from(at(0, 0, z + long)[1], Math.min(400, at(0, 0, z)[1])), rnd.from(1, 6), rnd.from(0.6, 2)); // worn by many wheels
  },
};

function shot(px) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.scale(px / SIDE, px / SIDE);
  return [canvas, pen(g), g];
}

/** From a clean drawing to a photo from a car in 2009: px pixels wide, soft, a bit washed out, with grain and dark corners. */
function age(from, px, rnd, cast, out = document.createElement('canvas'), noise = 20) {
  out.width = px;
  out.height = px;
  const g = out.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(from, 0, 0, px, px);
  g.globalAlpha = 0.35; // a lens that never was quite in focus
  g.drawImage(from, -0.8, 0.5, px, px);
  g.drawImage(from, 0.9, -0.4, px, px);
  g.globalAlpha = 1;
  const photo = g.getImageData(0, 0, px, px);
  const { data } = photo;
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = (y * px + x) * 4;
    const edge = 1 - 0.3 * (((x / px - 0.5) ** 2 + (y / px - 0.5) ** 2) * 2) ** 1.4;
    const gray = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    const grain = (rnd() + rnd() - 1) * noise;
    for (let c = 0; c < 3; c++) data[i + c] = (20 + (gray + (data[i + c] - gray) * 0.88) * 0.98) * cast[c] * edge + grain + (rnd() - 0.5) * 9;
  }
  g.putImageData(photo, 0, 0);
  return out;
}

export function drawStreet(scene) {
  const rnd = chance(scene.seed + 400);
  const mood = rnd.pick(MOODS);
  const [canvas, p, g] = shot(800);
  if (scene.flip) { g.translate(SIDE, 0); g.scale(-1, 1); } // only the boxes were turned round so far
  street(p, rnd, mood, { from: { bus: 17, crosswalk: 10 }[scene.what] ?? 9, walk: scene.what === 'hydrant' || scene.what === 'bicycle' });
  DRAW[scene.what](p, rnd, scene);
  return age(canvas, 300, rnd, mood.cast);
}

/** One of the nine small photos: the thing fills it, and what is behind it is out of focus. */
export function drawPhoto(canvas, what, seed) {
  const rnd = chance(seed + 900);
  const mood = rnd.pick(MOODS);
  const [back, b] = shot(400);
  const isSea = what === 'boat' || (what === 'palm' && rnd() < 0.5);
  if (isSea) {
    b.box(b.down(0, 250, mood.sky), 0, 0, SIDE, 260);
    for (let i = 0; i < 6; i++) b.oval('rgb(255 255 255 / 0.2)', rnd.from(0, 400), rnd.from(20, 150), rnd.from(40, 90), rnd.from(8, 18));
    b.path(mix('#5d7a6e', mood.haze, 0.45), 'M0 240Q60 205 130 226T270 214T400 238V260H0Z');
    b.box(b.down(240, 160, [mix('#5f8a99', mood.haze, 0.35), '#3f6b7c', '#2c4d5c']), 0, 240, SIDE, 160);
    for (let i = 0; i < 70; i++) { const y = rnd.from(246, 398); b.box(rnd() < 0.5 ? 'rgb(220 235 235 / 0.28)' : 'rgb(20 45 58 / 0.28)', rnd.from(-20, 400), y, rnd.from(10, 60) * (y / 300), 1 + (y - 240) / 50); }
    if (what === 'palm') b.box(b.down(330, 70, ['#d9c79c', '#bfa97b']), 0, 330, SIDE, 70);
  } else street(b, rnd, mood, { cars: false, from: 10, walk: what === 'hydrant' || what === 'bicycle' || what === 'palm' });
  const [front, p, g] = shot(400);
  const zoom = rnd.from(1, 1.5); // the background comes nearer, so that no two streets are alike
  g.imageSmoothingQuality = 'high';
  const [soft, , s] = shot(isSea ? 200 : 64); // out of focus
  s.imageSmoothingQuality = 'high';
  s.drawImage(back, 0, 0, SIDE, SIDE);
  g.drawImage(soft, -rnd() * SIDE * (zoom - 1), -(zoom - 1) * SIDE * 0.62, SIDE * zoom, SIDE * zoom);
  const flip = rnd() < 0.5;
  const put = (x, y, k, draw) => p.put(x + rnd.from(-22, 22), y + rnd.from(-10, 14), k * rnd.from(0.9, 1.12), () => draw(p, rnd), flip);
  if (what === 'lights') put(200, 385, 3.3, lightPost);
  else if (what === 'bus') { if (rnd() < 0.5) put(200, 350, 2.5, busFront); else put(200, 330, 1.9, busSide); }
  else if (what === 'bicycle') put(200, 345, 2.9, bicycle);
  else if (what === 'hydrant') put(200, 372, 3.6, hydrant);
  else if (what === 'car') put(200, 325, 2.3, carSide);
  else if (what === 'boat') put(200, 312, 2.3, boat);
  else if (what === 'palm') put(200, 382, 3, palm);
  if (what === 'boat') for (let i = 0; i < 26; i++) p.box('rgb(205 224 226 / 0.4)', rnd.from(50, 330), rnd.from(312, 345), rnd.from(10, 40), 2);
  return age(front, 112, rnd, mood.cast, canvas, 14);
}
