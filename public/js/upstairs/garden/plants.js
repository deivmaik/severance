// Everything small that grows: ferns in the shade of the stones, soft grass that leans over the water, and a few leaves that
// have fallen. All on the one picture in leafart.js, so all of it is drawn at once, together with the crown.
import { ART } from './leafart.js';
import { STONES, POOL, groundAt, toPool, toPath, toEdge, poolRim } from './site.js';
import { TREE } from '../plan.js';
import { seeded, lerp } from './noise.js';
import { linear } from './sheet.js';

const BLADE = linear('#7a8f3a'); const BLADE_DEEP = linear('#5a7832'); const STRAW = linear('#a3934f');
const FERN = linear('#7b9a45'); const FERN_DEEP = linear('#557a35');
const FALLEN = [linear('#8f6227'), linear('#7f4b23'), linear('#94803a'), linear('#6d3a20')];

const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** A tuft of thin arching blades. lean: a direction they prefer, so grass at the shore bends over the water. */
function tuft(sheet, rand, x, z, size, count, lean = null) {
  const [u, v] = ART.plain;
  const y = Math.max(groundAt(x, z), POOL.y) - 0.01;
  for (let i = 0; i < count; i++) {
    const a = lean === null ? rand() * Math.PI * 2 : lean + (rand() + rand() - 1) * 2.2;
    const long = size * lerp(0.55, 1.1, rand());
    const rise = lerp(1.45, 0.95, rand());
    const fx = Math.cos(a); const fz = Math.sin(a);
    const sx = -fz; const sz = fx;
    const w = lerp(0.0016, 0.0034, rand());
    const r = 0.035 * Math.sqrt(rand()) * (size / 0.3);
    let px = x + fx * r + (rand() - 0.5) * 0.03; let py = y; let pz = z + fz * r + (rand() - 0.5) * 0.03;
    const tone = mix3(mix3(BLADE_DEEP, BLADE, rand()), STRAW, rand() < 0.14 ? 0.8 : 0.1 * rand());
    let slope = rise;
    const bend = lerp(0.3, 0.78, rand());
    let left = -1; let right = -1;
    const n = 4;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const nx = -Math.sin(slope) * fx; const ny = Math.cos(slope); const nz = -Math.sin(slope) * fz;
      const dark = lerp(0.45, 1.1, t ** 0.7);
      const c = [tone[0] * dark, tone[1] * dark, tone[2] * dark];
      const sway = 0.014 * t * t * (size / 0.3);
      if (k === n) { const tip = sheet.point(px, py, pz, nx, ny, nz, ...c, u, v, 0.6, sway); sheet.tri(left, right, tip); break; }
      const ww = w * (1 - 0.5 * t);
      const l = sheet.point(px - sx * ww, py, pz - sz * ww, nx - sx * 0.3, ny, nz - sz * 0.3, ...c, u, v, 0.6, sway);
      const q = sheet.point(px + sx * ww, py, pz + sz * ww, nx + sx * 0.3, ny, nz + sz * 0.3, ...c, u, v, 0.6, sway);
      if (left >= 0) sheet.quad(left, right, q, l);
      left = l; right = q;
      px += fx * Math.cos(slope) * (long / n); py += Math.sin(slope) * (long / n); pz += fz * Math.cos(slope) * (long / n);
      slope -= bend * (0.45 + 0.22 * k);
    }
  }
}

/** A strip of the picture bent along an arch: the frond of a fern. */
function strip(sheet, art, x, y, z, a, long, wide, rise, fall, tone, steps, sway, twist = 0) {
  const [u0, v0, u1, v1] = art;
  const fx = Math.cos(a); const fz = Math.sin(a);
  const sx = -fz; const sz = fx;
  let px = x; let py = y; let pz = z; let slope = rise;
  let before = -1;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const nx = -Math.sin(slope) * fx + sx * twist; const ny = Math.cos(slope); const nz = -Math.sin(slope) * fz + sz * twist;
    const dark = lerp(0.5, 1.05, t ** 0.6);
    const c = [tone[0] * dark, tone[1] * dark, tone[2] * dark];
    const v = lerp(v0, v1, t);
    // Three points across: the middle lies a little deeper, like a real frond.
    const at = [];
    for (const s of [-1, 0, 1]) at.push(sheet.point(px + sx * s * wide * 0.5, py + (s ? 0.1 * wide : 0) - s * twist * wide * 0.4, pz + sz * s * wide * 0.5, nx - sx * s * 0.25, ny, nz - sz * s * 0.25, ...c, lerp(u0, u1, (s + 1) / 2), v, 0.6, sway * t * t));
    if (before >= 0) { sheet.quad(before, before + 1, at[1], at[0]); sheet.quad(before + 1, before + 2, at[2], at[1]); }
    before = at[0];
    px += fx * Math.cos(slope) * (long / steps); py += Math.sin(slope) * (long / steps); pz += fz * Math.cos(slope) * (long / steps);
    slope -= fall / steps;
  }
}

