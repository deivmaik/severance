// The few things that belong to the person, each made once: on the desk, and set out like museum pieces in the library.
// Every maker puts its thing on y = 0 around the origin, front towards +z.
import * as THREE from 'three';
import { softBox, slab, plate, roundedRect, rod, turned, deform } from '../../world/geo.js';
import { noise } from '../../people/util.js';
import { Pile, boardUv, LAMP_ON } from './pile.js';
import { sheet, pipe, range, mix, smooth, build } from './shapes.js';
import { loop } from './chairs.js';

const TAU = Math.PI * 2;
const plain = (color, rough = 0.6, metal = 0) => ['plain', { color, rough, metal }];
const set = (fn) => (...args) => { const p = new Pile(); fn(p, ...args); return p; };

/** Lamp: a weight of bronze, one thin arc, and a disc no bigger than a hand. disc: where it hangs, seen from the foot. */
export const lamp = set((p, disc) => {
  const [dx, dy, dz] = disc;
  p.add(turned([[0, 0], [0.047, 0], [0.05, 0.0025], [0.05, 0.0165], [0.0475, 0.019], [0.012, 0.0205], [0.0055, 0.024], [0, 0.024]], 34), 'bronze', { rough: 0.3 });
  const arc = range(9, (i) => { const t = (i / 8) * 1.92; const x = (1 - Math.cos(t)) / (1 - Math.cos(1.92)); const y = Math.sin(t); return [dx * x, 0.02 + (dy + 0.012) * (y / Math.sin(1.92)) , dz * x]; });
  arc[0] = [0, 0.018, 0];
  p.add(pipe(arc, 0.0032, { steps: 32, sides: 6 }), 'bronze', { rough: 0.26 });
  const r = 0.062;
  const head = turned([[r - 0.004, -0.0035], [r, -0.0035], [r + 0.0008, -0.002], [r + 0.0008, 0.0025], [r - 0.002, 0.0048], [0.012, 0.0062], [0.0065, 0.009], [0.0045, 0.018], [0, 0.0185]], 32).translate(dx, dy, dz);
  p.add(head, 'bronze', { rough: 0.3 });
  p.add(turned([[0, -0.0022], [r - 0.004, -0.0022], [r - 0.004, -0.0035]].reverse(), 32).translate(dx, dy, dz), plain('#ffd9a6', 1), { shade: () => LAMP_ON });
});

/** Cup without a handle: thrown by hand, dark coffee in it, the foot left unglazed. */
export const cup = set((p) => {
  const wobble = (g, k) => deform(g, (x, y, z) => { const a = Math.atan2(z, x); const s = 1 + k * noise(Math.cos(a) * 1.3, y * 40, Math.sin(a) * 1.3); return [x * s, y, z * s]; });
  const out = [[0, 0.002], [0.021, 0], [0.0225, 0.0015], [0.0225, 0.006], [0.031, 0.013], [0.037, 0.028], [0.0392, 0.05], [0.039, 0.071], [0.0383, 0.0735], [0.0368, 0.0742], [0.0356, 0.0725], [0.0355, 0.055]];
  p.add(wobble(turned(out, 30), 0.02), plain('#cdc4b4', 0.42), { shade: (x, y) => (y < 0.0055 ? 0.62 : 1) });
  p.add(turned([[0, 0.057], [0.0352, 0.057]].reverse(), 28), plain('#20120a', 0.12));
});

/** One river stone, cut by nobody. */
export const pebble = set((p) => {
  const g = sheet((u, v) => {
    const a = u * TAU; const b = (v - 0.5) * Math.PI;
    const r = 1 + 0.12 * noise(Math.cos(a) * 1.2 * Math.cos(b) + 4, Math.sin(b) * 1.2, Math.sin(a) * 1.2 * Math.cos(b));
    const s = (k, e) => Math.sign(k) * Math.abs(k) ** e;
    return [Math.cos(a) * Math.cos(b) * 0.052 * r, 0.0185 + s(Math.sin(b), 0.85) * 0.0185 * r, Math.sin(a) * Math.cos(b) * 0.037 * r];
  }, 24, 12);
  p.add(g, plain('#2b2c2a', 0.4));
  // A vein of quartz runs once around it.
  p.add(loop(range(30, (i) => { const a = (i / 30) * TAU; const r = 1 + 0.12 * noise(Math.cos(a) * 1.2 * 0.97 + 4, 0.2, Math.sin(a) * 1.2 * 0.97); return [Math.cos(a) * 0.0505 * r, 0.0225 + 0.006 * Math.cos(a + 0.6), Math.sin(a) * 0.0358 * r]; }), 0.0008, 4), plain('#a39c8f', 0.5));
});

