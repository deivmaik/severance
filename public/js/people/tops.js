// Everything worn above the waist: a boxy body shell, wide sleeves with a dropped shoulder, and the hood,
// collars, pockets and lapels that tell a hoodie from a blazer.
import * as THREE from 'three';
import { ARM_REST, BONE } from './frame.js';
import { LAYER, TILE } from './layers.js';
import { bell, clamp, curve, lerp, noise, resample, ringNoise, smooth } from './util.js';
import { bind, dim } from './mesh.js';

const PI = Math.PI;
const BOXY = 2.45; // how square a body is across: 2 is an oval, more is a box
const PUFF = 0.083; // height of one padded tube of a puffer vest

// Cloth piled up above a cuff: two soft rolls. Every bend of this curve has its own ring of vertices,
// because a wave that falls between the rings turns into spikes.
//             distance from the cuff, height
const STACK = [[0, -0.5], [0.014, 0.75], [0.034, 0.85], [0.05, -0.8], [0.064, 0.7], [0.082, 0.6], [0.098, -0.5], [0.13, 0]];
const stackHeight = curve(STACK);
const STACK_RINGS = STACK.slice(1, -1).map(([d]) => d);

/** How much the back of a hem goes along with a leg that goes back: as much as the trousers under it. */
const tailShare = (m, y, z) => smooth(m.hipY + 0.085 * m.k, m.hipY - 0.1 * m.k, y) * smooth(0.05, -0.06, z);

/**
 * Shares of hips, spine, chest and shoulder at a place on the body, the same for every layer so they never cut into
 * each other. The side under the arm goes along with it, or the armpit would tear away from the sleeve.
 */
function spineWeights(v, m, y, x = 0) {
  const { k } = m;
  const S = m.shoulderY;
  const n = x > 0 ? 'L' : 'R';
  const a = smooth(m.hipY + 0.02 * k, m.waistY + 0.06 * k, y);
  const b = smooth(m.waistY + 0.04 * k, m.chestY + 0.06 * k, y);
  const top = smooth(0.07 * k, 0.19 * k, Math.abs(x)) * smooth(S - 0.16 * k, S - 0.01 * k, y);
  const side = smooth(0.1 * k, 0.2 * k, Math.abs(x)) * smooth(S - 0.33 * k, S - 0.15 * k, y);
  const clav = 0.7 * top;
  const pit = side * (1 - clav);
  const tail = tailShare(m, y, v.z);
  if (tail > 0.005) { const l = clamp(0.5 + x / 0.12); bind(v, BONE.hips, (1 - a) * (1 - tail), BONE.spine, a * (1 - tail), BONE.tailL, tail * l, BONE.tailR, tail * (1 - l)); }
  else if (clav + pit < 0.005) bind(v, BONE.hips, 1 - a, BONE.spine, a * (1 - b), BONE.chest, a * b);
  else { const own = 1 - clav - pit; bind(v, BONE.spine, own * (1 - b), BONE.chest, own * b, BONE[`clav${n}`], clav, BONE[`pit${n}`], pit); }
}

/**
 * Half width, front and back depth of a garment by height.
 * o: { hem (y), ease (metres added all round), hemIn (how much the hem band pulls in), tuck (no swell above it), bust }
 */
function silhouette(m, o) {
  const { k } = m;
  const w = m.bulk * k;
  const e = o.ease;
  const S = m.shoulderY;
  const blouse = o.hemIn || 0;
  const swell = o.tuck ? 0 : blouse;
  const keys = [
    // y, width, front, back
    [o.hem, 0.176 * w + e - blouse, 0.112 * w + e * 0.8 - blouse * 0.8, 0.132 * w + e * 0.8 - blouse * 0.8],
    [o.hem + 0.055 * k, 0.174 * w + e - blouse * 0.9, 0.112 * w + e * 0.8 - blouse * 0.7, 0.13 * w + e * 0.8 - blouse * 0.7],
    [o.hem + 0.09 * k, 0.17 * w + e + swell * 0.35, 0.112 * w + e + swell * 0.35, 0.122 * w + e + swell * 0.3],
    [Math.max(m.waistY + 0.04 * k, o.hem + 0.13 * k), 0.162 * w + e, 0.106 * w + e, 0.098 * w + e],
    [S - 0.155 * k, 0.172 * w + e, 0.114 * w + e * 0.85 + o.bust, 0.107 * w + e * 0.75],
    [S - 0.075 * k, 0.18 * w + e * 0.7, 0.104 * w + e * 0.7 + o.bust * 0.3, 0.108 * w + e * 0.6],
    [S - 0.022 * k, 0.183 * w + e * 0.5, 0.09 * w + e * 0.5, 0.1 * w + e * 0.5],
    [S + 0.006 * k, 0.172 * w + e * 0.4, 0.078 * w + e * 0.4, 0.092 * w + e * 0.42],
    [S + 0.027 * k, 0.14 * w + e * 0.33, 0.068 * w + e * 0.36, 0.084 * w + e * 0.4],
    [S + 0.048 * k, 0.1 * k + e * 0.28, 0.06 * k + e * 0.3, 0.077 * k + e * 0.32],
    [m.neckY + 0.004, 0.062 * k + e * 0.25, 0.052 * k + e * 0.3, 0.07 * k + e * 0.25],
  ];
  const c = [1, 2, 3].map((n) => curve(keys.map((r) => [r[0], r[n]])));
  return { hem: o.hem, top: m.neckY + 0.004, half: c[0], front: c[1], back: c[2] };
}

const middle = (m, y) => lerp(0.004, -0.018, smooth(m.waistY, m.neckY, y));

/** A point on the garment. a: 0 front, + left. */
export function around(m, sil, y, a, lift, v) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const p = 2 / lerp(BOXY, 2, smooth(m.shoulderY, m.neckY, y));
  const w = sil.half(y) + lift;
  const d = (c >= 0 ? sil.front(y) : sil.back(y)) + lift;
  v.x = Math.sign(s) * Math.abs(s) ** p * w;
  v.z = middle(m, y) + Math.sign(c) * Math.abs(c) ** p * d;
  v.y = y;
}

