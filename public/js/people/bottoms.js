// Baggy trousers and skirts. Each leg is one tube from the waist to the shoe. Above the crotch its inner
// half is pressed flat on the middle line, so the two legs close into one pair of trousers.
import { BONE } from './frame.js';
import { LAYER, TILE } from './layers.js';
import { bell, clamp, curve, lerp, resample, ringNoise, smooth } from './util.js';
import { bind, dim, mix, rgb } from './mesh.js';

const PI = Math.PI;

// The extra length of a trouser leg piles up on the shoe in two rolls. As with the sleeves, every bend has
// its own ring of vertices.
//             height above the hem, how far it stands out
const STACK = [[0, 0.35], [0.016, 0.8], [0.034, 0.7], [0.05, -0.85], [0.066, 0.7], [0.086, 0.55], [0.104, -0.5], [0.15, 0]];
const stackOut = curve(STACK);

export function buildBottom(body, m, look, far) {
  if (look.bottom.kind === 'skirt') skirt(body, m, look, far);
  else for (const s of [1, -1]) leg(body, m, look, s, far);
}

/** Hips to thigh to knee to shin, shared by legs and skirts. y in the rest pose. */
function legShares(m, y) {
  const { k } = m;
  const a = smooth(m.hipY + 0.085 * k, m.hipY - 0.005, y);
  const b = smooth(m.hipY + 0.005, m.hipY - 0.1 * k, y);
  const c = smooth(m.kneeY + 0.085 * k, m.kneeY + 0.008, y);
  const d = smooth(m.kneeY - 0.008, m.kneeY - 0.085 * k, y);
  return [1 - a, a * (1 - b), b * (1 - c), c * (1 - d), d];
}

