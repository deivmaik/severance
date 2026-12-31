// The garden as a drawing: where the ground rises, where the water lies, where the path runs and where each stone sits.
// Everything else in this folder asks here, so moss meets stone and stone meets water. No three.js in here.
import { GARDEN, PATH, TREE, SUN, OCULUS } from '../plan.js';
import { seeded, noise, smooth, clamp, lerp } from './noise.js';

/**
 * A still ellipse of water. It passes under the path and shows a little on its other side. rim: the top of the stone that
 * holds it, level with the moss around it.
 */
export const POOL = { x: 1.95, z: -4.95, rx: 3.05, rz: 2.02, turn: -0.12, y: -0.135, rim: -0.082 };
export const SLAB = { thick: 0.072, gap: 0.035 };
/** The ledge to sit on follows the west edge of the garden, between these two angles of the ellipse. */
export const BENCH = { from: 2.5, to: 3.92, depth: 0.46, h: 0.4, thick: 0.23, inset: 0.05 };

/** Roughly how far a point is from the edge of an ellipse: negative inside. */
function toEllipse(x, z, rx, rz) {
  const a = Math.hypot(x / rx, z / rz);
  if (a < 1e-4) return -Math.min(rx, rz);
  return (a * (a - 1)) / Math.hypot(x / (rx * rx), z / (rz * rz));
}
const cosT = Math.cos(POOL.turn);
const sinT = Math.sin(POOL.turn);
export function toPool(x, z) {
  const dx = x - POOL.x; const dz = z - POOL.z;
  return toEllipse(dx * cosT + dz * sinT, dz * cosT - dx * sinT, POOL.rx, POOL.rz);
}
/** A point on the rim of the pool, grown outwards by `out`. */
export function poolRim(a, out = 0) {
  const u = Math.cos(a) * (POOL.rx + out); const v = Math.sin(a) * (POOL.rz + out);
  return [POOL.x + u * cosT - v * sinT, POOL.z + u * sinT + v * cosT];
}
export const toEdge = (x, z) => toEllipse(x - GARDEN.x, z - GARDEN.z, GARDEN.rx, GARDEN.rz);

/** The middle of the path as a smooth curve: [x, z, along] every few centimetres, with `along` in metres. */
export const CURVE = (() => {
  const p = PATH.line;
  const at = (i) => p[clamp(i, 0, p.length - 1)];
  const out = [];
  let along = 0;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const f = (n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3);
      const x = f(0); const z = f(1);
      if (out.length) along += Math.hypot(x - out.at(-1)[0], z - out.at(-1)[1]);
      out.push([x, z, along]);
    }
  }
  return out;
})();
/** How far from the middle of the path. The path always runs north, so z tells where to look. */
export function toPath(x, z) {
  let lo = 0; let hi = CURVE.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CURVE[m][1] > z) lo = m; else hi = m; }
  const [ax, az] = CURVE[lo]; const [bx, bz] = CURVE[hi];
  const t = clamp((z - az) / (bz - az || 1));
  const slope = (bx - ax) / (bz - az || 1);
  return Math.abs(x - (ax + (bx - ax) * t)) / Math.hypot(1, slope);
}

/** The middle of the path at a distance along it: [x, z, sideways x, sideways z]. */
export function along(s) {
  let lo = 0; let hi = CURVE.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CURVE[m][2] < s) lo = m; else hi = m; }
  const a = CURVE[lo]; const b = CURVE[hi];
  const t = (s - a[2]) / (b[2] - a[2] || 1);
  // The direction from a little further apart, so that slabs do not get corners in their long sides.
  const p = CURVE[Math.max(0, lo - 4)]; const q = CURVE[Math.min(CURVE.length - 1, hi + 4)];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -(q[1] - p[1]) / l, (q[0] - p[0]) / l];
}

/** Where a line along the path, v beside its middle, crosses the bronze edge. Looks from a distance along it, in steps. */
export function crossing(v, from, step) {
  let s = from;
  for (let k = 0; k < 400; k++, s += step) { const [x, z, nx, nz] = along(s); if (toEdge(x + nx * v, z + nz * v) < -0.018) break; }
  return s;
}

/** Seven slabs of nearly the same length, none quite square: [distance along the path, skew] of each joint, ends included. */
export const JOINTS = (() => {
  const lengths = [1.1, 1.36, 1.2, 1.42, 1.16, 1.34, 1.18];
  const rand = seeded(5);
  const start = crossing(0, 0, 0.01); const end = crossing(0, CURVE.at(-1)[2], -0.01);
  const sum = lengths.reduce((a, b) => a + b, 0);
  let s = start;
  return [0, ...lengths].map((l) => { s += (l / sum) * (end - start); return [s, (rand() - 0.5) * 0.07]; });
})();

