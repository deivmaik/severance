// Head and neck: one closed surface built from tilted rings, with nose, lips and sockets pushed out of it.
// Head space: origin at the chin on the ear axis, y up, metres, for a head 0.232 m high.
import { BONE, EYE } from './frame.js';
import { FACE_BOX, LAYER } from './layers.js';
import { bell, clamp, curve, lerp, resample, smooth } from './util.js';
import { bind, dim, mix } from './mesh.js';

//            front y, z      side x, y, z          back y, z     roundness front
const RINGS = [
  [-0.120, 0.020, 0.0580, -0.105, -0.034, -0.085, -0.094, 2.0], //  0 neck, inside the collar
  [-0.060, 0.021, 0.0530, -0.055, -0.029, -0.040, -0.083, 2.0], //  1
  [-0.024, 0.027, 0.0525, -0.012, -0.025, 0.000, -0.078, 2.0], //  2 throat
  [-0.006, 0.050, 0.0530, 0.012, -0.020, 0.020, -0.079, 1.8], //  3 under the jaw
  [0.000, 0.074, 0.0560, 0.028, -0.012, 0.035, -0.083, 1.62], //  4 chin, underside
  [0.014, 0.0858, 0.0595, 0.042, -0.006, 0.050, -0.088, 1.66], //  5 chin, front
  [0.032, 0.0845, 0.0650, 0.056, -0.001, 0.070, -0.092, 1.78], //  6 below the lip
  [0.050, 0.0885, 0.0680, 0.070, 0.000, 0.088, -0.096, 1.9], //  7 mouth
  [0.068, 0.0885, 0.0690, 0.085, 0.000, 0.105, -0.099, 2.0], //  8 base of the nose
  [0.090, 0.0885, 0.0705, 0.100, -0.002, 0.120, -0.101, 2.08], //  9 cheekbones
  [0.112, 0.0868, 0.0715, 0.116, -0.005, 0.135, -0.102, 2.15], // 10 eyes
  [0.136, 0.0905, 0.0728, 0.138, -0.008, 0.152, -0.101, 2.2], // 11 brow
  [0.165, 0.0880, 0.0745, 0.163, -0.010, 0.172, -0.096, 2.2], // 12 forehead
  [0.195, 0.0735, 0.0690, 0.190, -0.012, 0.194, -0.083, 2.1], // 13
  [0.218, 0.0480, 0.0520, 0.213, -0.014, 0.213, -0.063, 2.0], // 14
  [0.229, 0.0200, 0.0280, 0.227, -0.016, 0.226, -0.042, 2.0], // 15
  [0.232, -0.0160, 0.0000, 0.232, -0.016, 0.232, -0.016, 2.0], // 16 crown
];
export const CROWN = RINGS.length - 1;
const ring = RINGS[0].map((_, k) => curve(RINGS.map((r, i) => [i, r[k]])));

/** Bare skull at ring `v` and angle `th` (0 front, + towards the person's left, PI back). */
function skull(v, th, face, out) {
  const c = Math.cos(th);
  const s = Math.sin(th);
  const sy = ring[3](v);
  const sz = ring[4](v);
  const low = 1 - smooth(5.5, 9, v);
  const sx = ring[2](v) * (1 + (face.jaw - 1) * low * smooth(2.5, 4, v)) * (1 + (face.neck - 1) * (1 - smooth(1.5, 3.5, v)));
  if (c >= 0) {
    const n = ring[7](v);
    out.x = Math.sign(s) * sx * Math.abs(s) ** (2 / n);
    out.z = sz + (ring[1](v) - sz) * c ** (2 / n);
    out.y = lerp(sy, ring[0](v), c * c);
  } else {
    out.x = Math.sign(s) * sx * Math.abs(s) ** 0.94;
    out.z = sz + (ring[6](v) - sz) * (-c) ** 0.94;
    out.y = lerp(sy, ring[5](v), c * c);
  }
  return out;
}

/** Skull point pushed outwards by `lift`, for hair, hats and headphones. */
export function scalp(v, th, lift, face, out) {
  skull(v, th, face, out);
  const nx = out.x / 0.0055;
  const ny = Math.max(-0.2, (out.y - 0.115) / 0.0135);
  const nz = (out.z + 0.01) / 0.0098;
  const l = Math.hypot(nx, ny, nz) || 1;
  out.x += (nx / l) * lift; out.y += (ny / l) * lift; out.z += (nz / l) * lift;
  return out;
}

