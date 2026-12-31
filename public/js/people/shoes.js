// Chunky shoes: a thick sole cut from a foot outline, and an upper that is sliced from sole to ankle.
import { bareLeg } from './bottoms.js';
import { BONE } from './frame.js';
import { LAYER } from './layers.js';
import { curve, lerp, smooth } from './util.js';
import { bind, rgb } from './mesh.js';

// Half width of the sole along the foot, 0 heel to 1 toe.
const outline = curve([[0, 0.008], [0.015, 0.018], [0.05, 0.029], [0.12, 0.036], [0.3, 0.037], [0.5, 0.041], [0.68, 0.049], [0.8, 0.049], [0.89, 0.043], [0.955, 0.031], [0.988, 0.017], [1, 0.006]]);
const HEEL = -0.075;
const TOE = 0.212;

export function buildShoes(body, m, look, far) {
  for (const s of [1, -1]) buildShoe(body, m, look.shoes, s, far, look);
}

function buildShoe(body, m, shoe, s, far, look) {
  const n = s > 0 ? 'L' : 'R';
  const foot = BONE[`foot${n}`];
  const toe = BONE[`toe${n}`];
  const cx = s * m.hipX;
  const size = m.k * 0.97 + 0.02;
  const cols = far ? 8 : 16;
  const sole = m.sole;
  // The foot points out a few degrees.
  const turn = s * 0.12;
  const put = (v, x, y, z) => {
    const lift = 0.016 * smooth(0.1, 0.212, z) ** 1.5; // toe spring
    const px = (x + s * 0.006 * smooth(0.02, 0.16, z)) * size * shoe.wide;
    const pz = z * size;
    v.x = cx + px * Math.cos(turn) + pz * Math.sin(turn);
    v.z = pz * Math.cos(turn) - px * Math.sin(turn) - 0.006;
    v.y = y + lift;
    const k = smooth(0.085, 0.14, z);
    bind(v, foot, 1 - k, toe, k);
  };
  /** A point on the outline: a = 0 at the toe, going round by the left side. Cosine steps crowd at toe and heel, where it bends. */
  const edge = (a, grow, front = TOE, back = HEEL) => {
    const t = (1 + Math.cos(a)) / 2;
    const n = Math.sin(a);
    return [Math.abs(n) < 1e-6 ? 0 : Math.sign(n) * outline(t) * grow, lerp(back, front, t)];
  };

  const heelLift = (z) => 0.011 * smooth(0.05, -0.07, z) * (shoe.sole === 'flat' ? 0.2 : 1);

  // Sole: in at the ground, a flared wall with a groove, and a rim that dives in under the upper.
  const wall = shoe.sole === 'flat'
    ? [[0, 0, 0.3], [0.95, 0, 0.5], [1.03, 0.12, 0.92], [1.03, 0.9, 1], [0.98, 1, 0.92], [0.8, 0.96, 0.4]]
    : [[0, 0, 0.3], [0.98, 0, 0.45], [1.1, 0.14, 0.9], [1.12, 0.42, 0.97], [1.05, 0.5, 0.5], [1.11, 0.58, 1], [1.07, 0.96, 1.02], [0.8, 0.94, 0.4]];
  const pick = (list) => (far ? list.filter((_, i) => i % 2 === 0 || i === list.length - 1) : list);
  const ringsOf = (list) => pick(list.map((row, i) => [i, ...row]));
  const walls = ringsOf(wall);
  body.grid({
    rows: walls.length - 1, cols, closed: true,
    vert(i, j, v) {
      const a = (j / cols) * Math.PI * 2;
      const [n0, g, h, shade] = walls[i];
      const [x, z] = edge(a, g, lerp(0.07, TOE + (g - 1) * 0.05, Math.min(1, g * 1.05)), lerp(0.07, HEEL - (g - 1) * 0.06, Math.min(1, g * 1.05)));
      put(v, x, h * sole + smooth(0.3, 1, h) * heelLift(z), z);
      v.layer = 0; v.rough = 0.62; v.col = n0 < 2 ? shoe.tread : n0 === 4 && shoe.sole !== 'flat' ? shoe.line : shoe.soleCol; v.shade = shade;
    },
  });

  // Upper. Each slice: height above the sole, how far forward it reaches, width.
  const T = shoe.tall;
  const slices = [[-0.004, 0.205, 0.95], [0.013, 0.206, 0.96], [0.0145, 0.205, 0.94], [0.03, 0.196, 0.9], [0.041, 0.176, 0.83], [0.049, 0.147, 0.78], [0.058, 0.112, 0.77], [0.071, 0.078, 0.78], [0.083 * T, 0.056, 0.81], [0.092 * T, 0.047, 0.83], [0.09 * T, 0.036, 0.62]];
  const last = slices.length - 1;
  const upper = ringsOf(slices);
  body.grid({
    rows: upper.length - 1, cols, closed: true,
    vert(row, j, v) {
      const a = (j / cols) * Math.PI * 2;
      const [i, h, front, w] = upper[row];
      const [x, z] = edge(a, w, front, HEEL + 0.004 + (i === last ? 0.014 : 0.002 * Math.max(0, i - 5)));
      const side = Math.abs(Math.sin(a));
      const dip = i > 7 ? -0.016 * side * (Math.cos(a) < 0.5 ? 1 : 0) + 0.012 * smooth(-0.6, -1, Math.cos(a)) : 0;
      put(v, x, sole + (h + dip) * m.k + heelLift(z), z);
      v.layer = shoe.loafer ? 10 : 0; v.rough = shoe.rough;
      v.u = z / 0.08; v.v = h / 0.08;
      v.col = shoeZone(shoe, i, z, Math.cos(a));
      v.shade = i === last ? 0.35 : i === 0 ? 0.5 : i === 2 && !shoe.loafer ? 0.72 : 1;
    },
  });

  if (shoe.loafer) {
    saddle(body, shoe, put, sole, m, far);
  } else if (!far) for (let k = 0; k < 3; k++) lace(body, shoe, put, sole, m, k);
  // Long trousers hide the socks, unless the shoe is cut low.
  if (shoe.loafer || look.bottom.kind === 'skirt') buildSock(body, m, shoe, s, far, look);
}