function fern(sheet, rand, x, z, size) {
  const y = groundAt(x, z) - 0.01;
  const n = Math.round(lerp(10, 14, rand()));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    const inner = i % 3 === 0;
    strip(sheet, ART.fern, x + Math.cos(a) * 0.02, y, z + Math.sin(a) * 0.02, a, size * lerp(0.8, 1.1, rand()) * (inner ? 0.8 : 1), size * lerp(0.26, 0.32, rand()),
      inner ? 1.35 : lerp(0.75, 1.1, rand()), lerp(1.3, 1.8, rand()), mix3(FERN_DEEP, FERN, rand()), 5, 0.016, (rand() - 0.5) * 0.3);
  }
}

/** A leaf that lies on something. */
function fallen(sheet, rand, x, y, z) {
  const [u0, v0, u1, v1] = ART.leaf;
  const a = rand() * Math.PI * 2; const s = lerp(0.028, 0.042, rand());
  const c = FALLEN[Math.floor(rand() * 4)];
  const fx = Math.cos(a) * s; const fz = Math.sin(a) * s;
  const up = 0.004; const curl = lerp(0.1, 0.35, rand()) * s;
  const p = (i, j, k) => sheet.point(x + fx * j - fz * i, y + up + (Math.abs(i) + (j > 0 ? j : 0)) * curl * 0.5, z + fz * j + fx * i, -i * 0.2, 1, 0, ...c, lerp(u0, u1, (i + 1) / 2), lerp(v0, v1, k), 0.6, 0);
  const [a0, a1, a2, b0, b1, b2] = [p(-1, -1, 0), p(0, -1, 0), p(1, -1, 0), p(-1, 1, 1), p(0, 1, 1), p(1, 1, 1)];
  sheet.quad(a0, a1, b1, b0);
  sheet.quad(a1, a2, b2, b1);
}

/** Is this a place where something may grow? */
const free = (x, z, pad = 0) => toEdge(x, z) < -0.12 - pad && toPath(x, z) > 0.93 + pad && toPool(x, z) > 0.03 + pad;
const inStone = (x, z, k = 1) => STONES.some((s) => Math.hypot((x - s.x) / (s.w * 0.5 * k), (z - s.z) / (s.d * 0.5 * k)) < 1);

export function plant(sheet) {
  const rand = seeded(91);
  // Grass at the shore, where a gardener would leave it: in three drifts, never all around.
  for (const [from, to, n] of [[2.6, 3.45, 13], [-0.75, 0.35, 24], [1.05, 1.8, 13], [4.1, 4.5, 6]]) {
    for (let i = 0; i < n; i++) {
      const a = lerp(from, to, (i + 0.8 * rand()) / n);
      const [x, z] = poolRim(a, lerp(0.06, 0.3, rand() ** 1.6));
      if (!free(x, z, -0.02) || inStone(x, z, 0.9)) continue;
      const [ix, iz] = poolRim(a, -1);
      tuft(sheet, rand, x, z, lerp(0.26, 0.46, rand()), 42, Math.atan2(iz - z, ix - x));
    }
  }
  // Loose tufts between the stones and by the path.
  for (const [x, z, s] of [[-1.28, -2.55, 0.24], [-1.5, -2.9, 0.3], [-3.0, -4.35, 0.34], [-4.55, -3.75, 0.3], [-1.25, -7.55, 0.3], [-1.6, -8.0, 0.26], [1.55, -8.2, 0.28], [3.0, -8.0, 0.36], [4.2, -7.3, 0.34], [5.3, -4.4, 0.36], [1.55, -1.95, 0.24], [2.1, -2.0, 0.3], [-3.35, -7.0, 0.3]]) {
    if (free(x, z, -0.05)) tuft(sheet, rand, x, z, s, 52);
  }
  // Ferns: always in a shoulder of stone or tree, never alone in the open.
  for (const [x, z, s] of [[-3.05, -3.85, 0.5], [-4.2, -4.1, 0.56], [-3.35, -6.35, 0.52], [-2.75, -6.85, 0.44], [3.2, -7.55, 0.56], [4.35, -6.9, 0.46], [4.35, -3.0, 0.5], [5.35, -3.9, 0.52], [-0.95, -8.75, 0.36], [-4.75, -6.6, 0.5]]) fern(sheet, rand, x, z, s);
  // Very few leaves on the moss, the path and the water.
  for (let i = 0, put = 0; i < 200 && put < 26; i++) {
    const x = TREE.x + 0.7 + (rand() + rand() - 1) * 3.4; const z = TREE.z - 0.5 + (rand() + rand() - 1) * 2.8;
    if (toEdge(x, z) > -0.2 || inStone(x, z, 1.2) || Math.hypot(x - TREE.x, z - TREE.z) < 0.5) continue;
    const d = toPath(x, z);
    if (d > 0.76 && d < 0.95) continue;
    if (d < 0.76 && put % 4) continue;
    const y = d < 0.76 ? 0 : toPool(x, z) < -0.05 ? POOL.y : toPool(x, z) > 0.05 ? groundAt(x, z) + 0.006 : null;
    if (y === null) continue;
    fallen(sheet, rand, x, y, z);
    put++;
  }
}
