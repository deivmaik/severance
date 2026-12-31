// One old maple with four stems. It has leaned towards the light in the roof for a hundred years, so its crown hangs over
// the path. The stems and the clouds of the crown are drawn by hand; everything between them grows: from the stems, twigs
// reach for points in the clouds, as real branches reach for light, and every branch is as thick as all it carries.
import { TREE } from '../plan.js';
import { groundAt, inSun } from './site.js';
import { ART } from './leafart.js';
import { seeded, noise, lerp, clamp, smooth } from './noise.js';
import { Sheet, linear } from './sheet.js';

// Stems, relative to the foot: x, height, z, radius.
const STEMS = [
  [[0, -0.1, 0, 0.19], [-0.06, 0.4, 0.05, 0.15], [0.05, 0.9, 0.16, 0.13], [0.34, 1.4, 0.26, 0.118], [0.5, 1.95, 0.2, 0.105], [0.86, 2.5, 0.36, 0.09], [1.2, 3.1, 0.62, 0.072], [1.36, 3.75, 0.66, 0.05], [1.2, 4.35, 0.6, 0.03]],
  [[-0.12, -0.1, 0.06, 0.15], [-0.36, 0.4, 0.14, 0.115], [-0.72, 0.85, 0.06, 0.098], [-0.88, 1.35, 0.2, 0.086], [-1.22, 1.82, 0.36, 0.07], [-1.42, 2.3, 0.3, 0.052], [-1.7, 2.75, 0.16, 0.032]],
  [[0.04, -0.1, -0.12, 0.16], [0.12, 0.5, -0.34, 0.122], [-0.06, 1.1, -0.58, 0.105], [0.06, 1.75, -0.74, 0.092], [-0.04, 2.45, -0.66, 0.076], [0.12, 3.15, -0.5, 0.058], [0.02, 3.85, -0.4, 0.038], [0.2, 4.5, -0.3, 0.024]],
  // The low arm that reaches over the path. It leaves the first stem.
  [[0.18, 1.12, 0.22, 0.09], [0.66, 1.62, 0.0, 0.078], [1.2, 2.0, -0.22, 0.068], [1.78, 2.42, -0.18, 0.056], [2.3, 2.7, 0.04, 0.043], [2.9, 2.98, 0.1, 0.026]],
];
// Clouds of leaves: centre in the room, half width, half depth, height of the dome.
const CLOUDS = [
  [-4.35, 2.62, -5.3, 0.95, 0.8, 0.26], [-3.95, 3.5, -6.35, 0.95, 0.85, 0.3], [-3.15, 3.02, -4.45, 0.9, 0.7, 0.26],
  [-2.35, 4.2, -5.2, 1.05, 0.9, 0.34], [-1.5, 5.12, -5.55, 1.1, 0.95, 0.38], [-0.42, 4.2, -4.85, 1.15, 0.95, 0.32],
  [0.42, 3.3, -5.75, 1.05, 0.85, 0.28], [1.02, 3.82, -4.75, 0.72, 0.65, 0.24], [-1.55, 3.55, -7.25, 1.1, 0.8, 0.3],
  [-2.75, 4.62, -6.75, 0.9, 0.75, 0.3], [-1.35, 3.42, -3.95, 0.85, 0.65, 0.24], [-3.35, 2.5, -7.2, 0.75, 0.65, 0.22],
  [-0.55, 4.8, -6.5, 0.85, 0.7, 0.28], [-2.9, 5.02, -5.35, 0.75, 0.65, 0.28], [-0.7, 5.0, -5.2, 0.8, 0.7, 0.3],
  [-1.75, 4.55, -4.35, 0.8, 0.65, 0.26], [-0.55, 3.5, -6.95, 0.75, 0.6, 0.24], [-3.35, 4.05, -5.75, 0.8, 0.7, 0.28],
];
const STEP = 0.105;