function leg(body, m, look, s, far) {
  const t = look.bottom;
  const n = s > 0 ? 'L' : 'R';
  const { k } = m;
  const w = m.bulk * k;
  const crotch = m.hipY - 0.062 * k;
  const waist = m.hipY + 0.135 * k;
  const floor = 0.014;
  const L = crotch - floor;
  // Radius across and front to back, from hem to crotch.
  const wide = t.wide;
  const rx = curve([[0, t.hem * k], [0.12, t.hem * 0.985 * k], [0.32, lerp(t.hem, t.knee, 0.55) * k], [0.5, t.knee * k], [0.72, 0.085 * w * wide], [0.92, 0.09 * w * wide], [1, 0.094 * w * wide]]);
  const rz = curve([[0, t.hem * 1.12 * k], [0.12, t.hem * 1.1 * k], [0.32, lerp(t.hem * 1.06, t.knee, 0.5) * k], [0.5, t.knee * 1.02 * k], [0.72, 0.091 * w * wide], [0.92, 0.103 * w * wide], [1, 0.11 * w * wide]]);
  const shiftZ = curve([[0, 0.022], [0.2, 0.004], [0.5, 0.006], [0.8, 0], [1, -0.004]]);
  // The half of the pelvis.
  const pw = curve([[crotch, 0.178 * w], [m.hipY, 0.176 * w], [m.hipY + 0.06 * k, 0.16 * w], [waist, 0.138 * w]]);
  const pf = curve([[crotch, 0.096 * w], [m.hipY, 0.101 * w], [m.hipY + 0.06 * k, 0.098 * w], [waist, 0.09 * w]]);
  const pb = curve([[crotch, 0.116 * w], [m.hipY - 0.02, 0.124 * w], [m.hipY + 0.05 * k, 0.108 * w], [waist, 0.088 * w]]);

  let list = [...STACK.slice(0, -1).map(([h]) => floor + h * k), ...[0.22, 0.33, 0.41, 0.455, 0.49, 0.525, 0.565, 0.65, 0.77, 0.9].map((f) => floor + f * L)];
  list.push(crotch, m.hipY - 0.03 * k, m.hipY + 0.01 * k);
  // The waist only shows under a short top.
  const bare = look.top.kind === 'cardigan';
  if (bare) list.push(m.hipY + 0.055 * k, m.hipY + 0.095 * k, m.hipY + 0.1 * k, waist); else list.push(m.hipY + 0.06 * k);
  const last = list[list.length - 1];
  if (far) list = resample(list, 9);
  const rows = [{ y: floor + 0.05, r: 0.5, dark: 0.16 }, { y: floor + 0.004, r: 0.95, dark: 0.55 }, ...list.map((y) => ({ y, r: 1, dark: 1 })), { y: last - 0.012, r: 0.93, dark: 0.4 }];
  const cols = far ? 6 : 14;
  const tile = TILE[t.layer];
  const around = Math.round(0.6 * wide / tile);
  const top = rows.length - 1;
  body.grid({
    rows: top, cols, closed: true, flip: s < 0,
    skip: (i, j) => rows[i].y > crotch && i > 3 && j >= cols / 2,
    seam: (i, j) => rows[i].y > crotch - 0.004 && i > 3 && (j === 0 || j === cols || j === cols / 2),
    vert(i, j, v) {
      const r = rows[i];
      const { y } = r;
      const a = (j / cols) * 2 * PI; // 0 front, quarter turn = outside
      const f = clamp((y - floor) / L);
      const out = Math.sin(a);
      const front = Math.cos(a);
      // Cloth folds. Knee: creases at the back, slack at the front. Shoe: the extra length stacks up.
      const seed = look.fold + s * 7;
      const knee = (y - m.kneeY) / k;
      const low = (y - floor) / k;
      let fold = 0.0045 * ringNoise(a, 1.1, y * 5, seed) + 0.0035 * ringNoise(a, 2, y * 17 + out * 1.5, seed);
      fold -= 0.007 * bell(knee, 0.004, 0.014) * smooth(0.1, 0.9, -front);
      fold += 0.0055 * (bell(knee, 0.036, 0.016) + bell(knee, -0.03, 0.016)) * smooth(-0.1, 0.8, -front);
      fold += 0.005 * bell(knee, 0.02, 0.05) * smooth(0.2, 0.9, front);
      const pile = smooth(0.2, 0.05, low);
      fold += t.stack * stackOut(low) * (0.75 + 0.25 * front + 0.4 * ringNoise(a, 1.2, 3, seed));
      fold += t.stack * 0.9 * pile * bell(low, 0.07, 0.06);
      // Drag lines that run from the crotch down over the thigh.
      fold += 0.004 * smooth(0.6, 0.95, f) * Math.sin(a * 5 + y * 40) * smooth(-0.2, 0.6, front) * (1 - smooth(m.hipY - 0.03, m.hipY + 0.05, y));
      if (t.pleat && front > 0) fold += 0.006 * smooth(0.45, 0.95, f) * (bell(a, 0.32, 0.12) + bell(a, 0.75, 0.12) - bell(a, 0.53, 0.09));
      fold *= r.dark < 1 ? 0.6 : 1.25;
      fold *= 1 - smooth(crotch - 0.03 * k, crotch, y) * smooth(0.45, 0.1, Math.abs(out)); // both halves meet on the middle line

      const ax = rx(f) * r.r + fold;
      const az = rz(f) * r.r + fold;
      const roundness = 0.9;
      let x = m.hipX * lerp(1.04, 1, f) + Math.sign(out) * Math.abs(out) ** roundness * ax;
      let z = shiftZ(f) + Math.sign(front) * Math.abs(front) ** roundness * az;
      // The hem rides up on the shoe at the front and drops at the heel.
      let yy = y + (1 - smooth(0, 0.16, f)) * (0.034 * smooth(-0.2, 1, front) + 0.004);
      yy += 0.013 * k * ringNoise(a, 1.1, low * 8, seed) * bell(low, 0.07, 0.045); // no two rolls lie level
      const h = smooth(crotch - 0.08 * k, crotch - 0.002, y);
      if (h > 0) {
        const g = r.dark < 1 ? 0.95 : 1;
        const px = out > 0 ? Math.abs(out) ** 0.82 * (pw(y) * g + fold * 0.6) : 0;
        const pz = Math.sign(front) * Math.abs(front) ** 0.82 * ((front > 0 ? pf(y) : pb(y)) * g + fold * 0.5);
        x = lerp(x, px, h);
        z = lerp(z, pz, h);
        if (out < 0) yy += 0.012 * h * (1 - h) * 4 * -out;
      }
      v.x = s * Math.max(x, y > crotch ? 0 : 0.0022 * (1 - h)); v.y = yy; v.z = z;

      v.layer = t.layer; v.rough = t.rough; v.fold = t.crease;
      v.u = (j / cols) * around; v.v = y / tile;
      let shade = r.dark * (1 + clamp(fold * 28, -0.34, 0.14));
      const inner = smooth(0.3, -0.8, out) * smooth(m.kneeY - 0.1, crotch - 0.08 * k, y);
      shade *= 1 - 0.3 * inner * (1 - 0.8 * h); // fades out where the legs join, or the seat shows a pale triangle
      shade *= 1 - 0.16 * h * smooth(0.3, 0.02, Math.abs(out)); // the seam down the middle
      v.col = t.col;
      if (t.wash) { // worn pale on the thigh, the knee and the seat
        const worn = 0.75 * smooth(0.35, 1, front) * smooth(0.3, 0.55, f) * (1 - smooth(m.hipY - 0.03, m.hipY + 0.06, y)) + 0.45 * smooth(0.5, 1, -front) * bell(y, m.hipY - 0.03, 0.09);
        v.col = mix(t.col, t.wash, clamp(worn + 0.35 * bell(f, 0.02, 0.03)));
      }
      if (!far && t.seam && Math.abs(out) > 0.97) shade *= 0.8;
      if (y > m.hipY + 0.096 * k) shade *= 0.88; // waistband
      v.shade = shade;

      const q = legShares(m, y);
      const hem = 0.3 * smooth(m.ankleY + 0.02, 0.02, y);
      if (q[3] + q[4] > 0) bind(v, BONE[`thigh${n}`], q[1] + q[2], BONE[`knee${n}`], q[3], BONE[`shin${n}`], q[4] * (1 - hem), BONE[`foot${n}`], q[4] * hem);
      else {
        // On the middle line both hips pull equally, or the two halves drift apart at the fly.
        const c = 0.5 * h * smooth(0.055 * k, 0.004, Math.abs(v.x));
        const hip = q[1] + q[2] * 2 * c;
        bind(v, BONE.hips, q[0], BONE[`hip${n}`], hip * (1 - c), BONE[`hip${s > 0 ? 'R' : 'L'}`], hip * c, BONE[`thigh${n}`], q[2] * (1 - 2 * c));
      }
    },
  });
  if (far) return;
  if (t.kind === 'cargo') cargoPocket(body, m, look, s, { rx, rz, L, floor });
  if (s > 0 && bare) belt(body, m, t, { waist, pw, pf, pb });
  // Stiff patches lift off a bent hip, so only the player, who never sits, has them.
  if (look.role === 'player') backPocket(body, m, t, s, { pw, pb });
}

