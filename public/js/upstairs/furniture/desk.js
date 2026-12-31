// The desk: one thin blade of book-matched walnut, bent around the person. Its left end lies in a notch of a travertine
// block and runs on, flush, as honed stone. The right end stands on a single folded sheet of bronze.
// Drawn straight (x along the desk, +z towards the person, y from the floor) and then bent onto the desk's circle.
import { softBox, slab, roundedRect, mapUv } from '../../world/geo.js';
import { DESK } from '../plan.js';
import { ring, sheet, loft, around, splitSides, contact, build, range, mix, smooth } from './shapes.js';
import { boardUv } from './pile.js';

const H = DESK.h;
const D = 0.98;
const FROM = -1.5; // where wood meets stone
const TO = 1.56;
const STONE = { from: -1.88, to: -1.04, d: 0.82 };
const PAD = { x: 0, z: 0.235, w: 0.86, d: 0.4 };
const GROOVE = { x: 0, z: -0.045, w: 0.52, d: 0.021 };
/** The desk's circle: its inner edge has a radius of 2.7 m, as far as the arms of a person reach when they turn. */
export const deskRing = ring(0, -13.18, 3.19);
export { STONE };

/** Light of a small lamp that shines straight down from `at` (in the room). */
const pool = (at, power) => (x, y, z, nx, ny, nz) => {
  const [dx, dy, dz] = [at[0] - x, at[1] - y, at[2] - z];
  const d2 = dx * dx + dy * dy + dz * dz + 0.004;
  const facing = nx * dx + ny * dy + nz * dz;
  return facing < 0 || dy < 0 ? 0 : (power * dy * facing) / (d2 * d2);
};
/** The desk lamp: where its foot stands, and its shining disc. */
export const LAMP = { x: 1.34, z: -0.2, disc: [0.8, H + 0.4, 0.06] };
export const lampLight = pool(deskRing.at(...LAMP.disc), 0.14);