/** The skeleton: arrays of nodes in the order they grew, so a parent always comes before its children. */
function grow(rand) {
  const X = []; const Y = []; const Z = []; const parent = []; const thick = [];
  const add = (x, y, z, p, r = 0) => { X.push(x); Y.push(y); Z.push(z); parent.push(p); thick.push(r); return X.length - 1; };
  const foot = groundAt(TREE.x, TREE.z);
  STEMS.forEach((stem, s) => {
    let last = -1;
    if (s === 3) { // find the node of the first stem where the arm leaves it
      let best = Infinity;
      for (let i = 0; i < X.length; i++) {
        const d = Math.hypot(X[i] - TREE.x - stem[0][0], Y[i] - foot - stem[0][1], Z[i] - TREE.z - stem[0][2]);
        if (d < best) { best = d; last = i; }
      }
    }
    for (let i = 0; i < stem.length - 1; i++) {
      const [a, b, c, d] = [stem[Math.max(0, i - 1)], stem[i], stem[i + 1], stem[Math.min(stem.length - 1, i + 2)]];
      const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / STEP));
      for (let k = i || s === 3 ? 1 : 0; k <= n; k++) {
        const t = k / n;
        const f = (m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3);
        last = add(TREE.x + f(0), foot + f(1), TREE.z + f(2), last, f(3));
      }
    }
  });
  const stems = X.length;

  // Points that pull: a thin dome in each cloud, ragged at its rim.
  const ax = []; const ay = []; const az = []; const cloud = [];
  CLOUDS.forEach(([cx, cy, cz, rx, rz, dome], c) => {
    const n = Math.round(150 * rx * rz + 12);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * (1 + 0.16 * noise(Math.cos(a) * 2 + c * 7, Math.sin(a) * 2));
      ax.push(cx + Math.cos(a) * r * rx);
      az.push(cz + Math.sin(a) * r * rz);
      ay.push(cy + dome * (0.75 - r * r) + (rand() - 0.5) * 0.13);
      cloud.push(c);
    }
  });
  const near = new Int32Array(ax.length);
  const dist = new Float32Array(ax.length).fill(1e9);
  let seen = 0;
  const pullX = new Float32Array(9000); const pullY = new Float32Array(9000); const pullZ = new Float32Array(9000);
  const lastX = new Float32Array(9000).fill(9); const lastZ = new Float32Array(9000);
  for (let round = 0; round < 90 && X.length < 6000; round++) {
    const from = seen;
    seen = X.length;
    const touched = new Set();
    for (let a = 0; a < ax.length; a++) {
      if (dist[a] < 0) continue;
      for (let i = from; i < seen; i++) {
        const dx = X[i] - ax[a]; const dy = Y[i] - ay[a]; const dz = Z[i] - az[a];
        const d = dx * dx + dy * dy + dz * dz;
        if (d < dist[a]) { dist[a] = d; near[a] = i; }
      }
      if (dist[a] < 0.021) { dist[a] = -1; continue; }
      const i = near[a];
      const d = Math.sqrt(dist[a]);
      if (!touched.has(i)) { touched.add(i); pullX[i] = pullY[i] = pullZ[i] = 0; }
      pullX[i] += (ax[a] - X[i]) / d; pullY[i] += (ay[a] - Y[i]) / d; pullZ[i] += (az[a] - Z[i]) / d;
    }
    for (const i of touched) {
      let dx = pullX[i]; let dy = pullY[i]; let dz = pullZ[i];
      const l = Math.hypot(dx, dy, dz) || 1;
      // A branch keeps some of its direction and wanders a little: that is what makes it look alive.
      const p = parent[i];
      const keep = i >= stems && p >= 0 ? 0.55 : 0;
      const wander = 0.42;
      dx = dx / l + (keep ? ((X[i] - X[p]) / STEP) * keep : 0) + wander * noise(X[i] * 3.1, Y[i] * 3.1, Z[i] * 3.1);
      dy = dy / l + (keep ? ((Y[i] - Y[p]) / STEP) * keep : 0) + wander * noise(X[i] * 3.1 + 40, Y[i] * 3.1, Z[i] * 3.1);
      dz = dz / l + (keep ? ((Z[i] - Z[p]) / STEP) * keep : 0) + wander * noise(X[i] * 3.1, Y[i] * 3.1 + 40, Z[i] * 3.1);
      const m = STEP / (Math.hypot(dx, dy, dz) || 1);
      if (Math.abs(lastX[i] - dx * m) + Math.abs(lastZ[i] - dz * m) < 0.012) continue; // the same twig again
      lastX[i] = dx * m; lastZ[i] = dz * m;
      add(X[i] + dx * m, Y[i] + dy * m, Z[i] + dz * m, i);
    }
    if (seen === X.length) break;
  }

  // Thickness: count the tips each node carries.
  const n = X.length;
  const tips = new Int32Array(n);
  const main = new Int32Array(n).fill(-1);
  for (let i = n - 1; i >= 0; i--) {
    if (!tips[i]) tips[i] = 1;
    const p = parent[i];
    if (p < 0) continue;
    tips[p] += tips[i];
    // A stem goes on as itself; elsewhere the strongest child leads.
    if (main[p] < 0 || (main[p] >= stems && (i < stems || tips[i] > tips[main[p]]))) main[p] = i;
  }
  for (let i = 0; i < n; i++) thick[i] = Math.max(thick[i], 0.0026 * tips[i] ** 0.56);
  // Smooth the corners of the grown part.
  for (let k = 0; k < 2; k++) {
    for (let i = 1; i < n; i++) {
      const p = parent[i]; const c = main[i];
      if (c < 0 || p < 0) continue;
      X[i] = lerp(X[i], (X[p] + X[c]) / 2, 0.4); Y[i] = lerp(Y[i], (Y[p] + Y[c]) / 2, 0.4); Z[i] = lerp(Z[i], (Z[p] + Z[c]) / 2, 0.4);
    }
  }
  return { X, Y, Z, parent, thick, tips, main, stems, n, foot };
}