/** A buttoned pocket on the outside of the thigh. */
function cargoPocket(body, m, look, s, { rx, rz, L, floor }) {
  const t = look.bottom;
  const n = s > 0 ? 'L' : 'R';
  const mid = m.kneeY + 0.13 * m.k;
  const box = (y0, y1, lift, col) => body.grid({
    rows: 4, cols: 6, flip: s < 0,
    vert(i, j, v) {
      const rim = i === 0 || i === 4 || j === 0 || j === 6;
      const a = lerp(0.92, 2.15, clamp((j - 1) / 4));
      const y = mid + lerp(y0, y1, clamp((i - 1) / 2)) * m.k;
      const f = clamp((y - floor) / L);
      const l = (rim ? 0.0 : lift) + 0.004;
      v.x = s * (m.hipX + Math.sin(a) ** 0.9 * (rx(f) + l));
      v.z = 0.004 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.9 * (rz(f) + l);
      v.y = y;
      v.layer = t.layer; v.rough = t.rough; v.fold = 0.003; v.col = col; v.shade = rim ? 0.55 : 1;
      v.u = a * 0.1 / TILE[t.layer]; v.v = y / TILE[t.layer];
      const q = legShares(m, y);
      bind(v, BONE[`thigh${n}`], q[0] + q[1] + q[2], BONE[`knee${n}`], q[3], BONE[`shin${n}`], q[4]);
    },
  });
  box(-0.1, 0.06, 0.013, dim(t.col, 0.97));
  box(0.03, 0.075, 0.021, dim(t.col, 0.92));
}