/** Soft folds of a loose body: drag lines from the armpits, sag above the hem, slow lumps. */
function drape(m, sil, y, a, seed, amount) {
  const fromTop = (m.shoulderY - 0.09 - y) / m.k;
  const side = Math.abs(Math.sin(a));
  const low = smooth(0.2, 0.05, (y - sil.hem) / m.k);
  let d = 0.0048 * ringNoise(a, 1.5, y * 6, seed);
  d += 0.0042 * ringNoise(a, 2.4, y * 15 + side * 2.4, seed + 4) * smooth(-0.02, 0.1, fromTop);
  d += 0.0065 * low * Math.sin(y * 105 / m.k + 2.2 * ringNoise(a, 1.1, 0, seed) + side * 2.5) * (0.45 + 0.55 * side);
  d -= 0.0055 * bell(fromTop - 0.35 * (1 - side) - 0.02, 0.02, 0.03) * smooth(0.4, 0.9, side);
  return d * amount * 1.3;
}

/**
 * The body of a garment. o adds: layer, rough, col, band ('rib' | 'flat' | null), bandCol, seed, folds, crease,
 * sewn: size of the armhole when it has one (1: from low under the arm to halfway the neck), open (function of y giving the half angle left open at the front), paint(v, y, a), puff,
 * under { from, angle }: worn under a jacket, so cloth above `from` and further round than `angle` is left out
 */
function shell(body, m, sil, o, far) {
  const { k } = m;
  const cols = far ? 10 : o.under ? 16 : 22; // little of an inner layer shows
  const H = sil.top - sil.hem;
  const band = 0.055 * k;
  let list;
  if (o.puff) {
    list = [];
    const n = Math.round(H / PUFF);
    for (let i = 0; i < n; i++) for (const f of far ? [0, 0.5] : [0, 0.27, 0.73]) list.push(((i + f) / n) * H);
    list.push(H);
  } else {
    list = o.band ? [0, band * 0.96, band * 1.02, band + 0.012, band + 0.026, band + 0.042, band + 0.06, band + 0.085] : [0, 0.012, 0.035, 0.06, 0.09, 0.12];
    const from = list[list.length - 1];
    const rest = far ? 4 : 10;
    for (let i = 1; i <= rest; i++) list.push(lerp(from, H, (i / rest) ** 0.94));
    if (far) list = list.filter((_, i) => i % 2 === 0 || i > 7);
  }
  // Turn the cloth in at the bottom and at the neck, so no edge is paper thin. A leg lifts the hem of a coat, and then you look up into it.
  const rows = [{ y: list[0] + (o.longHem ? 0.13 : 0.03), lift: -0.02, dark: 0.3 }, { y: list[0] + 0.001, lift: -0.006, dark: 0.6 }, ...list.map((y) => ({ y, lift: 0, dark: 1 })), { y: H + 0.002, lift: -0.006, dark: 0.75 }, { y: H - 0.02, lift: -0.012, dark: 0.35 }];
  const n = rows.length;
  const tile = TILE[o.layer] || 0.3;
  const uMax = Math.round((sil.half(m.waistY) * 2 + 0.25) * 2 / tile);
  const hole = []; // for every corner: how far it is inside the armhole
  const fine = o.sewn && !far; // enough rows to move one onto the seam
  const base = body.grid({
    rows: n - 1, cols, closed: !o.open,
    skip(i, j) { // under a jacket, or under the start of a sleeve
      if (o.under && rows[i].y > o.under.from && rows[i + 1].y < H - 0.03 * k && Math.min(j, cols - j - 1) / cols * 2 * PI > o.under.angle) return true;
      const c = i * (cols + 1) + j;
      return o.sewn && Math.max(hole[c], hole[c + 1], hole[c + cols + 1], hole[c + cols + 2]) < 0.9;
    },
    vert(i, j, v) {
      const r = rows[i];
      let y = sil.hem + r.y;
      const gap = o.open ? o.open(y) : 0;
      const a = o.open ? lerp(gap, 2 * PI - gap, j / cols) : (j / cols) * 2 * PI;
      const at = a > PI ? a - 2 * PI : a;
      if (fine) { // under the arm the cloth ends right on the seam
        const low = Math.abs(Math.abs(at) - PI / 2) < HOLE.wide ? seamBelow(m, at) : Infinity;
        if (y > low && sil.hem + rows[i - 1].y < low) y = low;
      }
      const inBand = o.band === 'rib' && r.y <= band * 1.01;
      let lift = r.lift + (o.extra || 0) + (far && o.open && Math.abs(at) < 1.3 ? 0.009 : 0); // straight between so few corners, so it needs room over the shirt
      let fold = 0;
      if (o.puff) {
        const f = (((y - sil.hem) / H) * Math.round(H / PUFF)) % 1;
        // The padding is stitched flat round the armhole, so the edge against the sleeve is a clean line.
        const pad = smooth(1.02, 1.5, inHole(m, y, at) / o.sewn) * (1 - 0.55 * smooth(0.7, 0.95, Math.abs(Math.sin(a))));
        fold = 0.021 * Math.sqrt(Math.max(0, Math.sin(clamp(f) * PI))) * pad - 0.004;
      } else if (!inBand) fold = drape(m, sil, y, at, o.seed, o.folds) * (r.dark < 1 ? 0.3 : 1) * (1 - 0.7 * smooth(m.shoulderY - 0.02, m.neckY, y));
      lift += fold;
      hole.push(inHole(m, y, at) / (o.sewn || 1));
      around(m, sil, y, a, lift, v);
      if (o.open && !far && (j === 0 || j === cols)) { v.z -= 0.012; v.x *= 0.96; } // the front edge turns in; in the light mesh half the front would go with it
      // Necklines dip at the front.
      v.y -= (o.scoop ?? 0.026) * k * smooth(m.shoulderY + 0.01, sil.top, y) * Math.max(0, Math.cos(a)) ** 1.5;
      v.y += o.lowBack ? -o.lowBack * smooth(sil.hem + 0.12, sil.hem, y) * Math.max(0, -Math.cos(a)) : 0;
      v.layer = inBand ? LAYER.rib : o.layer;
      v.rough = o.rough; v.fold = inBand ? 0.001 : o.crease;
      v.col = inBand && o.bandCol ? o.bandCol : o.col;
      v.shade = r.dark * (1 + clamp(fold * 34, -0.36, 0.14)) * (inBand ? 0.94 : 1);
      if (o.band && Math.abs(r.y - band * 1.02) < 0.003) v.shade *= 0.7;
      v.u = (j / cols) * uMax * (inBand ? tile / TILE[LAYER.rib] : 1); v.v = y / (inBand ? TILE[LAYER.rib] : tile);
      o.paint?.(v, y, at);
      spineWeights(v, m, y, v.x);
      if (o.longHem) thighShare(v, m, y, v.x, v.z);
    },
  });
  // Under the arm the edge below the sleeve goes in, so it never comes through, and an inner layer goes in with it.
  // After the normals are made: the light should not see it.
  if (!o.sewn && !o.under) return;
  hole.forEach((h, c) => {
    const { y, dark } = rows[Math.floor(c / (cols + 1))];
    if (dark < 1) return; // turned in, so its normals point the other way
    let deep;
    if (o.sewn) deep = smooth(1.02, 0.75, h) * smooth(0.4, -0.2, ((sil.hem + y - m.shoulderY) / k - HOLE.y) / HOLE.high);
    else if (!far) deep = smooth(1.15, 0.95, h) * smooth(0.9, 1.4, PI - Math.abs((c % (cols + 1)) / cols * 2 - 1) * PI); // not in front, where an open jacket shows it
    else { // the light mesh is coarse, so its layers need more room, except where you see them: in front and at the neck
      const at = PI - Math.abs((c % (cols + 1)) / cols * 2 - 1) * PI;
      deep = (at > 1.5 ? smooth(1.8, 1.3, h) : smooth(1.3, 0.8, h)) * smooth(0, 0.05, (H - y) / k);
      deep = Math.max(deep, smooth(0.7, 1.2, at) * smooth(0, 0.08, y - o.under.from) * smooth(0, 0.12, (H - y) / k)); // this far from the opening the jacket hides it
    }
    if (deep > 0) body.push(base + c, (fine ? -0.065 : -0.04) * deep);
  });
}