const BARK = linear('#6b5b4a');
const LICHEN = linear('#8b8877');
const MOSS = linear('#5d6b2c');

/** A bent tube along points [x, y, z, r]. Thick ones get furrows and bumps. */
function limb(sheet, path, { foot = null, seed = 0, close = false }) {
  const widest = path[0][3];
  const sides = widest > 0.085 ? 15 : widest > 0.045 ? 10 : widest > 0.018 ? 6 : widest > 0.009 ? 4 : 3;
  let pts = path;
  if (widest > 0.085) { // a ring every five centimetres, on a smooth curve
    pts = [];
    const m = 2;
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b, c, d] = [path[Math.max(0, i - 1)], path[i], path[i + 1], path[Math.min(path.length - 1, i + 2)]];
      for (let k = 0; k < m; k++) {
        const t = k / m;
        pts.push([0, 1, 2, 3].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
      }
    }
    pts.push(path.at(-1));
  }
  let ux = 1; let uy = 0; let uz = 0; // a direction across the limb, carried along so that the bark does not twist by accident
  let along = 0;
  let before = -1;
  const around = Math.max(1, Math.round(widest * 22));
  for (let i = 0; i < pts.length; i++) {
    const [x, y, z, r] = pts[i];
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0]; let ty = b[1] - a[1]; let tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    if (i === 0 && Math.abs(tx) > 0.8) { ux = 0; uz = 1; }
    const dot = ux * tx + uy * ty + uz * tz;
    ux -= tx * dot; uy -= ty * dot; uz -= tz * dot;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const wx = ty * uz - tz * uy; const wy = tz * ux - tx * uz; const wz = tx * uy - ty * ux;
    if (i) along += Math.hypot(x - a[0], y - a[1], z - a[2]);
    const start = sheet.count;
    const up = foot === null ? 9 : y - foot;
    for (let s = 0; s <= sides; s++) {
      const angle = (s / sides) * Math.PI * 2;
      const c = Math.cos(angle); const n = Math.sin(angle);
      let k = 1;
      if (widest > 0.045) {
        const twist = angle + along * 0.7;
        k += 0.13 * noise(Math.cos(twist) * 1.5 + seed, Math.sin(twist) * 1.5, along * 1.7) + 0.07 * noise(Math.cos(twist) * 3.4, Math.sin(twist) * 3.4 + seed, along * 3.6);
        if (up < 0.6) k += Math.exp(-Math.max(0, up) / 0.13) * (0.4 + 0.45 * Math.max(0, Math.cos(angle * 3 + seed)));
      }
      const dx = ux * c + wx * n; const dy = uy * c + wy * n; const dz = uz * c + wz * n;
      const green = widest > 0.03 ? smooth(0.55, 0.0, up) * (0.55 + 0.45 * noise(angle, along * 5, seed)) : 0;
      const pale = widest > 0.03 ? smooth(0.15, 0.6, noise(x * 5 + dx, y * 4 + dy, z * 5 + dz)) * 0.55 : 0;
      const dark = lerp(0.72, 1, clamp((r - 0.004) / 0.03)) * (0.86 + 0.14 * smooth(-0.6, 0.3, dy));
      const tone = (j) => lerp(lerp(BARK[j], LICHEN[j], pale), MOSS[j], clamp(green)) * dark;
      sheet.point(x + dx * r * k, y + dy * r * k, z + dz * r * k, dx, dy, dz, tone(0), tone(1), tone(2), (s / sides) * around, along * 3.1, 0.86);
    }
    if (before >= 0) for (let s = 0; s < sides; s++) sheet.quad(before + s, before + s + 1, start + s + 1, start + s);
    before = start;
  }
  if (close) { const [x, y, z] = pts.at(-1); const tip = sheet.point(x, y, z, 0, 1, 0, ...BARK, 0, 0, 0.9); for (let s = 0; s < sides; s++) sheet.tri(before + s, before + s + 1, tip); }
}