/** A book that lies flat: covers, spine and a block of pages. w is along x, the spine on the left. */
function lying(p, w, d, t, look, extra) {
  const c = Math.min(0.003, t * 0.16);
  const board = (y) => p.add(plate(roundedRect(w, d, [0.005, 0.0015, 0.0015, 0.005], 3), c, c * 0.4, { seg: 1 }).translate(0, y, 0), look, extra);
  board(c / 2);
  board(t - c / 2);
  p.add(plate(roundedRect(w - 0.007, d - 0.009, 0.001, 1), t - c * 2, 0.0001, { seg: 1 }).translate(-0.001, t / 2, 0), plain('#ddd2ba', 0.88), { shade: () => 0.86 });
  p.add(softBox(0.0034, t, d, 0.0015).translate(-w / 2 + 0.0005, t / 2, 0), look, extra);
}
export const volume = set((p, w, d, t, color) => lying(p, w, d, t, plain(color, 0.72)));
export const notebook = set((p) => {
  lying(p, 0.148, 0.21, 0.0152, 'hide', { color: '#525c49' });
  p.add(softBox(0.004, 0.0007, 0.05, 0.0002).translate(0.018, 0.0072, 0.125), plain('#8f4b22', 0.8)); // ribbon
});

export const pen = set((p) => {
  const body = turned([[0, 0], [0.0009, 0.0004], [0.0032, 0.012], [0.0044, 0.02], [0.0046, 0.0205], [0.0046, 0.128], [0.0042, 0.1315], [0, 0.132]], 18);
  p.add(body.rotateZ(Math.PI / 2).translate(0.066, 0.0046, 0), 'bronze', { rough: 0.24 });
  p.add(softBox(0.036, 0.0011, 0.0026, 0.0005).translate(-0.044, 0.0101, 0), 'bronze');
});

/** Over-ear headphones, hung over a turned walnut stem. */
export const headphones = set((p) => {
  p.add(boardUv(turned([[0, 0], [0.06, 0], [0.0625, 0.0025], [0.0625, 0.009], [0.059, 0.0125], [0.02, 0.0165], [0.0105, 0.026], [0.0085, 0.05], [0.0085, 0.2], [0.012, 0.222], [0.021, 0.232], [0.0225, 0.238], [0, 0.247]], 32), 'y', 3), 'walnut', { rough: 0.34 });
  const top = 0.243;
  const W = 0.082;
  const band = (a, lift) => [Math.cos(a) * (W + lift), top - 0.088 + Math.sin(a) * (0.09 + lift)];
  // Steel spring outside, leather cushion inside.
  const strap = (lift, half, thick, a0, a1, puff) => sheet((u, v) => {
    const a = mix(a0, a1, v); const t = u * TAU;
    const s = (k) => Math.sign(k) * Math.abs(k) ** 0.6;
    const k = puff ? Math.sqrt(Math.max(0.02, 1 - Math.abs(v * 2 - 1) ** 6)) : 1;
    const [x, y] = band(a, lift + s(Math.cos(t)) * thick * k);
    return [x, y, s(Math.sin(t)) * half * k];
  }, 12, 22);
  p.add(strap(0.0062, 0.0105, 0.0011, 0.02, Math.PI - 0.02), 'bronze', { rough: 0.3 });
  p.add(strap(0.0005, 0.0155, 0.0062, 0.55, Math.PI - 0.55, true), 'hide', { color: '#cfbcaa' });
  for (const s of [-1, 1]) {
    const put = (g) => g.rotateZ((-s * Math.PI) / 2).rotateZ(s * 0.07).translate(s * (W - 0.004), top - 0.1, 0);
    const oval = (g) => g.scale(1.12, 1, 0.96); // taller than wide once it hangs
    const shell = turned([[0.0, 0.026], [0.02, 0.0255], [0.03, 0.022], [0.0355, 0.014], [0.0365, 0.005], [0.0355, 0.0015], [0.033, 0]].reverse(), 28);
    p.add(put(oval(shell)), plain('#d9cfbd', 0.4));
    p.add(put(oval(turned([[0, 0.0262], [0.0125, 0.0264], [0.0135, 0.0268], [0.0142, 0.0264], [0.0142, 0.025]].reverse(), 28))), 'bronze', { rough: 0.25 });
    const cushion = sheet((u, v) => { const a = u * TAU; const t = v * TAU; const r = 0.0262 + Math.cos(t) * 0.0098; return [Math.cos(a) * r, -0.0085 + Math.sin(t) * 0.0098, Math.sin(a) * r]; }, 22, 8);
    p.add(put(oval(cushion)), 'hide', { color: '#cfbcaa' });
    p.add(put(oval(turned([[0, -0.004], [0.02, -0.004]].reverse(), 20))), 'shadow');
    p.add(rod([s * (W + 0.0062), top - 0.09, 0], [s * (W + 0.012), top - 0.108, 0], 0.0034, 0.0034, 10), 'bronze');
  }
});

