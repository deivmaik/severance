// West: a low sofa in boucle that runs with the curve of the garden, a lounge chair, a drum of travertine and a rug.
// All of it lies on circles around the garden's western end, so every seat looks at the tree and the light.
// East: one bench cut from a single walnut trunk.
import { softBox, slab, turned, deform } from '../../world/geo.js';
import { noise } from '../../people/util.js';
import { GARDEN, HALL } from '../plan.js';
import { Pile, boardUv, LAMP_ON } from './pile.js';
import { ring, sheet, loft, open, around, splitSides, longRect, upholstery, contact, circle, box, build, range, mix, smooth, pipe } from './shapes.js';
import { chair, LOUNGE_CHAIR, loop } from './chairs.js';
import { pot, volume } from './things.js';

const TAU = Math.PI * 2;
const WEST = -Math.PI / 2;
/** Middle of the circle that the garden's western end is part of. */
const MID = { x: GARDEN.x - GARDEN.rx + GARDEN.rz ** 2 / GARDEN.rx, z: GARDEN.z };
export const sofaRing = ring(MID.x, MID.z, 6.62, WEST);
const rugRing = ring(MID.x, MID.z, 5.55, WEST + 0.05);
export const benchRing = ring(HALL.x, HALL.z, 12.1, 1.5);

const withNormal = (g) => { g.setAttribute('normal', g.attributes.position.clone()); return g; };

export const SOFA = { w: 4.6, d: 1.06 };
/** One long petal, like the chairs: the back grows out of the base at one end, runs round behind the seats and sinks again. */
function sofa(pile, shade) {
  const { w, d } = SOFA;
  const wool = (g, lo, hi, k = 0.6) => pile.add(sofaRing.bend(g), 'boucle', { shade: (x, y) => mix(k, 1, smooth(lo, hi, y)) });
  const R = 0.44; // corners, seen from above
  // It floats over a dark plinth, set far back.
  pile.add(sofaRing.bend(slab(longRect(w - 0.4, d - 0.36, 0.2, 0.3, 4), 0.09, 0.002, { seg: 1 }).rotateX(Math.PI / 2).translate(0, 0.045, -0.02)), 'shadow');
  wool(open(upholstery(longRect(w, d, R, 0.24, 7), 0.17, 0.072, { rings: 2 }), (x, y) => y < -0.0849).translate(0, 0.165, 0), 0.07, 0.15);

  const T = 0.25;
  const path = around(w - T, d - T, R - T / 2);
  // The path of the back starts and ends on the short sides, a little in front of their middle.
  const front = 0.1;
  const span = path.span - (w - T - 2 * (R - T / 2)) - 2 * (R - T / 2) * (Math.PI / 2) - 2 * ((d - T) / 2 - (R - T / 2) - front);
  const r = R - T / 2;
  const start = ((d - T) / 2 - r + (r * Math.PI) / 2 + (w - T) / 2 - r - (path.span - span) / 2) / path.span; // on the right side, going backwards
  const grown = (t) => Math.min(smooth(0, 0.13, t), smooth(1, 0.9, t)); // t: 0 right end (window), 1 left end. Both ends sink into the base
  const height = (t) => mix(0.01, mix(0.35, 0.47, smooth(0.15, 0.75, t)), grown(t));
  const back = loft((v) => {
    const p = path(start - v * (span / path.span));
    const h = height(v);
    const close = Math.sqrt(Math.max(0.0004, 1 - Math.max(0, 1 - Math.min(v, 1 - v) / 0.03) ** 2));
    const y0 = 0.2;
    return range(22, (i) => {
      const a = (i / 22) * TAU;
      const s = (k, e) => Math.sign(k) * Math.abs(k) ** e;
      const up = (1 + s(Math.sin(a), 0.62) * close) / 2;
      const side = s(Math.cos(a), 0.62) * (T / 2) * close * mix(0.6, 1, smooth(0, 0.3, grown(v))) * mix(1.04, 0.86, up) + 0.07 * up * up * (h / 0.47);
      return [p.x + p.nx * side, y0 + h * up + 0.004 * noise(p.x * 2.4, up * 2, p.z * 2) * up, p.z + p.nz * side];
    });
  }, [0, 0.004, 0.012, 0.022, 0.034, ...range(57, (i) => mix(0.05, 0.95, mix(i / 56, 0.5 - 0.5 * Math.cos((i / 56) * Math.PI), 0.65))), 0.966, 0.978, 0.988, 0.996, 1], { uv: (u, v) => [v * span, u * 1.35] });
  wool(back, 0.22, 0.42, 0.72);

  // Three seats, each with a soft crown and a deep crease to the next.
  const inner = w - 2 * T - 0.02;
  const sw = inner / 3;
  const sd = d - T - 0.02;
  for (let i = 0; i < 3; i++) {
    const [left, right] = [i === 0 ? 0.2 : 0.066, i === 2 ? 0.2 : 0.066];
    const g = upholstery(longRect(sw - 0.006, sd, [right, left, i === 0 ? 0.1 : 0.066, i === 2 ? 0.1 : 0.066], 0.16, 5), 0.185, 0.062, { rings: 7 });
    const puff = (x, y, z) => { const k = Math.max(0, 1 - Math.abs(x / (sw / 2)) ** 3) * Math.max(0, 1 - Math.abs(z / (sd / 2)) ** 3); return [x, y + (y > 0 ? 0.024 * k + 0.005 * noise(x * 4 + i * 3, z * 4) * k : 0), z]; };
    wool(deform(open(g, (x, y) => y < -0.09), puff).translate(-inner / 2 + sw * (i + 0.5), 0.33, d / 2 - sd / 2 - 0.004), 0.245, 0.325);
  }
  const lay = (parts, x, y, z, lean, turn, roll) => parts.forEach(([g, look, extra]) => pile.add(g.rotateZ(roll).rotateX(lean).applyMatrix4(sofaRing.matrix(x, y, z, turn)), look, extra));
  lay(pillow(0.6, 0.36, 0.2, 'hide'), -1.3, 0.6, -0.1, -0.3, 0.12, 0.03);
  lay(pillow(0.5, 0.5, 0.22, 'wool'), -1.72, 0.665, -0.12, -0.28, 0.42, -0.05);
  shade.push(sofaRing.bend(withNormal(contact(longRect(w - 0.14, d - 0.14, R - 0.07, 0.3, 4).map((p) => ({ x: p.x, z: p.y, nx: p.nx, nz: p.ny })), 0.28, 0.6, 0.0165))));
}