function shoeZone(shoe, i, z, front) {
  if (shoe.loafer) return shoe.main;
  if (i >= 9) return shoe.line;
  if (z < -0.03 && i < 8) return shoe.accent; // heel counter
  if (i <= 1) return shoe.guard; // mudguard
  if (front > 0.72 && i >= 6) return shoe.tongue;
  return shoe.main;
}

/** Laces lie across the slope between toe box and ankle. */
function lace(body, shoe, put, sole, m, k) {
  const z = 0.128 - k * 0.022;
  const y = 0.0525 + k * 0.0092;
  const w = 0.019;
  body.grid({
    rows: 3, cols: 2,
    vert(i, j, v) {
      const x = j - 1;
      const c = [[0.0055, -0.003], [0.003, 0.0035], [-0.003, 0.0035], [-0.0055, -0.003]][i];
      put(v, x * w, sole + (y + c[1] + 0.003 - x * x * 0.009) * m.k, z + c[0] + (k % 2 ? 1 : -1) * x * 0.002);
      v.layer = 0; v.rough = 0.9; v.col = shoe.lace; v.shade = Math.abs(x) > 0.9 ? 0.6 : 1;
    },
  });
}

/** The strap across a penny loafer. */
function saddle(body, shoe, put, sole, m, far) {
  const cols = far ? 4 : 8;
  body.grid({
    rows: 3, cols,
    vert(i, j, v) {
      const a = lerp(-1, 1, j / cols);
      const z = [0.112, 0.108, 0.084, 0.08][i];
      const lift = i === 0 || i === 3 ? -0.003 : 0.0035;
      put(v, a * 0.043, sole + (0.0595 - a * a * a * a * 0.04 + lift + (0.11 - z) * 0.35) * m.k, z);
      v.layer = 10; v.rough = shoe.rough; v.col = shoe.main; v.shade = i === 0 || i === 3 ? 0.55 : Math.abs(a) < 0.14 ? 0.45 : 1.12;
    },
  });
}

function buildSock(body, m, shoe, s, far, look) {
  const n = s > 0 ? 'L' : 'R';
  const cols = far ? 5 : 8;
  const col = shoe.sock || rgb('#e9e7e0');
  const skirt = look.bottom.kind === 'skirt';
  const leg = skirt && bareLeg(m);
  // Height above the sole, half width, half depth, shade. Above the shoe a visible sock follows the leg.
  const rows = [[0.05, 0.036, 0.046, 0.8], [0.085, 0.034, 0.042, 1]];
  if (skirt) for (const [h, shade] of look.bottom.tights ? [[0.1, 0.9], [0.12, 1], [0.135, 1]] : [[0.1, 0.85], [0.12, 1], [0.15, 0.95], [0.19, 1]]) rows.push([h, 0, 0, shade]);
  else rows.push([0.1, 0.037, 0.043, 0.85], [0.12, 0.035, 0.04, 1], [0.15, 0.038, 0.041, 1]);
  const last = rows.length;
  body.grid({
    rows: last, cols, closed: true,
    vert(i, j, v) {
      const a = (j / cols) * Math.PI * 2;
      const [h, rx, rz, shade] = rows[Math.min(i, last - 1)];
      const y = m.sole + h * m.k;
      let x = Math.sin(a) * rx; let z = -0.008 + Math.cos(a) * rz;
      if (skirt && i > 1) [x, z] = leg(y, a, i === last ? 0 : 0.0055); // the last ring closes the rim
      v.x = s * m.hipX + x; v.y = y; v.z = z;
      v.layer = LAYER.rib; v.rough = 0.95; v.col = col; v.shade = shade * 0.96; v.u = (j / cols) * 5; v.v = h / 0.05;
      const k = smooth(0.06, 0.12, h);
      bind(v, BONE[`foot${n}`], 1 - k, BONE[`shin${n}`], k);
    },
  });
}

export const SHOES = {
  runner: { sole: 'chunky', wide: 1.06, tall: 1, rough: 0.72, main: rgb('#dddcd6'), guard: rgb('#a9b0b4'), accent: rgb('#8f9aa3'), tongue: rgb('#c9ccca'), line: rgb('#7c868d'), soleCol: rgb('#e6e4dc'), tread: rgb('#6f7476'), lace: rgb('#f3f2ed') },
  skate: { sole: 'flat', wide: 1.05, tall: 0.9, rough: 0.85, main: rgb('#23262c'), guard: rgb('#1b1d22'), accent: rgb('#2b2f37'), tongue: rgb('#2c3038'), line: rgb('#1a1c20'), soleCol: rgb('#ebe7dc'), tread: rgb('#a98a5c'), lace: rgb('#ece9e1') },
  loafer: { sole: 'flat', wide: 1.04, tall: 0.78, rough: 0.32, loafer: true, main: rgb('#191615'), soleCol: rgb('#151313'), tread: rgb('#0f0e0e'), sock: rgb('#f0eee8') },
};