function backPocket(body, m, t, s, { pw, pb }) {
  body.grid({
    rows: 4, cols: 4, flip: s > 0,
    vert(i, j, v) {
      const rim = i === 0 || i === 4 || j === 0 || j === 4;
      const u = clamp((j - 1) / 2);
      const y = m.hipY + lerp(-0.065, 0.055, clamp((i - 1) / 2)) * m.k - (i < 2 && j === 2 ? 0.012 : 0);
      const x = lerp(0.035, 0.125, u) * m.k * s;
      const a = Math.asin(clamp(Math.abs(x) / pw(y)) ** (1 / 0.82));
      v.x = x; v.y = y; v.z = -(Math.cos(a) ** 0.82) * pb(y) - (rim ? 0.002 : 0.007);
      v.layer = t.layer; v.rough = t.rough; v.col = t.wash ? mix(t.col, t.wash, 0.4) : t.col; v.shade = rim ? 0.6 : 1;
      v.u = x / 0.05; v.v = y / 0.05;
      const q = legShares(m, y);
      bind(v, BONE.hips, q[0], BONE[`hip${s > 0 ? 'L' : 'R'}`], q[1], BONE[`thigh${s > 0 ? 'L' : 'R'}`], q[2]);
    },
  });
}

function belt(body, m, t, { waist, pw, pf, pb }) {
  const y0 = waist - 0.036 * m.k;
  body.grid({
    rows: 3, cols: 16, closed: true,
    vert(i, j, v) {
      const a = (j / 16) * 2 * PI;
      const y = y0 + [0, 0.002, 0.026, 0.028][i];
      const l = [0, 0.005, 0.005, 0][i];
      v.x = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.82 * (pw(y) + l);
      v.z = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.82 * ((Math.cos(a) > 0 ? pf(y) : pb(y)) + l);
      v.y = y; v.layer = LAYER.leather; v.rough = 0.45; v.col = t.belt || rgb('#1c1a19'); v.u = j * 0.7; v.v = i * 0.2; v.shade = i === 0 || i === 3 ? 0.6 : 1;
      bind(v, BONE.hips, 1);
    },
  });
}