/** Coats that reach past the hip ride on the thighs when their owner sits down. */
function thighShare(v, m, y, x, z) {
  const k = smooth(m.hipY + 0.05, m.hipY - 0.1, y) * smooth(-0.06, 0.05, z) * 0.85;
  if (k <= 0) return;
  const side = clamp(0.5 + x / 0.12);
  if (side > 0 && side < 1) { bind(v, BONE.hips, 1 - k, BONE.thighL, k * side, BONE.thighR, k * (1 - side)); return; }
  const n = side ? 'L' : 'R'; const tail = Math.min(1 - k, tailShare(m, y, z));
  bind(v, BONE.hips, 1 - k - tail, BONE[`thigh${n}`], k, BONE[`tail${n}`], tail);
}

/** Where a sleeve is sewn on: the middle below the shoulder, half its height, and half its width as an angle round the body. */
const HOLE = { y: -0.0625, high: 0.1025, wide: 0.84 };
/** 1 on the seam of the sleeve, less inside it. */
const inHole = (m, y, a) => Math.hypot(((y - m.shoulderY) / m.k - HOLE.y) / HOLE.high, (Math.abs(a) - PI / 2) / HOLE.wide);

/** How low the seam is at this angle round the body. */
const seamBelow = (m, a) => m.shoulderY + (HOLE.y - HOLE.high * Math.sqrt(Math.max(0, 1 - ((Math.abs(a) - PI / 2) / HOLE.wide) ** 2))) * m.k;

/** A point on the finished cloth of the body, folds and neckline included. Gives back how deep the fold is there. */
function onBody(m, sil, o, y, a, lift, v) {
  const fold = o.puff ? 0 : drape(m, sil, y, a, o.seed, o.folds) * (1 - 0.7 * smooth(m.shoulderY - 0.02, m.neckY, y));
  around(m, sil, y, a, lift + fold + (o.extra || 0), v);
  v.y -= (o.scoop ?? 0.026) * m.k * smooth(m.shoulderY + 0.01, sil.top, y) * Math.max(0, Math.cos(a)) ** 1.5;
  return fold;
}

/**
 * Sleeves. on: the garment they are sewn to, sil: its shape. o: { from (metres down the arm where it starts to show), reach (share of the arm, 1 = wrist), wide, cuff ('rib' | 'flat' | null), layer, rough, col, cuffCol, seam, stack, crease, seed, puff, bound (colour of a band round the armhole) }
 */
function sleeves(body, m, sil, on, o, far) { for (const s of [1, -1]) sleeve(body, m, sil, on, o, s, far); }