/** The wooden blade. Grid lines follow the rounded outline and leave the pen groove open. */
function blade(pile) {
  const mid = (FROM + TO) / 2;
  const across = 33;
  const deep = 14;
  const corner = 5;
  // Values along one side: a rounded corner, even steps, a rounded corner. The groove's edges get grid lines of their own.
  const lines = (n, half, marks) => [...range(n + 1, (i) => (i / n) * 2 - 1), ...marks.map((m) => m / half)].sort((a, b) => a - b);
  const xs = lines(across, (TO - FROM) / 2 - 0.045, [GROOVE.x - GROOVE.w / 2 - mid, GROOVE.x + GROOVE.w / 2 - mid]);
  const zs = lines(deep, D / 2 - 0.003, [GROOVE.z - GROOVE.d / 2, GROOVE.z + GROOVE.d / 2]);
  const columns = (w, r) => {
    const a = w / 2 - r;
    const left = range(corner, (i) => { const t = (i / corner) * (Math.PI / 2); return { x: -a - Math.cos(t) * r, cut: r - Math.sin(t) * r, nx: -Math.cos(t), nz: Math.sin(t) }; });
    return [...left, ...xs.map((v) => ({ x: v * a, cut: 0, nx: 0, nz: 1 })), ...left.map((c) => ({ ...c, x: -c.x, nx: -c.nx })).reverse()];
  };
  /** The outline at some size, always with the same number of points, so that two of them can be joined. */
  const outline = (w, d, r) => {
    const cols = columns(w, r);
    const side = (s) => cols.map((c) => ({ x: c.x, z: s * (d / 2 - c.cut), nx: c.nx, nz: s * c.nz }));
    const end = (s) => zs.slice(1, -1).map((v) => ({ x: (s * w) / 2, z: v * (d / 2 - r), nx: s, nz: 0 }));
    return [...side(1), ...end(1).reverse(), ...side(-1).reverse(), ...end(-1)];
  };
  /** The upper face, with the groove left out. */
  const face = (w, d, r) => {
    const cols = columns(w, r);
    const pos = []; const nor = []; const uv = []; const idx = [];
    for (const v of zs) for (const c of cols) { pos.push(c.x + mid, H, v * (d / 2 - c.cut)); nor.push(0, 1, 0); uv.push(0, 0); }
    const n = cols.length;
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      const cx = (cols[i].x + cols[i + 1].x) / 2 + mid; const cz = ((zs[j] + zs[j + 1]) / 2) * (d / 2);
      if (Math.abs(cx - GROOVE.x) < GROOVE.w / 2 && Math.abs(cz - GROOVE.z) < GROOVE.d / 2) continue;
      const a = j * n + i;
      idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1);
    }
    return build(pos, nor, uv, idx);
  };
  /** Rows of [out from the edge, height, normal out, normal up], from top to bottom. */
  const rim = (rows) => {
    const pos = []; const nor = []; const uv = []; const idx = [];
    let n = 0;
    for (const [out, y, no, nu] of rows) {
      const inset = Math.max(0, -out);
      const loop = outline(TO - FROM - inset * 2, D - inset * 2, Math.max(0.004, 0.045 - inset));
      n = loop.length;
      for (const p of loop) { const o = Math.max(0, out); pos.push(p.x + p.nx * o + mid, y, p.z + p.nz * o); nor.push(p.nx * no, nu, p.nz * no); uv.push(0, 0); }
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i; const b = j * n + ((i + 1) % n); idx.push(a, a + n, b + n, a, b + n, b); }
    return build(pos, nor, uv, idx);
  };
  const S = Math.SQRT1_2;
  // Two leaves of one veneer, opened like a book: the figure runs away from the middle on both sides alike.
  const book = (g) => mapUv(g, (x, y, z) => { const a = Math.abs(x); return [a * 0.992 - z * 0.12 + 0.31, z * 0.992 + a * 0.12 + 0.42 + (H - y) * 1.2]; });
  const wood = (g, extra) => pile.add(deskRing.bend(book(g)), 'walnut', { rough: 0.38, ...extra });
  wood(face(TO - FROM - 0.006, D - 0.006, 0.042), { glow: lampLight });
  wood(rim([[-0.003, H, 0, 1], [-0.0009, H - 0.0009, S, S], [0, H - 0.003, 1, 0], [0, H - 0.0105, 1, 0]]));
  wood(rim([[-0.0005, H - 0.017, 0.16, -0.987], [-0.17, H - 0.042, 0.16, -0.987], [-0.171, H - 0.0425, 0, -1]]), { shade: () => 0.8 });
  wood(sheet((u, v) => [mid + (u - 0.5) * (TO - FROM - 0.342), H - 0.0425, (v - 0.5) * (D - 0.342)], 24, 1), { shade: () => 0.8 });
  // The bronze line that runs around it.
  pile.add(deskRing.bend(rim([[-0.001, H - 0.0105, 0, 1], [0.0004, H - 0.0105, S, S], [0.0008, H - 0.0115, 1, 0], [0.0008, H - 0.0165, 1, 0], [0.0004, H - 0.0172, S, -S], [-0.002, H - 0.0172, 0, -1]])), 'bronze');
}

function groove(pile) {
  const r = GROOVE.d / 2;
  const { x, z, w } = GROOVE;
  const trough = sheet((u, v) => { const a = Math.PI * v; return [x + (u - 0.5) * w, H - Math.sin(a) * r * 1.05, z - Math.cos(a) * r]; }, 12, 8);
  pile.add(deskRing.bend(trough), 'bronze', { rough: 0.3, shade: (a, y) => mix(0.42, 1, smooth(H - r, H, y)) });
  for (const s of [-1, 1]) pile.add(deskRing.bend(sheet((u, v) => { const a = Math.PI * u; return [x + (s * w) / 2, H - Math.sin(a) * r * 1.05 * v, z - Math.cos(a) * r]; }, 8, 1, { flip: s < 0 })), 'bronzeDark', { rough: 0.7, shade: () => 0.4 });
  frame(pile, x, z, w, GROOVE.d, 0.0022);
}

/** A thin bronze line let into the wood around a rectangle. */
function frame(pile, x, z, w, d, t) {
  const bar = (bw, bd, bx, bz) => pile.add(deskRing.bend(sheet((u, v) => [bx + (u - 0.5) * bw, H + 0.0005, bz + (v - 0.5) * bd], bw > bd ? 16 : 1, 1, { flip: true })), 'bronze');
  for (const s of [-1, 1]) { bar(w + t * 2, t, x, z + s * (d / 2 + t / 2)); bar(t, d, x + s * (w / 2 + t / 2), z); }
}