/** A cushion standing on its long side, with a cord sewn into its edge. */
function pillow(w, h, t, look, extra) {
  const edge = (x, y) => [x * (w / 2) * (1 - 0.045 * (1 - y * y) - 0.05 * (x * y) ** 8), y * (h / 2) * (1 - 0.045 * (1 - x * x) - 0.05 * (x * y) ** 8)];
  const half = (s) => sheet((u, v) => {
    const c = (k) => Math.sin((Math.min(1, Math.max(0, k)) - 0.5) * Math.PI); // lines crowd at the seam, where it is roundest
    const x = c(u); const y = c(v);
    const [px, py] = edge(x, y);
    const full = Math.sqrt(Math.max(0, (1 - Math.abs(x) ** 2.1) * (1 - Math.abs(y) ** 2.1)));
    return [px, py, s * (t / 2) * full + 0.005 * noise(x * 2.6, y * 2.6, s) * full];
  }, 12, 10, { flip: s > 0, uv: (u, v) => [(u - 0.5) * w * 1.1, (v - 0.5) * h * 1.1] });
  const rim = range(48, (i) => { const k = (i % 12) / 6 - 1; const c = Math.sin((k * Math.PI) / 2); const [x, y] = [[c, -1], [1, c], [-c, 1], [-1, -c]][Math.floor(i / 12)]; return [...edge(x, y), 0]; });
  return [[half(1), look, extra], [half(-1), look, extra], [loop(rim, 0.0045, 5, true), look, { ...extra, shade: () => 0.8 }]];
}