function sleeve(body, m, sil, on, o, s, far) {
  const n = s > 0 ? 'L' : 'R';
  const { k } = m;
  const arm = m.upper + m.fore;
  const end = arm * o.reach;
  const cuff = o.cuff === 'rib' ? 0.055 * k : 0;
  const stackAt = end - cuff;
  const wide = o.wide * lerp(1, m.bulk, 0.7);
  // How far along the arm each ring sits.
  let list = [];
  for (const d of [-0.075, -0.03, 0, 0.03, 0.06]) if (m.upper + d < stackAt - 0.03) list.push(m.upper + d);
  if (stackAt > m.upper + 0.05) for (const d of STACK_RINGS) if (stackAt - d * k > m.upper + 0.08) list.push(stackAt - d * k);
  list = [...new Set(list.map((x) => +x.toFixed(4)))].sort((a, b) => a - b).filter((x) => x < stackAt - 0.012 && x >= (o.from ?? -1));
  if (far && list.length > 4) list = resample(list, 3); // a short sleeve has too few to choose from
  // The first rings are the cap: from where the sleeve is sewn to the body (0) to where it is a plain tube (1).
  // The very first one is tucked into the body, so there is no slit to look through.
  const cap = o.from ? [] : far ? [-1, 0, 0.4, 0.75, 1] : [-1, 0, 0.2, 0.4, 0.6, 0.8, 1, 1.5];
  const rows = [...cap.map((t) => ({ t, r: 1, dark: 1 })), ...list.map((d) => ({ d, r: 1, dark: 1 }))];
  if (cuff) rows.push({ d: stackAt - 0.004, r: 0.93, dark: 0.85 }, { d: stackAt + 0.003, r: 0, dark: 0.75, rib: 1 }, { d: (stackAt + end) / 2, r: 0, dark: 0.96, rib: 1 }, { d: end, r: 0, dark: 0.96, rib: 1 }, { d: end - 0.004, r: -0.12, dark: 0.55, rib: 1 }, { d: end - 0.03, r: -0.45, dark: 0.2, rib: 1 });
  else rows.push({ d: end, r: 1, dark: 1 }, { d: end - 0.002, r: 0.9, dark: 0.6 }, { d: end - 0.03, r: 0.36, dark: 0.16 }); // closes the opening round the wrist, or you see through the sleeve
  const cols = far ? 6 : 12;
  const radius = curve([[0.03, 0.0595], [0.075, 0.0655], [0.13, 0.066], [m.upper, 0.0605], [m.upper + 0.12, 0.057], [arm, 0.0535]]);
  const cx = Math.sin(ARM_REST);
  const cy = Math.cos(ARM_REST);
  const tile = TILE[o.layer];
  const uMax = Math.max(1, Math.round(0.4 * wide / tile));

  /** The sleeve as a plain tube round the arm. a: 0 front, quarter turn = outside of the arm. */
  const tube = (r, d, a, v) => {
    const out = Math.sin(a);
    const front = Math.cos(a);
    let R = radius(d) * wide * k;
    let fold = 0;
    let slide = 0;
    if (r.rib) R = lerp(0.0375, 0.0415, clamp((end - d) / cuff)) * k * (1 + r.r);
    else {
      R *= r.r;
      const amt = o.folds ?? 1;
      const elbow = (d - m.upper) / k;
      fold += 0.0035 * ringNoise(a, 1.2, d * 13, o.seed + s) + 0.003 * ringNoise(a, 2.2, d * 26 + out, o.seed + 9 * s);
      fold -= 0.006 * bell(elbow, 0, 0.012) * smooth(0, 0.8, front); // creases inside the elbow
      fold += 0.0045 * (bell(elbow, -0.03, 0.014) + bell(elbow, 0.032, 0.014)) * smooth(-0.1, 0.8, front);
      fold += 0.004 * bell(elbow, 0, 0.03) * smooth(0, 0.8, -front);
      if (o.reach > 0.75) { // cloth piles up above the cuff
        const near = (stackAt - d) / k;
        fold += o.stack * stackHeight(near) * (0.8 + 0.5 * ringNoise(a, 1.3, 2, o.seed + s));
        slide = 0.011 * k * ringNoise(a, 1.1, near * 9, o.seed + 5 * s) * bell(near, 0.06, 0.04); // no two rolls lie level
        R += 0.009 * o.stack * 160 * bell(near, 0.03, 0.045) * k * 0.7;
      }
      if (o.puff) fold = 0;
      fold *= 1.25 * amt;
    }
    R += fold;
    const along = d + slide;
    const slope = 0.014 * k * smooth(0.2, 0.07, d); // relaxed shoulders hang
    const flat = R * lerp(0.9, 1, smooth(0.08, 0.3, d));
    v.x = s * (m.shoulderX + cx * along + cy * out * flat);
    v.y = m.shoulderY - cy * along - slope + cx * out * flat;
    v.z = -0.01 + front * R * lerp(1.06, 1.12, smooth(0.12, 0.05, d));
    return fold;
  };

  /** The seam round the armhole, on the body. in_: 1 on the seam, less is further into the sleeve. */
  const armhole = (a, in_, lift, v) => {
    const r = in_ * on.sewn;
    return onBody(m, sil, on, m.shoulderY + (HOLE.y + HOLE.high * Math.sin(a) * r) * k, s * (PI / 2 - HOLE.wide * Math.cos(a) * r), lift, v);
  };
  const starts = (a) => lerp(0.175, 0.085, 0.5 + 0.5 * Math.sin(a)) * k; // the tube starts lower under the arm than on top

  const p0 = new THREE.Vector3(); const p1 = new THREE.Vector3(); const q = new THREE.Vector3();
  const base = body.grid({
    rows: rows.length - 1, cols, closed: true, flip: s > 0,
    vert(i, j, v) {
      const r = rows[i];
      const a = (j / cols) * 2 * PI;
      let { d } = r;
      let fold;
      if (r.t < 1) {
        // A smooth curve from the body, flat along its cloth, to the tube, flat along the arm.
        const t = Math.max(0, r.t);
        const low = 0.5 - 0.5 * Math.sin(a);
        const f0 = r.t < 0 ? armhole(a, 1.2, -0.03, p0) : armhole(a, 1, 0.002, p0);
        const y0 = p0.y;
        armhole(a, 0.8, 0.007, q);
        d = starts(a);
        const f1 = tube(r, d, a, p1);
        const l = Math.hypot(q.x - p0.x, q.y - p0.y, q.z - p0.z);
        const go = lerp(0.16, 0.03, low) * k;
        const t2 = t * t; const t3 = t2 * t;
        const h0 = 2 * t3 - 3 * t2 + 1; const h1 = (t3 - 2 * t2 + t) * go / l; const h2 = (t3 - t2) * lerp(0.13, 0.03, low) * k;
        for (const c of ['x', 'y', 'z']) v[c] = p0[c] * h0 + (q[c] - p0[c]) * h1 + p1[c] * (1 - h0) + (c === 'x' ? s * cx : c === 'y' ? -cy : 0) * h2;
        fold = lerp(f0, f1, t);
        capWeights(v, m, y0, p0.x, t, low ** 1.6, n);
        v.free = 0.85 * smooth(0, 0.5, low) * smooth(0, 0.3, t);
        d -= (r.t < 0 ? 0.235 : 0.2 * (1 - t)) * k;
      } else {
        if (r.t) d = lerp(starts(a), m.upper - 0.075, r.t - 1);
        fold = tube(r, d, a, v);
        v.free = 0.85 * smooth(0, 0.5, 0.5 - 0.5 * Math.sin(a)) * smooth(m.upper, 0.12, d);
        armWeights(v, m, d, n);
        if (r.t) { v.bone[3] = BONE[`pit${n}`]; v.w[3] = 0.05 * (1 - Math.sin(a)) ** 2 / 4; } // the last of the stretch under the arm
      }
      if (o.seam && r.t && Math.abs(r.t - 0.6) < 0.01) v.shade = 0.86;
      v.layer = r.rib ? LAYER.rib : o.layer; v.rough = o.rough; v.fold = r.rib ? 0 : o.crease;
      v.col = r.rib ? o.cuffCol || o.col : o.col;
      v.shade *= r.dark * (1 + clamp(fold * 34, -0.4, 0.14));
      v.u = (j / cols) * (r.rib ? 5 : uMax); v.v = d / (r.rib ? TILE[LAYER.rib] : tile);
    },
  });
  if (!cap.length) return;
  if (o.bound) body.grid({ // a band sewn round the armhole, over the edge where the padding and the sleeve meet
    rows: 2, cols: cols + 8, closed: true, flip: s > 0,
    vert(i, j, v) {
      const a = (j / (cols + 8)) * 2 * PI;
      armhole(a, [1.24, 1.03, 0.91][i], [-0.006, 0.005 + 0.0025 * Math.sin(a), -0.006][i], v);
      v.layer = on.layer; v.rough = on.rough; v.fold = 0; v.col = o.bound; v.shade = [0.8, 1, 0.75][i];
      v.u = (a / 2 / PI) * uMax; v.v = i * 0.03;
      spineWeights(v, m, v.y, v.x);
    },
  });
  // On the seam the sleeve takes its light like the body it lies on, so nobody sees where one starts. Under the arm the
  // cloth is folded away while the arm hangs, so its normals turn evenly from the ribs, over down, to the inside of the arm.
  const n0 = new THREE.Vector3(); const n1 = new THREE.Vector3();
  for (let j = 0; j <= cols; j++) {
    const a = (j / cols) * 2 * PI;
    const under = smooth(0.45, 0.85, 0.5 - 0.5 * Math.sin(a));
    armhole(a, 0.8, 0, p0); armhole(a, 1.2, 0, p1); n0.copy(p0).sub(p1);
    armhole(a - 0.3, 1, 0, p0); armhole(a + 0.3, 1, 0, p1);
    n0.cross(p1.sub(p0)).multiplyScalar(s).normalize();
    n1.set(s * cy * Math.sin(a), cx * Math.sin(a), Math.cos(a));
    cap.forEach((at, i) => {
      const t = Math.max(0, at);
      if (t > 1 || (t && !under)) return;
      q.copy(n0).multiplyScalar((1 - t) ** 2).addScaledVector(n1, t * t); q.y -= 2 * t * (1 - t);
      body.normal(base + i * (cols + 1) + j, q.normalize(), t ? under : 1);
    });
  }
}