/** Is a point in the light that falls through the roof? 1 inside, 0 outside, soft at the edge. */
export function inSun(x, y, z) {
  const k = (OCULUS.y - y) / -SUN.y;
  return 1 - smooth(OCULUS.r - 0.35, OCULUS.r + 0.15, Math.hypot(x - (OCULUS.x + SUN.x * k), z - (OCULUS.z + SUN.z * k)));
}

/** Large quiet stones in three groups. w, h, d: size; sink: how much of it lies in the ground; lean: tilt. */
export const STONES = [
  // West, before the tree: one that stands, one that lies, one that listens.
  { x: -3.98, z: -4.02, w: 1.0, h: 1.7, d: 0.8, ry: 0.35, sink: 0.34, lean: 0.05, seed: 7 },
  { x: -2.72, z: -3.02, w: 1.5, h: 0.72, d: 0.92, ry: -0.3, sink: 0.42, lean: 0.03, seed: 53 },
  { x: -4.52, z: -2.98, w: 0.6, h: 0.44, d: 0.48, ry: 1.2, sink: 0.42, lean: 0, seed: 99 },
  // North-east, half in the water.
  { x: 2.45, z: -6.98, w: 1.62, h: 0.86, d: 1.0, ry: 0.22, sink: 0.4, lean: -0.05, seed: 56 },
  { x: 3.62, z: -6.72, w: 0.86, h: 0.5, d: 0.66, ry: -0.6, sink: 0.42, lean: 0.04, seed: 84 },
  { x: 1.78, z: -5.98, w: 0.66, h: 0.34, d: 0.5, ry: 0.9, sink: 0.45, lean: 0, seed: 90, low: -0.2 },
  // East, in the shade.
  { x: 4.86, z: -3.36, w: 1.18, h: 0.8, d: 0.84, ry: 0.8, sink: 0.42, lean: 0.06, seed: 93 },
  { x: -1.32, z: -8.42, w: 0.8, h: 0.42, d: 0.6, ry: 0.3, sink: 0.44, lean: 0, seed: 102 },
];

// Soft mounds: x, z, reach in x and z, height.
const MOUNDS = [
  [TREE.x - 0.1, TREE.z, 1.35, 1.15, 0.36],
  [-4.3, -4.4, 1.1, 1.0, 0.24],
  [-2.5, -2.7, 1.15, 0.62, 0.22],
  [-3.1, -8.1, 1.2, 0.7, 0.3],
  [3.5, -7.9, 1.3, 0.62, 0.4],
  [5.35, -5.6, 0.62, 1.1, 0.3],
  [4.1, -2.75, 1.2, 0.6, 0.26],
  [1.9, -8.65, 0.8, 0.45, 0.16],
];
const LOW = -0.095; // beside the slabs and at the rim of the pool
const LIP = 0.055; // that much higher along the bronze edge of the hall's floor

/** Height of the moss. */
export function groundAt(x, z) {
  let h = 0;
  for (const [mx, mz, rx, rz, up] of MOUNDS) {
    const d = ((x - mx) / rx) ** 2 + ((z - mz) / rz) ** 2;
    if (d < 6) h += up * Math.exp(-d);
  }
  // Cushions: moss never lies flat.
  h += 0.03 * noise(x * 2.1, z * 2.1, 3) + 0.016 * noise(x * 5.3, z * 5.3, 9) + 0.02;
  const free = Math.min(
    smooth(0.78, 1.75, toPath(x, z)),
    smooth(0.02, 0.95, toPool(x, z)) * 0.985 + 0.015,
    smooth(0.02, 0.75, -toEdge(x, z)) * 0.9 + 0.1);
  const lip = LIP * Math.min(smooth(0.86, 1.3, toPath(x, z)), smooth(0.05, 0.5, toPool(x, z)));
  return LOW + lip + Math.max(h, -0.01) * free + 0.012 * (1 - free) * (noise(x * 6, z * 6, 5) + 0.4);
}

/** Painted-in shade where things meet the ground: under the slabs, around stones and the foot of the tree. 0..1 */
export function shadeAt(x, z) {
  let k = 0.5 + 0.5 * smooth(0.8, 1.08, toPath(x, z));
  for (const s of STONES) {
    const c = Math.cos(s.ry); const n = Math.sin(s.ry);
    const dx = x - s.x; const dz = z - s.z;
    const d = Math.hypot((dx * c - dz * n) / (s.w / 2), (dx * n + dz * c) / (s.d / 2));
    if (d < 1.8) k *= 0.45 + 0.55 * smooth(0.75, 1.45, d);
  }
  k *= 0.55 + 0.45 * smooth(0.12, 0.6, Math.hypot(x - TREE.x, z - TREE.z));
  k *= 0.5 + 0.5 * smooth(0, 0.16, -toEdge(x, z));
  return k;
}