/** The plate on the desk. Its word is cut in single strokes, the way an engraver's machine does it. */
export const namePlate = set((p) => {
  const tilt = (g) => g.rotateX(-0.5);
  p.add(softBox(0.128, 0.0042, 0.034, 0.0012, { seg: 2 }).rotateX(Math.PI / 2 - 0.5).translate(0, 0.0162, 0), 'bronze', { color: '#7d6146', rough: 0.46 });
  p.add(softBox(0.122, 0.006, 0.016, 0.0015).translate(0, 0.003, -0.006), 'bronzeDark');
  const arc = (x, y, r, a0, a1, n = 9) => range(n, (i) => { const a = mix(a0, a1, i / (n - 1)); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
  const P = Math.PI;
  const q = 0.27; // half the width of a small letter, the height of a capital is 1
  const arch = (x, r = q) => [[[x, 0], [x, 0.62]], [...arc(x + r, 0.62 - r, r, P, 0), [x + r * 2, 0]]];
  const word = [
    [0, [[[0, 0], [0, 0.95]], [[0.62, 0], [0.62, 0.95]], [[0, 0.5], [0.62, 0.5]]]],
    [0.92, [[[0, 0.62], ...arc(q, q, q, P, 2 * P)], [[q * 2, 0.62], [q * 2, 0]]]],
    [1.76, [...arch(0, 0.22), arch(0.44, 0.22)[1]]],
    [2.94, [arc(0.3, 0.31, 0.31, 0, 2 * P, 22), [[0.61, 0.62], [0.61, 0]]]],
    [3.86, arch(0)],
  ];
  const size = 0.0125;
  const width = 4.4;
  const pos = []; const nor = []; const uv = []; const idx = [];
  for (const [at, strokes] of word) for (const s of strokes) {
    const start = pos.length / 3;
    s.forEach(([x, y], i) => {
      const a = s[Math.max(0, i - 1)]; const b = s[Math.min(s.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (const k of [-1, 1]) { pos.push((at + x - width / 2 - ((b[1] - a[1]) / l) * 0.045 * k) * size, (y - 0.475 + ((b[0] - a[0]) / l) * 0.045 * k) * size, 0); nor.push(0, 0, 1); uv.push(0, 0); }
      if (i) { const c = start + i * 2; idx.push(c - 2, c, c - 1, c - 1, c, c + 1); }
    });
  }
  p.add(tilt(build(pos, nor, uv, idx)).translate(0, 0.0162 + 0.00225 * Math.sin(0.5), 0.00225 * Math.cos(0.5) + 0.0001), plain('#ead6b0', 0.6));
});

// ------------------------------------------------------------------ in the library

/** A row of books that lean on nothing: cloth and leather, no titles, some with a thin line of bronze across the spine. */
const CLOTH = ['#5b4a3a', '#8b7a63', '#c9bca3', '#6d6a55', '#3d352c', '#a08e74', '#7a4a2b', '#4a4d3f', '#d8ccb5', '#2f2a26', '#94775a', '#b3a58c'];
export const books = set((p, r, count, tall = 0.27) => {
  let x = 0;
  const run = r.chance(0.45) ? r.pick(CLOTH) : null; // a whole edition in one cloth
  const same = run ? { h: tall * r.range(0.8, 0.96), t: r.range(0.024, 0.036) } : null;
  for (let i = 0; i < count; i++) {
    const h = same?.h ?? tall * r.range(0.7, 1);
    const t = same?.t ?? r.range(0.014, 0.046);
    const d = Math.min(0.225, h * r.range(0.68, 0.78));
    const color = run ?? r.pick(CLOTH);
    book(p, x + t / 2, h, t, d, color, r.range(-0.006, 0.004), run !== null || r.chance(0.4));
    x += t + 0.0006;
  }
});
function book(p, x, h, t, d, color, z, line) {
  const board = 0.0025;
  // Seen from above: two boards and a spine that swells a little. Cover first, then the block of pages.
  const spine = range(5, (i) => { const a = (i / 4) * Math.PI; return [-Math.cos(a) * (t / 2), Math.sin(a) * Math.min(0.0045, t * 0.16)]; });
  const out = [[-t / 2, -d], ...spine, [t / 2, -d]];
  const pos = []; const nor = []; const uv = []; const idx = [];
  const wall = (a, b, na, nb) => { const k = pos.length / 3; for (const [q, n] of [[a, na], [b, nb]]) for (const y of [0, h]) { pos.push(x + q[0], y, z + q[1]); nor.push(n[0], 0, n[1]); uv.push(0, 0); } idx.push(k, k + 2, k + 3, k, k + 3, k + 1); };
  out.forEach((a, i) => {
    if (i === out.length - 1) return;
    const b = out[i + 1];
    const side = i === 0 || i === out.length - 2;
    const n = (q) => (side ? [Math.sign(q[0]), 0] : (() => { const l = Math.hypot(q[0] / (t / 2), 0.8) || 1; return [q[0] / (t / 2) / l, 0.8 / l]; })());
    wall(a, b, n(a), n(b));
  });
  const flat = (x0, x1, z0, z1, y) => { const k = pos.length / 3; pos.push(x + x0, y, z + z1, x + x1, y, z + z1, x + x1, y, z + z0, x + x0, y, z + z0); for (let i = 0; i < 4; i++) { nor.push(0, 1, 0); uv.push(0, 0); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  flat(-t / 2, -t / 2 + board, -d, 0, h); flat(t / 2 - board, t / 2, -d, 0, h); flat(-t / 2, t / 2, -0.004, 0.0015, h);
  p.add(build(pos, nor, uv, idx), plain(color, 0.78), { shade: (a, y) => mix(0.66, 1, smooth(0, 0.05, y)) });
  const pages = [];
  const k = [];
  const w = t / 2 - board; const y = h - 0.004;
  for (const v of [[-w, -0.004], [w, -0.004], [w, -d + 0.004], [-w, -d + 0.004]]) { pages.push(x + v[0], y, z + v[1]); k.push(0, 1, 0); }
  p.add(build(pages, k, new Array(8).fill(0), [0, 1, 2, 0, 2, 3]), plain('#d9cdb4', 0.9));
  if (line) for (const at of [0.8, 0.77]) {
    const strip = sheet((u, v) => { const a = u * Math.PI; return [x - Math.cos(a) * (t / 2 + 0.0002), h * at + (v - 0.5) * 0.0016, z + Math.sin(a) * Math.min(0.0045, t * 0.16) + 0.0002]; }, 4, 1, { flip: true });
    p.add(strip, 'bronze', { rough: 0.3 });
  }
}

const POTS = {
  bottle: [[0, 0], [0.05, 0], [0.058, 0.004], [0.083, 0.045], [0.09, 0.09], [0.078, 0.14], [0.044, 0.178], [0.021, 0.203], [0.0165, 0.24], [0.0165, 0.29], [0.021, 0.302], [0.019, 0.305], [0.013, 0.3], [0.012, 0.25]],
  bowl: [[0, 0], [0.04, 0], [0.043, 0.003], [0.043, 0.012], [0.085, 0.03], [0.13, 0.064], [0.152, 0.101], [0.153, 0.105], [0.149, 0.106], [0.125, 0.07], [0.08, 0.04], [0, 0.028]],
  jar: [[0, 0], [0.07, 0], [0.077, 0.004], [0.104, 0.06], [0.112, 0.12], [0.104, 0.182], [0.078, 0.222], [0.057, 0.236], [0.055, 0.25], [0.06, 0.256], [0.056, 0.259], [0.048, 0.25], [0.046, 0.22]],
  tall: [[0, 0], [0.042, 0], [0.047, 0.004], [0.052, 0.06], [0.057, 0.2], [0.059, 0.33], [0.055, 0.4], [0.042, 0.437], [0.034, 0.45], [0.034, 0.462], [0.031, 0.464], [0.027, 0.455], [0.027, 0.42]],
};
/** Stoneware. The fingers of the potter stay visible as faint rings. */
export const pot = set((p, name, color, size = 1, rough = 0.62) => {
  const g = turned(POTS[name].map(([x, y]) => [x * size, y * size]), 18);
  deform(g, (x, y, z) => { const a = Math.atan2(z, x); const s = 1 + 0.012 * noise(Math.cos(a) * 0.9, y * 9, Math.sin(a) * 0.9) + 0.0035 * Math.sin(y * 420); return [x * s, y, z * s]; });
  p.add(g, plain(color, rough));
});

/** A form with a hole in it that light falls through. */
export const sculpture = set((p) => {
  const g = sheet((u, v) => {
    const a = u * TAU; const t = v * TAU;
    const thick = 0.062 + 0.026 * Math.cos(a - 2.3) + 0.012 * Math.cos(2 * a + 0.6);
    const R = 0.128 + 0.012 * Math.cos(2 * a);
    const s = (k) => Math.sign(k) * Math.abs(k) ** 0.9;
    const r = R + s(Math.cos(t)) * thick * 0.8;
    const turn = a * 0.5;
    const w = s(Math.sin(t)) * thick * (0.92 + 0.2 * Math.cos(a + 0.8));
    return [Math.cos(a) * r + w * 0.1, 0.245 + Math.sin(a) * r * 1.2 + 0.018 * Math.cos(a * 2), w + 0.022 * Math.sin(turn * 2)];
  }, 38, 16, { flip: true });
  p.add(g, 'stone', { rough: 0.5 });
  p.add(boardUv(softBox(0.24, 0.05, 0.17, 0.003, { seg: 2 }).translate(0, 0.025, 0)), 'bronzeDark');
});

/** Turntable: a slab of travertine, a heavy bronze platter, a record on it. The record is given back on its own: it turns. */
export const turntable = set((p) => {
  p.add(boardUv(softBox(0.45, 0.052, 0.35, 0.005, { seg: 2 }).translate(0, 0.044, 0), 'x', 2), 'stone');
  p.add(softBox(0.436, 0.004, 0.336, 0.001).translate(0, 0.0165, 0), 'bronze');
  for (const x of [-0.18, 0.18]) for (const z of [-0.13, 0.13]) p.add(turned([[0.018, 0], [0.02, 0.003], [0.017, 0.016]], 12).translate(x, 0, z), 'bronze');
  p.add(turned([[0.153, 0], [0.155, 0.002], [0.155, 0.0175], [0.153, 0.0195], [0.148, 0.0195]], 44).translate(-0.045, 0.071, 0), 'bronze', { rough: 0.24 });
  const [ax, az] = [0.165, -0.105];
  p.add(turned([[0, 0], [0.026, 0], [0.027, 0.002], [0.027, 0.012], [0.012, 0.015], [0.011, 0.036], [0.009, 0.039], [0, 0.039]], 26).translate(ax, 0.07, az), 'bronze', { rough: 0.24 });
  const tip = [0.05, 0.0945, 0.075];
  p.add(pipe([[ax + 0.018, 0.103, az - 0.052], [ax, 0.1025, az], [ax - 0.022, 0.1015, az + 0.09], [0.075, 0.1, 0.045], tip], 0.0034, { steps: 16, sides: 6 }), 'bronze', { rough: 0.2 });
  p.add(turned([[0, 0], [0.0125, 0], [0.0125, 0.024], [0, 0.024]], 20).rotateX(Math.PI / 2).translate(ax + 0.018, 0.103, az - 0.076), 'bronzeDark');
  p.add(softBox(0.017, 0.006, 0.03, 0.0015).rotateY(-0.7).translate(tip[0] - 0.007, tip[1] + 0.002, tip[2] + 0.007), 'black');
  p.add(turned([[0, 0], [0.011, 0], [0.011, 0.006], [0, 0.0065]], 18).translate(0.185, 0.07, 0.13), 'bronze');
});
export const RECORD = { x: -0.045, y: 0.0908 };
/** Black vinyl. Shallow waves in it make the light run round in rings. */
export const record = set((p) => {
  const rings = [[0.0035, 0.0022]];
  for (let i = 0; i <= 8; i++) { const r = mix(0.05, 0.146, i / 8); rings.push([r, 0.0014 + (i % 2 ? 0.00022 : 0)]); }
  rings.push([0.149, 0.0016], [0.151, 0.0012], [0.151, 0]);
  p.add(turned(rings.slice(1).reverse(), 48), plain('#0d0c0c', 0.3));
  p.add(turned([[0.0035, 0.0017], [0.05, 0.0017]].reverse(), 32), plain('#8a4a22', 0.7), { shade: (x, y, z) => (Math.hypot(x, z) > 0.03 ? 1 : 0.86) });
  p.add(turned([[0, 0.0105], [0.0032, 0.009], [0.0035, 0.001]].reverse(), 10), 'bronze');
  p.add(softBox(0.018, 0.0004, 0.006, 0).translate(0.032, 0.0018, 0), plain('#d9c9a8', 0.7)); // so that you can see it turn
});
/** Sleeves, seen from their edge. */
export const sleeves = set((p, r, count) => {
  let x = 0;
  for (let i = 0; i < count; i++) {
    const t = r.range(0.0032, 0.0052);
    const g = new THREE.BoxGeometry(t, 0.314 + r.range(-0.0015, 0.0015), 0.312).rotateZ(r.range(-0.004, 0.004)).translate(x + t / 2, 0.158, -0.156 + r.range(-0.006, 0.004));
    p.add(g, plain(r.pick(['#d8ccb5', '#2b2724', '#8a4a22', '#6d6a55', '#b3a58c', '#e6dcc8', '#4b5a55', '#3d352c', '#a98f6d', '#c4b79f', '#5d2f22']), 0.62), { shade: (a, y) => mix(0.6, 1, smooth(0, 0.06, y)) });
    x += t + 0.0004;
  }
});

/** Bucket hat in washed cotton, tipped a little, on the kind of walnut block that hats are shaped on. */
export const bucketHat = set((p) => {
  const HIGH = 0.155;
  p.add(turned([[0.088, 0], [0.09, 0.0015], [0.09, 0.0065], [0.0885, 0.008], [0.07, 0.008]], 40), 'bronze');
  p.add(boardUv(turned([[0.071, 0.008], [0.0735, 0.0095], [0.0735, 0.05], [0.0765, 0.1], [0.079, HIGH + 0.02]], 32), 'y', 3), 'walnut', { rough: 0.38 });
  const place = (g) => g.rotateX(0.13).rotateZ(-0.07).translate(0, HIGH, 0);
  const wave = (a, k) => k * (0.6 * noise(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 3) + 0.35 * noise(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 8));
  const body = [[0.157, -0.052], [0.1575, -0.0495], [0.149, -0.036], [0.136, -0.017], [0.122, 0.0], [0.1125, 0.0125], [0.1085, 0.0175], [0.106, 0.03], [0.1015, 0.058], [0.0985, 0.078], [0.0965, 0.0855], [0.0915, 0.0905], [0.07, 0.0935], [0.035, 0.0945], [0.0004, 0.095]];
  const at = (list) => (u, v) => {
    const f = v * (list.length - 1); const i = Math.min(list.length - 2, Math.floor(Math.max(0, f))); const k = f - i;
    const [r, y] = [mix(list[i][0], list[i + 1][0], k), mix(list[i][1], list[i + 1][1], k)];
    const a = u * TAU;
    const loose = smooth(0.11, 0.157, r); const top = smooth(0.09, 0.03, r);
    return [Math.cos(a) * r * 1.04 * (1 + 0.012 * wave(a, 1)), y + wave(a, 0.014) * loose + (wave(a + 1, 0.006) * smooth(0, 0.05, r) - 0.006) * top, Math.sin(a) * r * 0.97];
  };
  // Rows of stitching on the brim are dark lines a thread wide.
  const cloth = { color: '#7b7a58', rough: 0.95 };
  const outer = sheet(at(body), 32, 24);
  p.add(outer, plain(cloth.color, cloth.rough), { shade: (x, y, z) => { const r = Math.hypot(x / 1.04, z / 0.97); return r < 0.113 ? (Math.abs(y - 0.0175) < 0.003 ? 0.72 : 1) : 0.9 + 0.1 * Math.cos((r - 0.113) * 760); } });
  place(outer);
  place(p.add(sheet((u, v) => { const q = at(body)(u, v * 0.95); return [q[0] * 0.985, q[1] - 0.0028, q[2] * 0.985]; }, 30, 4, { flip: true }), plain('#d8ccb0', 0.95), { shade: () => 0.6 }));
});

/** Chunky sneakers. x: 1 for the left shoe, -1 for the right. */
const SOLE = [[0, 0.009], [0.015, 0.02], [0.05, 0.031], [0.12, 0.038], [0.3, 0.0385], [0.5, 0.0425], [0.68, 0.05], [0.8, 0.0505], [0.89, 0.045], [0.955, 0.033], [0.988, 0.019], [1, 0.007]];
const width = (t) => { let i = 0; while (i < SOLE.length - 2 && SOLE[i + 1][0] < t) i++; const [a, b] = [SOLE[i], SOLE[i + 1]]; return mix(a[1], b[1], Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))); };
export const sneaker = set((p, s) => {
  const HEEL = -0.078; const TOE = 0.215; const T = 0.036;
  const foot = (a, grow, front, back) => {
    const t = (1 + Math.cos(a)) / 2; const k = Math.sin(a);
    const z = mix(back, front, t);
    return [Math.sign(k) * width(t) * grow * Math.min(1, Math.abs(k) * 4) ** 0.35 + s * 0.007 * smooth(0.02, 0.16, z), z];
  };
  const spring = (z) => 0.017 * smooth(0.1, 0.215, z) ** 1.5;
  const wall = [[0, 0.3], [0.94, 0.3], [1.02, 0.45], [1.1, 0.9], [1.12, 1], [1.12, 1], [1.05, 0.62], [1.05, 0.62], [1.115, 1], [1.12, 1], [1.1, 1], [1.05, 0.95], [0.86, 0.5]];
  const high = [0, 0, 0.03, 0.12, 0.2, 0.42, 0.45, 0.49, 0.52, 0.8, 0.94, 1.02, 0.98];
  const cols = 26;
  const sole = sheet((u, v) => {
    const f = v * (wall.length - 1); const i = Math.min(wall.length - 2, Math.max(0, Math.floor(f))); const k = f - i;
    const g = mix(wall[i][0], wall[i + 1][0], k); const h = mix(high[i], high[i + 1], k);
    const a = u * TAU;
    const [x, z] = foot(a, g, mix(0.07, TOE + (g - 1) * 0.06, Math.min(1, g)), mix(0.07, HEEL - (g - 1) * 0.07, Math.min(1, g)));
    return [x, h * T + spring(z) + h * 0.01 * smooth(0.05, -0.07, z), z];
  }, cols, wall.length - 1, { flip: true });
  p.add(sole, plain('#e9e0cc', 0.55), { shade: (x, y, z) => (y - spring(z) < 0.006 ? 0.62 : Math.abs((y - spring(z)) / T - 0.48) < 0.05 ? 0.55 : 1) });
  const slices = [[-0.004, 0.207, 0.97], [0.012, 0.208, 0.98], [0.0135, 0.2065, 0.955], [0.03, 0.197, 0.915], [0.041, 0.177, 0.85], [0.049, 0.149, 0.8], [0.059, 0.114, 0.785], [0.073, 0.082, 0.79], [0.086, 0.061, 0.82], [0.095, 0.052, 0.85], [0.099, 0.049, 0.83], [0.097, 0.042, 0.74], [0.08, 0.04, 0.68]];
  const last = slices.length - 1;
  const heel = (z) => 0.01 * smooth(0.05, -0.07, z);
  const skin = (u, v) => {
    const f = v * last; const i = Math.min(last - 1, Math.max(0, Math.floor(f))); const k = f - i;
    const q = [0, 1, 2].map((n) => mix(slices[i][n], slices[i + 1][n], k));
    const a = u * TAU;
    const [x, z] = foot(a, q[2], q[1], HEEL + 0.004 + 0.0022 * Math.max(0, f - 5) + 0.012 * smooth(last - 2, last, f));
    const side = Math.abs(Math.sin(a));
    const dip = smooth(6.5, 9, f) * (-0.017 * side * (Math.cos(a) < 0.5 ? 1 : 0.3) + 0.014 * smooth(-0.6, -1, Math.cos(a)));
    return [x, T + q[0] + dip + spring(z) + heel(z), z];
  };
  // Panels: suede around the toe and heel, canvas between them, a warm tab at the back.
  const rows = 18; const cells = 28;
  const zone = (f, z) => {
    if (f > 8.5 && z > -0.06) return 3;
    if (z < -0.04 && f > 6.2) return 2;
    return f < 2.1 || (z < -0.028 && f < 5.5) ? 1 : 0;
  };
  const tones = [[0.8, 0.74, 0.62], [0.27, 0.29, 0.2], [0.42, 0.17, 0.065], [0.55, 0.47, 0.36]];
  const upper = p.add(sheet(skin, cells, rows, { flip: true, uv: (u, v) => [u * 0.5, v * 0.25] }), plain('#ffffff', 0.86));
  const col = upper.attributes.color; const at = upper.attributes.position;
  for (let i = 0; i < col.count; i++) {
    const t = tones[zone((Math.floor(i / (cells + 1)) / rows) * last, at.getZ(i))];
    const k = mix(0.62, 1, smooth(T - 0.002, T + 0.012, at.getY(i) - spring(at.getZ(i))));
    col.setXYZ(i, t[0] * k, t[1] * k, t[2] * k);
  }
  for (let k = 0; k < 5; k++) { // laces
    const z = 0.137 - k * 0.0185; const h = 0.053 + k * 0.0086;
    const row = [-1, -0.5, 0, 0.5, 1].map((x) => [x * 0.0205 + s * 0.005, T + h + 0.0035 - x * x * 0.0085 + spring(z), z + (k % 2 ? 1 : -1) * x * 0.0035]);
    p.add(pipe(row, 0.0033, { steps: 6, sides: 5 }), plain('#a5713f', 0.85));
  }
});

/** Skateboard, seen from below: a deck of walnut, bronze trucks, wheels the color of old amber. It hangs upright. */
export const skateboard = set((p) => {
  const L = 0.81; const W = 0.208;
  const shape = roundedRect(W, L, W / 2 - 0.004, 9);
  const long = [];
  shape.forEach((q, i) => { long.push(q); const n = shape[(i + 1) % shape.length]; const m = Math.floor(Math.hypot(n.x - q.x, n.y - q.y) / 0.045); for (let k = 1; k < m; k++) long.push({ ...q, x: mix(q.x, n.x, k / m), y: mix(q.y, n.y, k / m) }); });
  const curve = (x, y, z) => { const e = Math.max(0, Math.abs(y) - 0.262); return [x, y, z - 1.75 * e * e - 0.22 * e * smooth(0, 0.05, e) - 0.55 * x * x]; }; // kicks and concave go back to the wall
  const deck = deform(slab(long, 0.0112, 0.0035, { seg: 2, rings: 5 }), curve);
  p.add(boardUv(deck, 'y', 5), 'walnut', { rough: 0.3 });
  for (const s of [-1, 1]) {
    const y = s * 0.216;
    const put = (g) => g.translate(0, y, 0);
    p.add(put(softBox(0.056, 0.078, 0.005, 0.0015).translate(0, 0, 0.008)), 'bronze', { rough: 0.32 });
    for (const bx of [-1, 1]) for (const by of [-1, 1]) p.add(put(turned([[0, 0.0022], [0.003, 0.0018], [0.0038, 0]].reverse(), 6).rotateX(Math.PI / 2).translate(bx * 0.0205, by * 0.03, 0.0105)), 'bronzeDark');
    p.add(put(deform(softBox(0.128, 0.026, 0.024, 0.008, { mid: [6, 1, 1] }), (x, a, z) => [x, a * mix(1.35, 0.7, smooth(0, 0.05, Math.abs(x))), z * mix(1.5, 0.75, smooth(0, 0.045, Math.abs(x))) + 0.036]).translate(0, -s * 0.006, 0)), 'bronze', { rough: 0.3 });
    p.add(put(rod([0, s * 0.012, 0.012], [0, -s * 0.006, 0.05], 0.0075, 0.006, 12)), 'bronzeDark');
    p.add(put(rod([-0.102, -s * 0.006, 0.038], [0.102, -s * 0.006, 0.038], 0.0038, 0.0038, 10)), 'bronze');
    for (const w of [-1, 1]) {
      const wheel = turned([[0.0105, -0.0165], [0.02, -0.0165], [0.0262, -0.012], [0.027, -0.007], [0.027, 0.007], [0.0262, 0.012], [0.02, 0.0165], [0.0105, 0.0165], [0.0105, 0.011], [0, 0.011]], 13).rotateZ(-w * Math.PI / 2);
      p.add(put(wheel.translate(w * 0.084, -s * 0.006, 0.038)), plain('#d8b98a', 0.38));
    }
  }
  // Two pins carry it.
  for (const x of [-0.05, 0.05]) p.add(rod([x, L / 2 - 0.115, -0.075], [x, L / 2 - 0.115, 0.012], 0.004, 0.004, 10), 'bronze');
});