/**
 * Along the cap of the sleeve, from the seam (t = 0) to the tube (1). On top the cloth goes over all three bones of the
 * shoulder, so it bends in a wide arc; under the arm it is one stretch from the body to the arm.
 */
function capWeights(v, m, y, x, t, low, n) {
  spineWeights(v, m, y, x);
  const on = Object.entries(TOP).map(([b, f]) => [BONE[b + n], f(t) * (1 - low)]);
  on[2][1] += 0.88 * t * low;
  const own = 1 - on.reduce((sum, e) => sum + e[1], 0);
  for (let i = 0; i < 4; i++) on.push([v.bone[i], v.w[i] * own]);
  on.sort((p, q) => q[1] - p[1]);
  bind(v, ...on.slice(0, 4).flat());
}
const TOP = { shoulder: (t) => Math.max(0, 1 - Math.abs(3 * t - 1)), shoulder2: (t) => Math.max(0, 1 - Math.abs(3 * t - 2)), shoulder3: (t) => Math.max(0, 3 * t - 2) };

/** Shoulder to arm to elbow to forearm, along the sleeve. The twist of the arm comes in slowly. */
function armWeights(v, m, d, n) {
  const { k } = m;
  const e = (d - m.upper) / k;
  const t = smooth(0.08 * k, m.upper - 0.05 * k, d);
  const a = smooth(-0.075, -0.005, e);
  const b = smooth(0.005, 0.075, e);
  bind(v, BONE[`shoulder3${n}`], (1 - t) * (1 - a), BONE[`arm${n}`], t * (1 - a), BONE[`elbow${n}`], a * (1 - b), BONE[`fore${n}`], b);
}

/** A ribbed band round the neck. */
function collar(body, m, sil, o, far) {
  const cols = far ? 8 : 16;
  const h = o.h || 0.02;
  const rows = [[-0.004, 0.0015, 0.7], [h * 0.4, 0.0045, 1], [h, 0.001, 0.95], [h * 0.7, -0.0045, 0.5], [-0.01, -0.007, 0.3]];
  body.grid({
    rows: rows.length - 1, cols, closed: true,
    vert(i, j, v) {
      const a = (j / cols) * 2 * PI;
      const [up, out, dark] = rows[i];
      around(m, sil, sil.top, a, out - up * 0.42, v);
      v.y += up - (o.scoop ?? 0.026) * m.k * Math.max(0, Math.cos(a)) ** 1.5;
      v.layer = LAYER.rib; v.rough = 0.9; v.col = o.col; v.shade = dark; v.u = (j / cols) * 9; v.v = up / 0.05;
      bind(v, BONE.chest, 0.75, BONE.neck, 0.25);
    },
  });
}

/** The hood, down: a thick rim round the neck that slumps into a pouch on the back. o.over: how much further out, over a padded vest. */
function hood(body, m, o, far) {
  const cols = far ? 8 : 26;
  const { k } = m;
  // One slice from the neck, over the rim, to where it lies on the back. For the front and for the back.
  //             outwards, up
  const front = [[0.006, -0.02], [0.004, 0.0], [0.01, 0.017], [0.022, 0.024], [0.034, 0.016], [0.041, 0], [0.041, -0.018], [0.036, -0.032], [0.026, -0.04]];
  const back = [[0.004, -0.03], [0.012, 0.006], [0.028, 0.03], [0.05, 0.034], [0.072, 0.016], [0.085, -0.022], [0.084, -0.078], [0.066, -0.13], [0.03, -0.15]];
  const rows = front.length - 1;
  body.grid({
    rows, cols, flip: true,
    vert(i, j, v) {
      const t = (j / cols) * 2 - 1; // -1 and 1 meet at the throat, 0 is the back
      const a = PI + t * (PI - 0.16);
      const b = smooth(-0.5, 0.95, -Math.cos(a));
      const open = smooth(0.86, 1, Math.abs(t));
      // Two soft folds fan out from the middle of the back, and the pouch hangs lowest there.
      const low = smooth(3, 7, i);
      const fan = Math.cos(t * 9 + 0.7 * Math.sin(o.seed)) * bell(i, 5, 1.8);
      const sag = 0.0055 * fan * b + 0.003 * noise(t * 2.6, i * 0.7, o.seed);
      const outw = lerp(front[i][0], back[i][0], b) * k + sag + (o.over || 0) * b * smooth(1, 4, i) * (i < rows ? 1 : 0.3);
      const up = lerp(front[i][1], back[i][1], b) * k - 0.022 * k * low * bell(t, 0, 0.3);
      const rx = 0.0605 * k + outw * lerp(1, 0.94, b);
      const rz = 0.056 * k + outw;
      v.x = Math.sin(a) * rx * (1 + 0.1 * b * smooth(3, 6, i) * (1 - Math.abs(t)));
      v.z = -0.02 + Math.cos(a) * rz + 0.004;
      v.y = m.neckY + 0.012 + up - 0.034 * k * Math.max(0, Math.cos(a)) ** 1.4 - open * 0.012;
      const inside = i < 2;
      v.layer = o.layer; v.rough = o.rough; v.fold = o.crease; v.col = inside ? o.lining || o.col : o.col;
      v.shade = [0.35, 0.55, 0.9, 1.04, 1, 0.98, 0.95, 0.85, 0.6][i] * (1 + clamp(sag * 30, -0.22, 0.1));
      v.u = (j / cols) * 9; v.v = (outw + Math.abs(up)) / TILE[o.layer];
      bind(v, BONE.chest, lerp(0.62, 0.96, smooth(2, 6, i)), BONE.neck, lerp(0.38, 0.04, smooth(2, 6, i)));
    },
  });
}