const RUG = { w: 5.5, d: 2.7, t: 0.022, lines: 18 };
/** Undyed wool as thick as a finger, with lines shorn into it that follow the garden's edge like the lines of a rake. */
function rug(pile) {
  const { w, d, t, lines } = RUG;
  const round = 0.012;
  const p = around(w, d, 0.05);
  const cut = 0.012 / d; // half as wide as a line is
  const rows = [0, ...range(lines - 1, (i) => (i + 1) / lines).flatMap((v) => [v - cut, v, v + cut]), 1];
  const line = (v) => Math.max(0, 1 - Math.abs(v * lines - Math.round(v * lines)) / (cut * lines)) * (v > 0.02 && v < 0.98 ? 1 : 0);
  const top = sheet((u, v) => [(u - 0.5) * w, t - 0.009 * line(v), (0.5 - v) * d], 30, rows, { flip: true, uv: (u, v) => [u * w, v * d] });
  const look = { color: '#fff4e4' };
  pile.add(rugRing.bend(top), 'wool', { ...look, shade: (x, y) => mix(0.5, 1.27, smooth(t - 0.009, t - 0.002, y)) });
  pile.add(rugRing.bend(sheet((u, v) => { const q = p(u); const a = v * Math.PI * 0.5; return [q.x + q.nx * round * Math.cos(a), t * Math.sin(a) + 0.0004, q.z + q.nz * round * Math.cos(a)]; }, 96, 4, { uv: (u, v) => [u * p.span, v * 0.03] })), 'wool', { ...look, shade: (x, y) => mix(0.45, 1.27, smooth(0, t, y)) });
}

const TABLE = { x: 0.35, z: 0.38, r: 0.56 };
export const TABLE_AT = (() => { const at = rugRing.at(TABLE.x, 0, TABLE.z); return { x: at[0], z: at[2], r: TABLE.r }; })();
function table(pile, shade) {
  const { x, z, r } = TABLE;
  const m = rugRing.matrix(x, RUG.t, z);
  const put = (g) => g.applyMatrix4(m);
  const walk = (t) => { const a = t * TAU; const k = r * (1 + 0.035 * Math.cos(2 * a + 0.5)); return { x: Math.cos(a) * k, z: Math.sin(a) * k, nx: Math.cos(a), nz: Math.sin(a) }; };
  walk.span = TAU * r;
  walk.points = (n) => range(n, (i) => walk(i / n));
  pile.add(put(splitSides(walk, 0.02, 0.272, 0.012, { cols: 72, rows: 5 })), 'split');
  pile.add(put(boardUv(slab(walk.points(64).map((p) => ({ x: p.x, y: p.z, nx: p.nx, ny: p.nz })), 0.014, 0.0045, { seg: 3, rings: 1 }).rotateX(Math.PI / 2).translate(0, 0.273, 0))), 'stone', { rough: 0.34 });
  pile.add(put(turned([[r - 0.05, 0], [r - 0.05, 0.03]], 48)), 'shadow');
  shade.push(contact(walk.points(48).map((p) => ({ ...p, x: p.x * 0.97, z: p.z * 0.97 })), 0.2, 0.6, 0.0022).applyMatrix4(m));
  // On it: two large books and an empty bowl.
  const stack = (list, fn) => pile.take(list, (g) => put(fn(g)));
  stack(volume(0.29, 0.225, 0.034, '#c8bba1'), (g) => g.rotateY(0.42).translate(-0.14, 0.2802, 0.16));
  stack(volume(0.235, 0.17, 0.021, '#6f4a30'), (g) => g.rotateY(0.62).translate(-0.135, 0.3146, 0.155));
  stack(pot('bowl', '#3b352d', 1.05), (g) => g.translate(0.2, 0.2802, -0.12));
  shade.push(contact(box(0.29, 0.22, 0.01), 0.035, 0.5, 0.2809).rotateY(0.42).translate(-0.14, 0, 0.16).applyMatrix4(m));
  shade.push(contact(circle(0.046, 18, 0.2, -0.12), 0.04, 0.5, 0.2809).applyMatrix4(m));
}