const YOUNG = linear('#90962a'); const FRESH = linear('#628027'); const DEEP = linear('#44622a'); const WARM = linear('#ad7430');

export function growTree() {
  const rand = seeded(20);
  const t = grow(rand);
  const wood = new Sheet();
  const leaves = new Sheet();

  // Wood: follow each branch from where it leaves its parent to its tip.
  for (let i = 0; i < t.n; i++) {
    const p = t.parent[i];
    if (p >= 0 && t.main[p] === i) continue;
    const path = [];
    if (p >= 0) path.push([t.X[p], t.Y[p], t.Z[p], Math.min(t.thick[p] * 0.9, t.thick[i] * 1.25)]);
    // Thin twigs keep every second node: nobody counts their corners.
    for (let k = i, c = 0; k >= 0; k = t.main[k], c++) if (t.thick[k] > 0.008 || c % 2 || t.main[k] < 0) path.push([t.X[k], t.Y[k], t.Z[k], t.thick[k]]);
    if (path.length < 2) continue;
    limb(wood, path, { foot: i < t.stems && p < 0 ? t.foot : null, seed: i * 1.7, close: path[0][3] > 0.01 });
  }
  // Roots that run out over the mound and sink into the moss.
  for (let k = 0; k < 7; k++) {
    let a = (k / 7) * Math.PI * 2 + rand() * 0.6;
    const long = lerp(0.8, 1.5, rand());
    let x = TREE.x + Math.cos(a) * 0.12; let z = TREE.z + Math.sin(a) * 0.12;
    const path = [];
    for (let s = 0; s <= 14; s++) {
      const q = s / 14;
      const r = lerp(0.082, 0.016, q ** 0.6);
      path.push([x, groundAt(x, z) + r * lerp(0.75, 0.2, q) - 0.055 * smooth(0.45, 1, q) + 0.014 * noise(k * 9, s * 0.8), z, r]);
      a += 0.42 * noise(k * 5 + 2, s * 0.42);
      x += (Math.cos(a) * long) / 14; z += (Math.sin(a) * long) / 14;
    }
    limb(wood, path, { foot: t.foot - 0.12, seed: k * 3 });
  }

  // Leaves: sprays on the thin twigs, lying in the cloud, hanging a little at the tip.
  for (let i = t.stems; i < t.n; i++) {
    if (t.tips[i] > 5) continue;
    const p = t.parent[i];
    const tx = t.X[i] - t.X[p]; const tz = t.Z[i] - t.Z[p];
    const heading = Math.atan2(tx, tz);
    const count = t.tips[i] === 1 ? 4 : 2.2 + rand();
    for (let k = 1; k < count + (t.main[i] < 0 ? 1 : 0); k++) {
      const yaw = heading + (rand() - 0.5) * 2.7;
      spray(leaves, rand, t.X[i] + (rand() - 0.5) * 0.05, t.Y[i] + (rand() - 0.35) * 0.07, t.Z[i] + (rand() - 0.5) * 0.05, yaw);
    }
  }
  return { wood: wood.build(), leaves: leaves.build() };
}