/** Thin round cord through a list of points. */
export function cord(body, points, r, cols, paint) {
  body.grid({
    rows: points.length - 1, cols, closed: true,
    vert(i, j, v) {
      const p = points[i];
      const q = points[Math.min(points.length - 1, i + 1)];
      const o = points[Math.max(0, i - 1)];
      let tx = q[0] - o[0]; let ty = q[1] - o[1]; let tz = q[2] - o[2];
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l; ty /= l; tz /= l;
      // Any two directions across the cord.
      let ax = Math.abs(ty) < 0.9 ? -tz : 0; let ay = Math.abs(ty) < 0.9 ? 0 : tz; let az = Math.abs(ty) < 0.9 ? tx : -ty;
      const m = Math.hypot(ax, ay, az) || 1;
      ax /= m; ay /= m; az /= m;
      const bx = ty * az - tz * ay; const by = tz * ax - tx * az; const bz = tx * ay - ty * ax;
      const a = (j / cols) * 2 * PI;
      const w = p[3] ?? 1;
      const c = Math.cos(a) * r * w; const s = Math.sin(a) * r * w;
      v.x = p[0] + ax * c + bx * s; v.y = p[1] + ay * c + by * s; v.z = p[2] + az * c + bz * s;
      paint(v, i, j);
    },
  });
}

/** A flat piece lying on the front of a garment: pocket, placket, lapel. corners(u, w) gives [angle or x, y]. */
function patch(body, m, sil, o, { rows, cols, at, lift, col, shade, crease = 0.002 }) {
  body.grid({
    rows: rows + 2, cols: cols + 2,
    vert(i, j, v) {
      const rim = i === 0 || j === 0 || i === rows + 2 || j === cols + 2;
      const u = clamp((j - 1) / cols);
      const w = clamp((i - 1) / rows);
      const [x, y] = at(u, w);
      const half = sil.half(y);
      const a = Math.sign(x) * Math.asin(clamp(Math.abs(x) / half) ** (BOXY / 2));
      const fold = o.puff ? 0 : drape(m, sil, y, a, o.seed, o.folds);
      around(m, sil, y, a, (rim ? -0.001 : lift(u, w)) + fold + (o.extra || 0), v);
      v.y -= (o.scoop ?? 0.026) * m.k * smooth(m.shoulderY + 0.01, sil.top, y) * Math.max(0, Math.cos(a)) ** 1.5;
      v.layer = o.layer; v.rough = 0.9; v.fold = crease; v.col = col || o.col;
      v.shade = (rim ? 0.5 : 1) * (shade ? shade(u, w) : 1);
      const t = TILE[v.layer] || 0.3;
      v.u = x / t; v.v = y / t;
      spineWeights(v, m, y, v.x);
      if (o.longHem) thighShare(v, m, y, v.x, v.z);
    },
  });
}

function hoodieDetails(body, m, sil, o, far) {
  hood(body, m, o, far);
  if (far) return;
  const y0 = sil.hem + 0.052 * m.k;
  const y1 = y0 + 0.165 * m.k;
  patch(body, m, sil, o, { // kangaroo pocket, slanted at the hands
    rows: 4, cols: 6,
    at: (u, w) => [lerp(-1, 1, u) * lerp(0.142, 0.092, smooth(0.25, 1, w)) * m.k, lerp(y0, y1, w)],
    lift: (u, w) => 0.007 + 0.006 * Math.sin(w * PI) * Math.sin(u * PI),
    shade: (u, w) => 1 - 0.35 * smooth(0.12, 0, Math.min(u, 1 - u)) * smooth(0.2, 0.4, w),
  });
  for (const s of [1, -1]) { // drawstrings with a knot at the end
    const len = s > 0 ? 0.17 : 0.145;
    const pts = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const y = m.neckY - 0.028 - t * len;
      const p = {};
      around(m, sil, y, s * 0.1, 0.011 + 0.018 * (1 - t) ** 2 + 0.002 * Math.sin(t * 5), p);
      pts.push([s * (0.026 + 0.012 * t), y, p.z, i === 5 ? 1.7 : 1]);
    }
    cord(body, pts, 0.0034, 4, (v) => { v.layer = 0; v.rough = 0.8; v.col = o.cord; bind(v, BONE.chest, 1); });
  }
}