/** Beside the rug, just clear of it. */
const LOUNGE_X = 4.14;
export const LOUNGE_SEAT = (() => { const at = sofaRing.at(LOUNGE_X, 0, 1.25); return { x: at[0], z: at[2] }; })();
function loungeChair(pile, shade) {
  const seat = new Pile();
  chair(seat, LOUNGE_CHAIR);
  const m = sofaRing.matrix(LOUNGE_X, 0, 1.25, -0.1).clone();
  pile.take(seat, (g) => g.applyMatrix4(m));
  shade.push(contact(circle(0.17, 28), 0.36, 0.5, 0.0016, 0.17 / 0.36).applyMatrix4(m));

  // A reading lamp leans over its shoulder: the desk lamp, grown up.
  const lampAt = sofaRing.matrix(LOUNGE_X + 0.58, 0, 0.75, -0.1).clone();
  const put = (g) => g.applyMatrix4(lampAt);
  const disc = [-0.42, 1.36, 0.42];
  pile.add(put(turned([[0, 0], [0.118, 0], [0.122, 0.003], [0.122, 0.0165], [0.118, 0.0195], [0.013, 0.021], [0.007, 0.03], [0, 0.03]], 36)), 'bronze', { rough: 0.3 });
  const arc = range(10, (i) => { const t = i / 9; const a = smooth(0.35, 1, t); return [disc[0] * a ** 1.2, 0.02 + t * 1.62 - 0.27 * smooth(0.72, 1, t) ** 1.4, disc[2] * a ** 1.2]; });
  pile.add(put(pipe(arc, 0.0052, { steps: 36, sides: 6 })), 'bronze', { rough: 0.26 });
  const r = 0.095;
  pile.add(put(turned([[r - 0.006, -0.004], [r, -0.004], [r + 0.001, -0.002], [r + 0.001, 0.003], [r - 0.003, 0.006], [0.016, 0.008], [0.009, 0.012], [0.006, 0.03], [0, 0.031]], 32).translate(disc[0], arc[9][1] - 0.024, disc[2])), 'bronze', { rough: 0.3 });
  pile.add(put(turned([[r - 0.006, -0.0036], [0, -0.0036]], 36).translate(disc[0], arc[9][1] - 0.024, disc[2])), ['plain', { color: '#ffd9a6', rough: 1 }], { shade: () => LAMP_ON });
  shade.push(contact(circle(0.12, 26), 0.05, 0.5).applyMatrix4(lampAt));
}

export function lounge(pile, shade) {
  rug(pile);
  sofa(pile, shade);
  table(pile, shade);
  loungeChair(pile, shade);
}

