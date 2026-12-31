// Hands: a flat palm and five tapered tubes. Fingers 3 to 5 share their bones, which is enough for typing and holding.
import { ARM_REST, BONE } from './frame.js';
import { lerp, smooth } from './util.js';
import { bind, mix } from './mesh.js';

//              start along the hand, across (+ is the thumb side), length, radius
const FINGERS = [
  { d: 0.086, z: 0.0262, len: 0.07, r: 0.0088, base: 'index', tip: 'index2' },
  { d: 0.09, z: 0.0088, len: 0.077, r: 0.009, base: 'grip', tip: 'grip2' },
  { d: 0.087, z: -0.0086, len: 0.071, r: 0.0087, base: 'grip', tip: 'grip2' },
  { d: 0.08, z: -0.0252, len: 0.057, r: 0.0078, base: 'grip', tip: 'grip2' },
];

export function buildHands(body, m, look, far) {
  for (const s of [1, -1]) buildHand(body, m, look, s, far);
}

/** Hand space: d away from the wrist, z towards the thumb, n out of the back of the hand. */
export function handPoint(m, s, d, z, n, out) {
  const L = m.upper + m.fore + d * m.hand;
  out.x = s * (m.shoulderX + Math.sin(ARM_REST) * L + Math.cos(ARM_REST) * n * m.hand);
  out.y = m.shoulderY - Math.cos(ARM_REST) * L + Math.sin(ARM_REST) * n * m.hand;
  out.z = -0.012 + z * m.hand;
  return out;
}

function buildHand(body, m, look, s, far) {
  const n = s > 0 ? 'L' : 'R';
  const hand = BONE[`hand${n}`];
  const palmSide = mix(look.skin, [0.75, 0.36, 0.28], 0.22);
  const knuckle = mix(look.skin, [0.5, 0.16, 0.12], 0.16);
  const paint = (v, back) => {
    v.u = 0.98; v.v = 0.98; v.layer = look.face.layer; v.rough = 0.56; v.skin = 1;
    v.col = mix(palmSide, look.skin, back);
  };
  //            d, half width, half thickness, middle across
  const palm = [[-0.045, 0.0225, 0.019, 0], [-0.01, 0.0235, 0.0175, 0], [0.012, 0.03, 0.0165, 0.002], [0.04, 0.0385, 0.0155, 0.002], [0.07, 0.0405, 0.0135, 0], [0.09, 0.038, 0.0105, 0], [0.097, 0.03, 0.004, 0]];
  const cols = far ? 5 : 8;
  body.grid({
    rows: palm.length - 1, cols, closed: true, flip: s > 0,
    vert(i, j, v) {
      const a = (j / cols) * Math.PI * 2;
      const [d, w, t, c] = palm[i];
      const back = Math.sin(a);
      handPoint(m, s, d - (i > 4 ? Math.abs(Math.cos(a)) * 0.008 : 0), c + Math.cos(a) * w, Math.sign(back) * Math.abs(back) ** 0.8 * t * (back < 0 && i > 1 && i < 5 ? 1.15 : 1), v);
      paint(v, smooth(-0.4, 0.3, back));
      if (i === 5 && back > 0.4) v.col = knuckle;
      bind(v, hand, 1);
    },
  });
  if (far) { // a mitten is all you can see from there
    finger(body, m, s, { d: 0.08, z: 0, len: 0.085, r: 0.011, wide: 3.2, base: 'grip', tip: 'grip2' }, n, hand, paint, knuckle, 5, 3);
    finger(body, m, s, THUMB, n, hand, paint, knuckle, 4, 2);
    return;
  }
  for (const f of FINGERS) finger(body, m, s, f, n, hand, paint, knuckle, 5, 4);
  finger(body, m, s, THUMB, n, hand, paint, knuckle, 5, 3);
}

const THUMB = { d: 0.018, z: 0.024, len: 0.068, r: 0.0098, out: 0.62, down: -0.35, base: 'thumb', tip: 'thumb' };

function finger(body, m, s, f, n, hand, paint, knuckle, cols, rows) {
  const base = BONE[f.base + n];
  const tip = BONE[f.tip + n];
  const out = f.out || 0;
  const down = f.down || 0;
  const dirD = Math.sqrt(1 - out * out - down * down);
  body.grid({
    rows, cols, closed: true, flip: s > 0,
    vert(i, j, v) {
      const t = i === rows ? 1 : (i / (rows - 1)) * 0.93;
      const a = (j / cols) * Math.PI * 2;
      const round = t > 0.999 ? 0 : t > 0.7 ? 0.9 : 1;
      const r = f.r * lerp(1.08, 0.86, t) * (1 + 0.07 * Math.cos((t - 0.48) * 16) * (t < 0.8 ? 1 : 0)) * round;
      const along = -0.012 + t * (f.len + 0.012);
      handPoint(m, s, f.d + along * dirD - Math.cos(a) * r * out, f.z + along * out + Math.cos(a) * r * (f.wide || 1) * (out ? dirD : 1), along * down * 0.5 + Math.sin(a) * r - 0.0015, v);
      paint(v, smooth(-0.6, 0.2, Math.sin(a)));
      if (Math.abs(t - 0.5) < 0.12 && Math.sin(a) > 0.4) v.col = knuckle;
      const k = smooth(-0.004, 0.01, along);
      const g = smooth(f.len * 0.46, f.len * 0.62, along);
      if (base === tip) bind(v, hand, 1 - k, base, k);
      else bind(v, hand, 1 - k, base, k * (1 - g), tip, k * g);
    },
  });
}