/** One tube for both legs. Each point follows the nearer thigh, the middle follows both. */
function skirt(body, m, look, far) {
  const t = look.bottom;
  const { k } = m;
  const w = m.bulk * k;
  const waist = m.hipY + 0.135 * k;
  const hem = t.long ? 0.13 : m.kneeY + 0.135 * k;
  const L = waist - hem;
  const cols = far ? 12 : 30;
  const flare = t.long ? 0.225 : 0.25;
  // Half width, front and back depth from hem to waist. Close to the hips where a rib hem sits over it, and
  // flatter behind, because that side is sat on.
  const hw = curve(t.long
    ? [[0, flare * k], [0.35, lerp(flare, 0.19, 0.35) * k], [0.72, 0.186 * w], [0.86, 0.172 * w], [1, 0.145 * w]]
    : [[0, flare * k], [0.32, 0.212 * k], [0.58, 0.178 * w], [0.72, 0.17 * w], [1, 0.142 * w]]);
  const front = curve(t.long
    ? [[0, flare * 0.82 * k], [0.35, 0.165 * k], [0.72, 0.13 * w], [0.86, 0.108 * w], [1, 0.09 * w]]
    : [[0, 0.2 * k], [0.32, 0.158 * k], [0.58, 0.112 * w], [0.72, 0.104 * w], [1, 0.088 * w]]);
  const back = curve(t.long
    ? [[0, 0.165 * k], [0.35, 0.14 * k], [0.72, 0.134 * w], [0.86, 0.126 * w], [1, 0.09 * w]]
    : [[0, 0.165 * k], [0.32, 0.148 * k], [0.58, 0.132 * w], [0.72, 0.126 * w], [1, 0.09 * w]]);
  const n = far ? 5 : t.long ? 14 : 8;
  // The first two rows are the inside. It goes far up, because a knee lifts the front and then you look into it.
  const rows = [{ f: 0.6, r: 0.93, dark: 0.3 }, { f: 0.03, r: 0.95, dark: 0.3 }, ...Array.from({ length: n + 1 }, (_, i) => ({ f: i / n, r: 1, dark: 1 })), { f: 0.985, r: 0.94, dark: 0.5 }];
  const tile = TILE[t.layer];
  const pleats = t.long ? 9 : 18;
  body.grid({
    rows: rows.length - 1, cols, closed: true,
    vert(i, j, v) {
      const r = rows[i];
      const y = hem + r.f * L;
      const a = (j / cols) * 2 * PI;
      const loose = t.long ? 1 - smooth(0.5, 0.8, r.f) : 1 - smooth(0.35, 0.58, r.f);
      const wave = t.long ? Math.sin(a * pleats + 1.4 * ringNoise(a, 1.5, 0, look.fold) + r.f * 1.5) : (j % 2 ? 1 : -1);
      const fold = (t.long ? 0.0135 : 0.008) * wave * loose + 0.005 * ringNoise(a, 2, y * 7, look.fold) * loose;
      const c = Math.cos(a); const s = Math.sin(a);
      v.x = Math.sign(s) * Math.abs(s) ** 0.88 * (hw(r.f) * r.r + fold);
      v.z = Math.sign(c) * Math.abs(c) ** 0.88 * ((c > 0 ? front : back)(r.f) * r.r + fold) - 0.004;
      v.y = y;
      v.layer = t.layer; v.rough = t.rough; v.fold = t.long ? t.crease : 0.0015;
      v.col = t.wash && c > 0.2 ? mix(t.col, t.wash, 0.5 * bell(r.f, 0.6, 0.25) * c) : t.col;
      v.shade = r.dark * (1 + clamp(fold * 24, -0.32, 0.16)) * (r.f > 0.94 ? 0.86 : 1);
      v.u = (j / cols) * Math.round(1.1 / tile); v.v = y / tile;
      const q = legShares(m, y);
      const left = smooth(-0.11, 0.11, v.x);
      const up = q[0] + q[1] * 0.5;
      const thigh = q[1] * 0.5 + q[2] + q[3] * 0.5;
      const shin = (q[3] * 0.5 + q[4]);
      if (up > 0.001) bind(v, BONE.hips, up, BONE.thighL, thigh * left, BONE.thighR, thigh * (1 - left));
      else bind(v, BONE.thighL, thigh * left, BONE.thighR, thigh * (1 - left), BONE.shinL, shin * left, BONE.shinR, shin * (1 - left));
    },
  });
  legsUnder(body, m, look, far);
}

/** The surface of a bare leg, shared with the sock that goes over it: offset sideways and forwards by height and angle. */
export function bareLeg(m) {
  const r = curve([[m.sole + 0.1 * m.k, 0.036], [m.ankleY + 0.12 * m.k, 0.045], [m.kneeY - 0.1 * m.k, 0.054], [m.kneeY, 0.05], [m.kneeY + 0.12 * m.k, 0.064], [m.hipY - 0.1 * m.k, 0.082 * m.bulk]].map(([y, x]) => [y, x * m.k]));
  return (y, a, extra = 0) => {
    const calf = 0.012 * m.k * bell(y, m.kneeY - 0.12 * m.k, 0.09) * Math.max(0, -Math.cos(a));
    return [Math.sin(a) * (r(y) + extra), Math.cos(a) * (r(y) + extra) - calf - 0.002];
  };
}

/** Bare or tights-covered legs below a skirt. */
function legsUnder(body, m, look, far) {
  const t = look.bottom;
  const at = bareLeg(m);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    const cols = far ? 6 : 10;
    const top = m.hipY - 0.1 * m.k;
    const rows = far ? 4 : 10;
    body.grid({
      rows, cols, closed: true,
      vert(i, j, v) {
        const y = lerp(m.sole + 0.1 * m.k, top, i / rows);
        const a = (j / cols) * 2 * PI;
        const [x, z] = at(y, a);
        v.x = s * m.hipX + x; v.y = y; v.z = z;
        const bare = !t.tights;
        v.layer = bare ? look.face.layer : LAYER.jersey; v.u = 0.98; v.v = 0.98; v.skin = bare ? 1 : 0; v.rough = bare ? 0.55 : 0.8;
        v.col = bare ? look.skin : t.tights;
        const q = legShares(m, y);
        bind(v, BONE[`thigh${n}`], q[0] + q[1] + q[2], BONE[`knee${n}`], q[3], BONE[`shin${n}`], q[4]);
      },
    });
  }
}