const bridge = curve([[0.062, 0], [0.0665, 0.0035], [0.071, 0.0165], [0.0755, 0.0225], [0.0795, 0.0235], [0.0845, 0.0205], [0.095, 0.0135], [0.108, 0.0075], [0.118, 0.0042], [0.13, 0.0015], [0.142, 0]]);
const bridgeWide = curve([[0.066, 0.0085], [0.079, 0.0088], [0.09, 0.0078], [0.105, 0.0062], [0.125, 0.0085], [0.14, 0.013]]);

/** Nose, lips, sockets and lids, as a push along z at the front of the face. */
function features(x, y, z, f) {
  const ax = Math.abs(x);
  let d = 0;
  // Sockets first, everything else sits on them.
  d -= 0.0082 * bell(ax, 0.0295, 0.0165) * bell(y, 0.1125, 0.0125);
  d += 0.0022 * f.brow * bell(ax, 0.027, 0.02) * bell(y, 0.1335, 0.0075);
  d += 0.0032 * f.cheek * bell(ax, 0.045, 0.017) * bell(y, 0.09, 0.014);
  const w = bridgeWide(y) * f.noseWide;
  d += bridge(y) * f.nose / (1 + (ax / w) ** 2 * (1 + (ax / w) ** 2 * 0.6));
  d += 0.0088 * f.nose * bell(ax, 0.0118 * f.noseWide, 0.0052) * bell(y, 0.0745, 0.0052);
  // Lips: two soft rolls with a crease between them.
  const across = clamp(1 - (ax / 0.0245) ** 2) ** 0.7;
  d += f.lips * across * (0.0052 * bell(y, 0.0555, 0.0042) + 0.0062 * bell(y, 0.0442, 0.0048));
  d -= 0.0032 * across * bell(y, 0.0498, 0.0019);
  d -= 0.0014 * bell(ax, 0.0265, 0.005) * bell(y, 0.049, 0.007);
  d -= 0.0012 * bell(ax, 0, 0.0035) * bell(y, 0.0625, 0.004);
  d -= 0.002 * bell(ax, 0, 0.018) * bell(y, 0.0345, 0.0045);
  d += 0.0018 * f.chin * bell(ax, 0, 0.014) * bell(y, 0.013, 0.01);
  let out = z + d;
  // The lids wrap the eyeball.
  const r = EYE.r + 0.0017;
  const ex = (ax - EYE.x) * 0.86;
  const ey = y - EYE.y;
  const left = r * r - ex * ex - ey * ey;
  if (left > 0) {
    const lid = EYE.z + Math.sqrt(left);
    const h = clamp(0.5 + (lid - out) / 0.005);
    out = lerp(out, lid, h) + h * (1 - h) * 0.0025;
  }
  return out;
}

const HALF = [0, 0.075, 0.155, 0.25, 0.36, 0.49, 0.66, 0.9, 1.2, 1.55, 2.0, 2.55, Math.PI];
const ROWS = [0, 1, 2, 3, 3.6, 4.2, 4.8, 5.3, 5.8, 6.3, 6.65, 6.97, 7.3, 7.65, 7.95, 8.2, 8.5, 9.0, 9.5, 9.85, 10.2, 10.6, 11.1, 11.9, 12.8, 14, CROWN];

/** place(p) moves a head space point into the model. shadow(v, th) tints the scalp under short hair: 0..1. */
export function buildHead(body, m, look, far, { shadow, hidden }) {
  const { face } = look;
  const half = far ? resample(HALF, 6) : HALF;
  const rows = far ? resample(ROWS, 12) : ROWS;
  const cols = [...half.slice(1).reverse().map((a) => -a), ...half];
  const p = { x: 0, y: 0, z: 0 };
  const S = m.head;
  const { skin, hairRoot } = look;
  body.grid({
    rows: rows.length - 1,
    cols: cols.length - 1,
    closed: true,
    skip: (i, j) => hidden?.(rows[i], cols[j]) && hidden(rows[i], cols[j + 1]),
    vert(i, j, v) {
      const at = rows[i];
      const th = cols[j];
      skull(at, th, face, p);
      const front = Math.cos(th) > 0.02;
      if (front) {
        v.u = clamp((p.x - FACE_BOX.x) / FACE_BOX.size, 0.02, 0.98);
        v.v = clamp((p.y - FACE_BOX.y) / FACE_BOX.size, 0.02, 0.98);
        p.z = features(p.x, p.y, p.z, face);
      } else {
        v.u = th > 0 ? 0.98 : 0.02;
        v.v = 0.98;
      }
      const low = 1 - smooth(0.01, 0.045, p.y);
      p.y -= low * (face.long - 1) * 0.05 * smooth(2.5, 4, at);
      v.x = p.x * S; v.y = m.chinY + p.y * S; v.z = m.headZ + p.z * S;
      v.layer = face.layer; v.rough = 0.56; v.skin = 1;
      const hair = shadow ? shadow(at, th) : 0;
      v.col = hair > 0 ? mix(skin, hairRoot, hair) : skin;
      if (hair > 0.3) v.skin = 1 - hair;
      v.shade = 1 - 0.16 * bell(at, 3, 1.2);
      const k = smooth(0.6, 2.8, at);
      bind(v, BONE.head, k, BONE.neck, (1 - k) * smooth(-0.6, 0.8, at) + 1e-4, BONE.chest, (1 - k) * (1 - smooth(-0.6, 0.8, at)));
    },
  });
  if (!look.earsHidden) for (const s of [1, -1]) buildEar(body, m, look, s, far);
  for (const s of [1, -1]) buildEye(body, m, look, s, far);
}