/** The writing pad: leather pulled over a thin board, with a line of thread around it. */
function pad(pile) {
  const { x, z, w, d } = PAD;
  const skin = sheet((u, v) => {
    const px = (u - 0.5) * w; const pz = (0.5 - v) * d;
    const e = Math.min(w / 2 - Math.abs(px), d / 2 - Math.abs(pz));
    return [x + px, H - 0.0008 + 0.0024 * Math.sqrt(1 - (1 - Math.min(1, Math.max(0, e) / 0.006)) ** 2) - 0.0005 * Math.exp(-(((e - 0.0125) / 0.0016) ** 2)), z + pz];
  }, edged(w, 16), edged(d, 6), { flip: true, uv: (u, v) => [u * w, v * d] });
  pile.add(deskRing.bend(skin), 'hide');
  frame(pile, x, z, w, d, 0.0026);
  const thread = around(w - 0.025, d - 0.025, 0.004);
  stitches(pile, thread, H + 0.0011, (g) => deskRing.bend(g.translate(x, 0, z)));
}
/** Even cells with extra lines close to both ends, where a soft edge or a seam needs them. */
function edged(size, n) {
  const e = [0, 0.0008, 0.002, 0.0042, 0.0072, 0.0105, 0.0125, 0.0145, 0.018].map((v) => v / size);
  const last = e[e.length - 1];
  return [...e, ...range(n - 1, (i) => mix(last, 1 - last, (i + 1) / n)), ...e.map((v) => 1 - v).reverse()];
}
/** Single stitches along a walk, each a small raised grain. */
export function stitches(pile, walk, y, place, pitch = 0.0056) {
  const n = Math.round(walk.span / pitch);
  const pos = []; const nor = []; const uv = []; const idx = [];
  for (let i = 0; i < n; i++) {
    const p = walk(i / n);
    const tx = -p.nz; const tz = p.nx;
    const k = pos.length / 3;
    const l = pitch * 0.4; const w = 0.0006;
    pos.push(p.x - tx * l, y + 0.0003, p.z - tz * l, p.x + p.nx * w, y, p.z + p.nz * w, p.x + tx * l, y + 0.0003, p.z + tz * l, p.x - p.nx * w, y, p.z - p.nz * w);
    nor.push(-tx * 0.6, 0.8, -tz * 0.6, p.nx * 0.7, 0.7, p.nz * 0.7, tx * 0.6, 0.8, tz * 0.6, -p.nx * 0.7, 0.7, -p.nz * 0.7);
    for (let q = 0; q < 4; q++) uv.push(0, 0);
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  pile.add(place(build(pos, nor, uv, idx)), ['plain', { color: '#d9b98c', rough: 0.7 }]);
}

function stone(pile, shade) {
  const { from, to, d } = STONE;
  const w = to - from;
  const cx = (from + to) / 2;
  const notch = H - 0.0425 - 0.006;
  const foot = 0.022;
  const R = 0.014;
  // The sides are broken in one go: below and beside the notch they are the same face.
  pile.add(deskRing.bend(splitSides(around(w, d, R), foot, notch, 0.011, {
    cols: 84, rows: 8, at: cx, sharp: (x, y) => smooth(-0.002, 0.03, y - foot) * mix(1, smooth(-0.002, 0.03, notch - y), smooth(FROM - 0.03, FROM, x)),
  })), 'split');
  const ledge = to - FROM + 0.02;
  pile.add(deskRing.bend(boardUv(slab(around(ledge, d, R).points(40).map((p) => ({ x: p.x, y: p.z, nx: p.nx, ny: p.nz })), 0.01, 0.002, { seg: 1, rings: 2 }).rotateX(Math.PI / 2).translate(to - ledge / 2, notch - 0.0045, 0))), 'stone', { shade: () => 0.7 });
  // The part that rises beside the wood and carries the surface on.
  const uw = FROM - 0.006 - from;
  const ux = from + uw / 2;
  const upper = around(uw, d, R);
  pile.add(deskRing.bend(splitSides(upper, notch, H - 0.004, 0.011, { cols: 60, rows: 3, at: ux, run: w - uw, sharp: (x, y) => smooth(-0.002, 0.03, H - 0.004 - y) })), 'split');
  pile.add(deskRing.bend(boardUv(slab(upper.points(52).map((p) => ({ x: p.x, y: p.z, nx: p.nx, ny: p.nz })), 0.012, 0.003, { seg: 2 }).rotateX(Math.PI / 2).translate(ux, H - 0.006, 0), 'z')), 'stone', { rough: 0.34 });
  // It stands on a plinth set back in the dark.
  pile.add(deskRing.bend(softBox(w - 0.07, foot + 0.004, d - 0.07, 0.002, { mid: [5, 1, 1] }).translate(cx, foot / 2, 0)), 'shadow');
  shade.push(deskRing.bend(flatContact(around(w - 0.02, d - 0.02, 0.03).points(56).map((p) => ({ ...p, x: p.x + cx })), 0.2, 0.62)));
}
/** deform() wants normals, which a contact shadow does not have. */
const flatContact = (...a) => { const g = contact(...a); g.setAttribute('normal', g.attributes.position.clone()); return g; };

/** One sheet of bronze, 9 mm, folded once. Its free edges lean in towards the floor. */
function leg(pile, shade) {
  const t = 0.0045;
  const top = H - 0.0425;
  const fold = [1.15, 0.24];
  const leaves = [[1.2, -0.37], [1.45, 0.34]]; // where the two free edges meet the wood
  const arms = leaves.map(([x, z]) => { const l = Math.hypot(x - fold[0], z - fold[1]); return { l, x: (x - fold[0]) / l, z: (z - fold[1]) / l }; });
  const outline = (v) => {
    const y = mix(0.001, top, v);
    const lean = mix(0.72, 1, v);
    // The middle line from one free edge over the fold to the other, then both sides of it.
    const r = 0.022;
    const [a, b] = arms;
    const line = [...[1, 0.6, 0.25].map((k) => [a.x * a.l * lean * k, a.z * a.l * lean * k]), ...range(5, (i) => { const k = i / 4; return [r * ((1 - k) ** 2 * a.x + k * k * b.x), r * ((1 - k) ** 2 * a.z + k * k * b.z)]; }), ...[0.4, 1].map((k) => [b.x * b.l * lean * k, b.z * b.l * lean * k])];
    const side = (s) => line.map((p, i) => { const q = line[Math.max(0, i - 1)]; const w = line[Math.min(line.length - 1, i + 1)]; const l = Math.hypot(w[0] - q[0], w[1] - q[1]); return [fold[0] + p[0] + (s * t * (w[1] - q[1])) / l, y, fold[1] + p[1] - (s * t * (w[0] - q[0])) / l]; });
    const nose = (arm) => [fold[0] + arm.x * (arm.l * lean + t * 0.8), y, fold[1] + arm.z * (arm.l * lean + t * 0.8)];
    return [...side(1), nose(b), ...side(-1).reverse(), nose(a)];
  };
  pile.add(deskRing.bend(loft(outline, 6, { uv: (u, v) => [v * 0.7, u * 2.2] })), 'bronze', { color: '#8c6f50', rough: 0.26, shade: (x, y) => mix(0.7, 1, smooth(0, 0.4, y)) * mix(0.6, 1, smooth(top, top - 0.07, y)) });
  pile.add(deskRing.bend(softBox(0.36, 0.006, 0.6, 0.002, { mid: [3, 1, 1] }).translate(1.29, top - 0.003, 0)), 'bronzeDark');
  for (const arm of arms) {
    const l = arm.l * 0.72;
    const turn = Math.atan2(arm.z, arm.x);
    const line = roundedRect(l + 0.012, 0.012, 0.0055, 3).map((p) => ({ x: p.x + l / 2, z: p.y, nx: p.nx, nz: p.ny }));
    shade.push(deskRing.bend(flatContact(line, 0.09, 0.6, 0.0016, 0.05).rotateY(-turn).translate(...[fold[0], 0, fold[1]])));
  }
}

export function desk(pile, shade) {
  blade(pile);
  groove(pile);
  pad(pile);
  stone(pile, shade);
  leg(pile, shade);
}