export const BENCH = { w: 3.3, d: 0.5 };
/** One trunk: sawn flat on top, and below still round, as it grew. */
export function bench(pile, shade) {
  const { w } = BENCH;
  const Y = 0.44;
  const half = (x) => 0.232 + 0.02 * noise(x * 1.1, 3) + 0.012 * noise(x * 3.1, 9) - 0.018 * smooth(0.6, 1.6, x);
  const deep = (x) => 0.215 + 0.03 * noise(x * 0.9, 21) - 0.03 * smooth(0.4, 1.6, x);
  const e = 0.006;
  // u: once around. The flat top takes the first part, the round of the trunk the rest.
  const section = (x, u) => {
    const a = half(x); const b = deep(x);
    if (u < 0.3) return [Y, mix(-a + e, a - e, u / 0.3)];
    const t = ((u - 0.3) / 0.7) * Math.PI;
    const s = (k, q) => Math.sign(k) * Math.abs(k) ** q;
    const bark = 1 + 0.028 * noise(x * 1.7, Math.cos(t) * 2.4, 5) + 0.01 * noise(x * 5, t * 5, 7);
    return [Y - e - b * s(Math.sin(t), 0.82) * bark, a * s(Math.cos(t), 0.9) * bark];
  };
  const us = [...range(4, (i) => (i / 3) * 0.3), 0.3004, ...range(20, (i) => 0.304 + (i / 19) * 0.692), 0.9996, 1];
  const body = sheet((v, u) => { const x = (v - 0.5) * w; const [y, z] = section(x, Math.min(1, Math.max(0, u))); return [x, y, z]; }, 32, us, { uv: (v, u) => [v * w + 0.4, u < 0.3 ? u * 1.6 : 0.5 + u * 0.62] });
  pile.add(benchRing.bend(body), 'walnut', { rough: 0.36, shade: (x, y) => mix(0.62, 1, smooth(Y - 0.22, Y - 0.02, y)) });
  for (const s of [-1, 1]) { // the sawn ends show the years of the tree
    const x = (s * w) / 2;
    const pos = []; const nor = []; const uv = []; const idx = [];
    const heart = [Y - 0.05, 0.02];
    const n = us.length;
    for (let q = 0; q <= 4; q++) us.forEach((u) => { const [y, z] = section(x, u); const k = q / 4; const [py, pz] = [mix(heart[0], y, k), mix(heart[1], z, k)]; pos.push(x + s * 0.0004, py, pz); nor.push(s, 0, 0); uv.push(Math.atan2(py - heart[0], pz - heart[1]) * 0.02, Math.hypot(py - heart[0], pz - heart[1]) * 0.7 + 0.1); });
    for (let q = 0; q < 4; q++) for (let i = 0; i < n - 1; i++) { const a = q * n + i; if (s > 0) idx.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); else idx.push(a, a + n + 1, a + n, a, a + 1, a + n + 1); }
    pile.add(benchRing.bend(build(pos, nor, uv, idx)), 'walnut', { rough: 0.5, shade: () => 0.86 });
  }
  for (const x of [-1.02, 0.98]) {
    pile.add(benchRing.bend(softBox(0.01, 0.3, 0.36, 0.003, { seg: 2 }).translate(x, 0.15, 0)), 'bronze', { rough: 0.36 });
    pile.add(benchRing.bend(softBox(0.12, 0.008, 0.36, 0.003, { seg: 2 }).translate(x + 0.055, 0.004, 0)), 'bronze', { rough: 0.36 });
    shade.push(contact(box(0.13, 0.36, 0.01), 0.1, 0.6).applyMatrix4(benchRing.matrix(x + 0.05, 0, 0)));
  }
  shade.push(benchRing.bend(withNormal(contact(longRect(w - 0.5, 0.004, 0.0019, 0.3, 4).map((p) => ({ x: p.x, z: p.y, nx: p.nx, nz: p.ny })), 0.36, 0.36, 0.0012, 0.0055))));

  // A roll of leather for the neck, held by a strap.
  const R = 0.082; const L = 0.42;
  const roll = turned([[0, -L / 2], [R - 0.02, -L / 2], [R - 0.006, -L / 2 + 0.004], [R, -L / 2 + 0.014], [R + 0.001, 0], [R, L / 2 - 0.014], [R - 0.006, L / 2 - 0.004], [R - 0.02, L / 2], [0, L / 2]], 34);
  const at = (g) => benchRing.bend(g.translate(-1.28, Y + R - 0.004, 0));
  const { uv } = roll.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * R, uv.getY(i) * (L + R * 2));
  pile.add(at(roll.rotateX(Math.PI / 2)), 'hide', { shade: (x, y) => mix(0.5, 1, smooth(Y, Y + 0.06, y)) });
  for (const s of [-1, 1]) pile.add(at(loop(range(34, (i) => { const a = (i / 34) * TAU; return [Math.cos(a) * (R - 0.005), Math.sin(a) * (R - 0.005), s * (L / 2 - 0.006)]; }), 0.003, 6)), 'hide', { color: '#d6c3b2' });
  const strap = sheet((u, v) => { const a = -0.62 + u * (Math.PI + 1.24); return [Math.cos(a) * (R + 0.0032), Math.max(-R + 0.004, Math.sin(a) * (R + 0.0032)), (v - 0.5) * 0.03]; }, 26, 1, { flip: true });
  for (const z of [-0.12, 0.12]) pile.add(at(strap.clone().translate(0, 0, z)), 'hide', { color: '#8f7868' });
}