/** One spray: two bent panels, its own tilt, tone and picture. */
function spray(sheet, rand, x, y, z, yaw) {
  const size = lerp(0.16, 0.235, rand());
  const [u0, v0, u1, v1] = ART.sprays[Math.floor(rand() * 3)];
  const pitch = lerp(0.35, -0.75, rand()); // up or down at the start
  const roll = (rand() - 0.5) * 1.3;
  const fx = Math.sin(yaw); const fz = Math.cos(yaw);
  const sx = Math.cos(yaw); const sz = -Math.sin(yaw);
  // Tone: young and golden where the sun lands, deep green inside, now and then a warm one.
  const sun = inSun(x, y, z);
  const young = clamp(0.15 + sun * 0.55 + 0.5 * noise(x * 1.6, y * 1.6, z * 1.6) + (rand() - 0.5) * 0.5);
  const warm = rand() < 0.05 + 0.1 * smooth(0.2, 0.7, noise(x * 0.9 + 9, y, z * 0.9)) ? 0.7 * rand() : 0;
  const tone = [0, 1, 2].map((j) => lerp(young < 0.5 ? lerp(DEEP[j], FRESH[j], young * 2) : lerp(FRESH[j], YOUNG[j], young * 2 - 1), WARM[j], warm));
  let px = x; let py = y; let pz = z; let slope = pitch;
  let left = -1; let right = -1;
  for (let i = 0; i <= 2; i++) {
    const w = size * 0.5;
    const c = Math.cos(slope); const s = Math.sin(slope);
    const cr = Math.cos(roll); const sr = Math.sin(roll);
    // Across the spray, and the way its upper side looks.
    const ax = sx * cr; const ay = sr; const az = sz * cr;
    let nx = -s * fx * cr - sx * sr; let ny = c * cr; let nz = -s * fz * cr - sz * sr;
    const nl = Math.hypot(nx, ny, nz);
    nx /= nl; ny /= nl; nz /= nl;
    const v = lerp(v0, v1, i / 2);
    const sway = 0.012 + 0.008 * i;
    const l = sheet.point(px - ax * w, py - ay * w - 0.015 * (i > 0), pz - az * w, nx - sx * 0.25, ny, nz - sz * 0.25, ...tone, u0, v, 0.72, sway);
    const r = sheet.point(px + ax * w, py + ay * w - 0.015 * (i > 0), pz + az * w, nx + sx * 0.25, ny, nz + sz * 0.25, ...tone, u1, v, 0.72, sway);
    if (left >= 0) sheet.quad(left, right, r, l);
    left = l; right = r;
    slope -= 0.38;
    px += fx * Math.cos(slope) * size * 0.5; py += Math.sin(slope) * size * 0.5; pz += fz * Math.cos(slope) * size * 0.5;
  }
}