/** Turned-down collar with two points, for overshirts, and long lapels, for blazers. */
function lapels(body, m, sil, o, far) {
  const { k } = m;
  const top = m.neckY - 0.004;
  const low = o.lapelTo;
  for (const s of [1, -1]) {
    patch(body, m, sil, { ...o, folds: 0.2 }, {
      rows: far ? 3 : 7, cols: 2,
      at(u, w) {
        const y = lerp(low, m.shoulderY + 0.03 * k, w);
        const edge = Math.sin(o.open(y)) * sil.half(y) * 0.98 + 0.022 * k * smooth(0.4, 0, w); // the tip lies on the jacket, not over the gap
        const wide = o.lapelWide * k * (smooth(0, 0.62, w) * (w > 0.74 ? 0.8 : 1));
        return [s * lerp(edge + 0.002, edge + wide + 0.003, s > 0 ? u : 1 - u), y - (w > 0.7 && (s > 0 ? u > 0.9 : u < 0.1) ? 0.004 : 0)];
      },
      lift: (u) => 0.007 + 0.003 * (s > 0 ? 1 - u : u),
      col: dim(o.col, 1.08), crease: 0,
    });
  }
  const cols = far ? 8 : 18;
  body.grid({ // the collar stands at the back of the neck and folds over
    rows: 5, cols, flip: true,
    vert(i, j, v) {
      const t = (j / cols) * 2 - 1;
      const a = PI + t * (PI - 0.62);
      const c = [[0.002, -0.02], [0.004, 0.014], [0.01, 0.026], [0.018, 0.018], [0.026, -0.006], [0.028, -0.022]][i];
      const f = Math.max(0, Math.cos(a));
      const r = 0.062 * k + c[0] + f * 0.006;
      v.x = Math.sin(a) * r * 1.02; v.z = -0.018 + Math.cos(a) * r * 0.98 + f * 0.012;
      v.y = top + 0.006 + c[1] - 0.05 * k * f ** 1.3;
      v.layer = o.layer; v.rough = o.rough; v.col = dim(o.col, 1.08); v.shade = [0.35, 0.6, 1, 1.05, 1, 0.75][i];
      v.u = (j / cols) * 8; v.v = i * 0.3;
      bind(v, BONE.chest, 0.8, BONE.neck, 0.2);
    },
  });
}

/** The plain layer you see in the gap of an open jacket, or below a cropped one. */
function innerTee(body, m, o, far) {
  const sil = silhouette(m, { hem: o.hem ?? m.hipY + 0.03 * m.k, ease: o.ease ?? 0.012, hemIn: o.hemIn, tuck: true, bust: o.bust });
  shell(body, m, sil, { under: o.under, layer: LAYER.jersey, rough: 0.9, col: o.col, seed: o.seed + 3, folds: 0.6, crease: 0.003, paint: o.paint, scoop: o.scoop }, far);
  collar(body, m, sil, { col: o.col, h: 0.016, scoop: o.scoop }, far);
  return sil;
}

/** A graphic on the chest or the back, straight on. */
const graphic = (m, layer, { size, y, back = false }) => (v, py, a) => {
  if (v.layer === LAYER.rib) return;
  const side = back ? -1 : 1;
  v.layer = layer;
  v.u = 0.5 + (side * v.x) / size;
  v.v = 0.5 + (py - y) / size + (Math.cos(a) * side < 0 ? 3 : 0); // the far side lies off the picture
};