function buildEar(body, m, look, s, far) {
  const S = m.head;
  const rings = [[0.8, -0.011], [1, 0.0005], [0.86, 0.0052], [0.64, 0.0004], [0.3, -0.004], [0, -0.0045]];
  const use = far ? [rings[0], rings[1], rings[5]] : rings;
  body.grid({
    rows: use.length - 1,
    cols: far ? 6 : 9,
    closed: true,
    flip: s < 0,
    vert(i, j, v) {
      const a = (j / (far ? 6 : 9)) * Math.PI * 2;
      const [r, n] = use[i];
      const up = Math.sin(a) * 0.031 * r;
      const back = (Math.cos(a) * (0.0165 + 0.0035 * Math.sin(a)) + 0.004) * r + up * 0.22;
      // The ear stands about 25 degrees off the side of the head.
      v.x = s * (0.0715 + back * 0.42 + n * 0.9) * S;
      v.y = m.chinY + (0.1 + up) * S;
      v.z = m.headZ + (-0.012 - back * 0.9 + n * 0.42) * S;
      v.u = 0.98; v.v = 0.98;
      v.layer = look.face.layer; v.rough = 0.55; v.skin = 1;
      v.col = mix(look.skin, [0.62, 0.2, 0.15], 0.14);
      v.shade = [0.8, 1, 1, 0.8, 0.6, 0.5][far ? [0, 1, 5][i] : i];
      bind(v, BONE.head, 1);
    },
  });
}

function buildEye(body, m, look, s, far) {
  const S = m.head;
  const r = EYE.r;
  const at = (v, x, y, z) => { v.x = (s * EYE.x + x) * S; v.y = m.chinY + (EYE.y + y) * S; v.z = m.headZ + (EYE.z + z) * S; };
  const cols = far ? 5 : 10;
  const rows = far ? 2 : 4;
  body.grid({
    rows, cols, closed: true, flip: true,
    vert(i, j, v) {
      const a = (i / rows) * 1.45;
      const b = (j / cols) * Math.PI * 2;
      at(v, Math.sin(a) * Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r, Math.cos(a) * r);
      v.u = 0.5 + Math.sin(a) * Math.cos(b) * 0.5; v.v = 0.5 + Math.sin(a) * Math.sin(b) * 0.5;
      v.layer = LAYER.eye; v.rough = 0.08; v.col = look.iris;
      bind(v, s > 0 ? BONE.eyeL : BONE.eyeR, 1);
    },
  });
  if (far) return;
  body.grid({ // the lid hides above the opening and turns down to blink
    rows: 4, cols: 6,
    vert(i, j, v) {
      const a = [0.52, 0.57, 0.8, 1.15, 1.6][i];
      const b = lerp(-1.2, 1.2, j / 6);
      const R = r + 0.0008;
      at(v, Math.sin(b) * R, Math.sin(a) * Math.cos(b) * R, Math.cos(a) * Math.cos(b) * R);
      v.u = 0.98; v.v = 0.98; v.layer = look.face.layer; v.rough = 0.5; v.skin = 1;
      v.col = i === 0 ? dim(look.skin, 0.12) : mix(look.skin, [0.35, 0.12, 0.1], 0.18);
      bind(v, s > 0 ? BONE.lidL : BONE.lidR, 1);
    },
  });
}