export function buildTop(body, m, look, far) {
  const t = look.top;
  const { k } = m;
  const base = { seed: look.fold, bust: look.body.bust * k, rough: 0.92 };
  const drop = 0.052; // the shoulder seam sits down the arm
  const hipHem = m.hipY - 0.012 * k;
  switch (t.kind) {
    case 'hoodie': {
      const o = { ...base, sewn: 1, layer: LAYER.jersey, col: t.col, band: 'rib', bandCol: dim(t.col, 0.93), folds: 1.15, crease: 0.0036, cord: t.cord, lining: dim(t.col, 0.8), seam: drop };
      const sil = silhouette(m, { hem: hipHem, ease: 0.04, hemIn: 0.024, bust: base.bust });
      if (t.graphic) o.paint = graphic(m, t.graphic, { size: 0.27 * k, y: m.shoulderY - 0.17 * k, back: t.graphicBack });
      shell(body, m, sil, o, far);
      sleeves(body, m, sil, o, { ...o, reach: 1.035, wide: 1.12, cuff: 'rib', cuffCol: o.bandCol, stack: 0.0068 }, far);
      hoodieDetails(body, m, sil, o, far);
      return { sil, o };
    }
    case 'crew': {
      const o = { ...base, sewn: 1, layer: LAYER.jersey, col: t.col, band: 'rib', bandCol: dim(t.col, 0.94), folds: 1.1, crease: 0.004, seam: drop };
      const sil = silhouette(m, { hem: hipHem + 0.02 * k, ease: 0.036, hemIn: 0.02, bust: base.bust });
      if (t.graphic) o.paint = graphic(m, t.graphic, { size: 0.24 * k, y: m.shoulderY - 0.16 * k });
      shell(body, m, sil, o, far);
      collar(body, m, sil, { col: o.bandCol, h: 0.024 }, far);
      sleeves(body, m, sil, o, { ...o, reach: 1.03, wide: 1.1, cuff: 'rib', cuffCol: o.bandCol, stack: 0.0065 }, far);
      return { sil, o };
    }
    case 'tee': {
      const o = { ...base, sewn: 1, layer: LAYER.jersey, col: t.col, folds: 1.15, crease: 0.0036, seam: drop };
      const sil = silhouette(m, { hem: hipHem - 0.035 * k, ease: 0.036, bust: base.bust });
      o.paint = graphic(m, t.graphic, { size: 0.3 * k, y: m.shoulderY - 0.19 * k });
      shell(body, m, sil, o, far);
      collar(body, m, sil, { col: dim(t.col, 0.92), h: 0.02 }, far);
      sleeves(body, m, sil, o, { ...o, reach: 0.5, wide: 1.2, cuff: null, stack: 0 }, far);
      const inner = { ...base, layer: LAYER.jersey, col: t.under, crease: 0.004, folds: 1 };
      sleeves(body, m, sil, o, { ...inner, from: (m.upper + m.fore) * 0.5 - 0.07, reach: 1.06, wide: 0.78, cuff: null, stack: 0.005, layer: t.stripe ? LAYER.stripe : LAYER.jersey }, far);
      return { sil, o };
    }
    case 'cardigan': {
      const o = { ...base, sewn: 1, layer: LAYER.knit, col: t.col, band: 'rib', bandCol: dim(t.col, 0.9), folds: 0.75, crease: 0.0035, seam: drop, extra: 0.004, scoop: 0.026 };
      const sil = silhouette(m, { hem: m.waistY - 0.005 * k, ease: 0.026, hemIn: 0.01, bust: base.bust });
      const deep = m.shoulderY - 0.17 * k;
      o.open = (y) => 0.07 + 0.62 * smooth(deep, m.neckY, y);
      innerTee(body, m, { ...base, col: t.under, hem: m.hipY + 0.108 * k, ease: 0.008, hemIn: 0.042, under: { from: 0.05, angle: 0.95 } }, far);
      shell(body, m, sil, o, far);
      sleeves(body, m, sil, o, { ...o, reach: 1.05, wide: 1.06, cuff: 'rib', cuffCol: o.bandCol, stack: 0.006 }, far);
      if (!far) buttons(body, m, sil, o, t.button, [0.025, 0.075, 0.125, 0.175].map((d) => sil.hem + d * k), 0.012);
      return { sil, o };
    }
    case 'vest': {
      const o = { ...base, sewn: 0.9, layer: LAYER.nylon, rough: 0.42, col: t.col, puff: true, folds: 0, crease: 0.0035, extra: 0.006, scoop: 0.012 };
      const inner = { ...base, layer: LAYER.jersey, col: t.under, crease: 0.005, folds: 0.4, seam: 0, band: 'rib', bandCol: dim(t.under, 0.93), cord: t.cord, lining: dim(t.under, 0.8) };
      const innerSil = silhouette(m, { hem: hipHem, ease: 0.016, hemIn: -0.008, bust: base.bust });
      shell(body, m, innerSil, { ...inner, under: { from: 0.12 * k, angle: 0.5 } }, far);
      if (t.hood) hood(body, m, { ...inner, over: 0.03 * k }, far); else collar(body, m, innerSil, { col: inner.bandCol, h: 0.028 }, far);
      const sil = silhouette(m, { hem: m.hipY + 0.045 * k, ease: 0.034, bust: base.bust });
      o.open = () => 0.17;
      shell(body, m, sil, o, far);
      sleeves(body, m, sil, o, { ...inner, folds: 1, reach: 1.035, wide: 1.06, cuff: 'rib', cuffCol: inner.bandCol, stack: 0.0065, bound: dim(t.col, 0.94) }, far);
      return { sil, o };
    }
    case 'blazer': {
      const o = { ...base, sewn: 1, layer: LAYER.woven, rough: 0.86, col: t.col, folds: 0.55, crease: 0.0034, longHem: true, extra: 0.006, scoop: 0.03, lapelWide: 0.066, lapelTo: m.waistY + 0.07 * k };
      const sil = silhouette(m, { hem: m.hipY - 0.155 * k, ease: 0.04, bust: base.bust });
      o.open = (y) => 0.2 + 0.36 * smooth(o.lapelTo, m.neckY, y) + 0.12 * smooth(m.hipY + 0.05, m.hipY - 0.15, y);
      if (t.hood) {
        const inner = { ...base, layer: LAYER.jersey, col: t.under, crease: 0.005, folds: 0.9, band: 'rib', bandCol: dim(t.under, 0.93), cord: t.cord, lining: dim(t.under, 0.8) };
        const innerSil = silhouette(m, { hem: hipHem + 0.01, ease: 0.016, hemIn: 0.01, bust: base.bust });
        shell(body, m, innerSil, { ...inner, under: { from: -1, angle: 1.2 } }, far);
        hood(body, m, inner, far);
      } else innerTee(body, m, { ...base, col: t.under, hem: m.hipY, ease: 0.012, under: { from: -1, angle: 1.2 } }, far);
      shell(body, m, sil, o, far);
      sleeves(body, m, sil, o, { ...o, reach: 1.03, wide: 1.13, cuff: null, stack: 0.0035, folds: 0.8, seam: 0.012 }, far);
      lapels(body, m, sil, o, far);
      if (!far) flaps(body, m, sil, o);
      return { sil, o };
    }
    default: { // overshirt
      const o = { ...base, sewn: 1, layer: t.denim ? LAYER.denim : LAYER.woven, rough: 0.9, col: t.col, folds: 0.95, crease: 0.004, extra: 0.005, scoop: 0.03, lapelWide: 0.05, lapelTo: m.shoulderY - 0.07 * k, longHem: true, lowBack: 0.02, seam: drop };
      const sil = silhouette(m, { hem: hipHem - 0.05 * k, ease: 0.036, bust: base.bust });
      o.open = (y) => 0.3 + 0.3 * smooth(m.shoulderY - 0.1, m.neckY, y) + 0.1 * smooth(m.waistY, m.hipY - 0.06, y);
      innerTee(body, m, { ...base, col: t.under, hem: m.hipY - 0.015 * k, ease: 0.014, under: { from: 0.05, angle: 1.2 }, paint: t.graphic && graphic(m, t.graphic, { size: 0.24 * k, y: m.shoulderY - 0.17 * k }) }, far);
      shell(body, m, sil, o, far);
      sleeves(body, m, sil, o, { ...o, reach: 1.02, wide: 1.08, cuff: null, stack: 0.005 }, far);
      lapels(body, m, sil, o, far);
      if (!far) chestPockets(body, m, sil, o);
      return { sil, o };
    }
  }
}

function buttons(body, m, sil, o, col, heights, off) {
  for (const y of heights) {
    const p = {};
    around(m, sil, y, o.open(y) + off / sil.half(y) + 0.03, 0.009, p);
    body.grid({
      rows: 2, cols: 7, closed: true,
      vert(i, j, v) {
        const a = (j / 7) * 2 * PI;
        const r = [0.0075, 0.0062, 0][i];
        v.x = p.x + Math.cos(a) * r; v.y = p.y + Math.sin(a) * r; v.z = p.z + [0, 0.003, 0.0028][i];
        v.layer = 0; v.rough = 0.35; v.col = col;
        spineWeights(v, m, y, v.x);
      },
    });
  }
}

function flaps(body, m, sil, o) {
  for (const s of [1, -1]) patch(body, m, sil, o, {
    rows: 1, cols: 2, at: (u, w) => [s * lerp(0.085, 0.165, s > 0 ? u : 1 - u) * m.k, m.hipY + lerp(-0.005, 0.045, w) * m.k], lift: () => 0.007, col: dim(o.col, 0.94), crease: 0,
  });
}

function chestPockets(body, m, sil, o) {
  for (const s of [1, -1]) {
    const at = (y0, y1) => (u, w) => [s * lerp(0.078, 0.158, s > 0 ? u : 1 - u) * m.k, m.shoulderY + lerp(y0, y1, w) * m.k - (w < 0.1 && u > 0.2 && u < 0.8 ? 0.008 : 0)];
    patch(body, m, sil, o, { rows: 2, cols: 2, at: at(-0.2, -0.105), lift: () => 0.005, crease: 0.001 });
    patch(body, m, sil, o, { rows: 1, cols: 2, at: at(-0.128, -0.098), lift: () => 0.0085, col: dim(o.col, 0.93), crease: 0 });
  }
}
