// The way in: low, narrow, dark. Walnut on all sides in tall quiet panels with hairline gaps, and one thin line of warm
// light along the floor. It is here so that the hall can open up.
import { PASSAGE, HALL } from '../plan.js';
import { DEEP } from './wall.js';
import { finish, merge } from '../../world/geo.js';
import { sheet, steps } from './shapes.js';

const { half, h, from } = PASSAGE;
const START = HALL.z + Math.sqrt(HALL.r ** 2 - half ** 2) + DEEP + 0.016; // where the stone of the wall ends
const GAP = 0.007;
const BACK = START - 0.36; // the dark behind the gaps runs on behind the stone, or you would see the hall through them
const FOOT = 0.05; // the panels stop short of the floor; the light hides behind them
const WOOD = { rough: 0.46 };

/** A board with eased edges: its outermost points fold back into the gap. Lies in xy, faces +z, corner at the origin. */
function board(w, tall, nu, nv, seed, grainUp) {
  const cut = (len, n) => [0, 0.0012, 0.004, ...steps(0.004, len - 0.004, n, { power: 1.6 }).slice(1, -1), len - 0.004, len - 0.0012, len];
  const us = cut(w, nu);
  const vs = cut(tall, nv);
  const fold = (i, n) => (i === 0 || i === n ? 0.014 : i === 1 || i === n - 1 ? 0.0009 : 0);
  const g = sheet(us.length - 1, vs.length - 1, (u, v, i, j) => [us[i], vs[j], -Math.max(fold(i, us.length - 1), fold(j, vs.length - 1))],
    (u, v, x, y) => (grainUp ? [y / 2.4 + seed * 0.31, x / 0.8 + seed * 0.17] : [x / 2.4 + seed * 0.31, y / 0.8 + seed * 0.17]));
  const tint = 0.92 + 0.16 * ((seed * 0.618) % 1);
  return finish(g, { ...WOOD, shade: () => tint });
}

export function passageGeometry() {
  const wood = [];
  const dark = [];
  const count = 5;
  const length = from - START;
  const w = length / count;
  let seed = 1;
  for (let i = 0; i < count; i++) {
    const z = START + w * i;
    // Left and right walls, then the ceiling, held a finger's width away from the walls.
    wood.push(board(w - GAP, h - FOOT, 5, 14, seed++, true).rotateY(Math.PI / 2).translate(-half, FOOT, z + w - GAP / 2));
    wood.push(board(w - GAP, h - FOOT, 5, 14, seed++, true).rotateY(-Math.PI / 2).translate(half, FOOT, z + GAP / 2));
    wood.push(board(2 * half - 0.05, w - GAP, 8, 4, seed++, false).rotateX(Math.PI / 2).translate(-half + 0.025, h, z + GAP / 2));
  }
  // Around the elevator's bronze frame.
  const side = half - 0.885;
  for (const s of [-1, 1]) wood.push(board(side, h - FOOT, 3, 14, seed++, true).rotateY(Math.PI).translate(s < 0 ? -0.885 : half, FOOT, from - 0.012));
  wood.push(board(2 * 0.885 - GAP * 2, h - 2.237, 6, 2, seed++, false).rotateY(Math.PI).translate(0.885 - GAP, 2.237, from - 0.012));
  // What you see in the gaps, and the recess at the foot with the line of light in it.
  const flat = { color: '#1a130d', rough: 0.9 };
  const glow = { color: '#ffc68c', rough: 1, shade: () => 7 };
  const wall = (x, y0, y1, look, { n = 1, to = BACK } = {}) => finish(sheet(n, 1, (u, v) => [x, y0 + (y1 - y0) * v, x < 0 ? from + 0.02 + (to - from - 0.02) * u : to + (from + 0.02 - to) * u]), look);
  for (const s of [-1, 1]) {
    dark.push(wall(s * (half + 0.02), 0.034, h + 0.03, flat), wall(s * (half + 0.02), -0.2, 0.012, flat), wall(s * (half + 0.02), 0.012, 0.034, glow, { n: 12, to: START - 0.05 }));
  }
  dark.push(finish(sheet(1, 1, (u, v) => [-half - 0.03 + (2 * half + 0.06) * u, h + 0.02, BACK + (from + 0.02 - BACK) * v]), flat));
  for (const s of [-1, 1]) dark.push(finish(sheet(1, 1, (u, v) => [s < 0 ? -0.87 - (half + 0.02 - 0.87) * u : half + 0.02 - (half + 0.02 - 0.87) * u, (h + 0.03) * v, from + 0.004]), flat));
  dark.push(finish(sheet(1, 1, (u, v) => [0.87 - 1.74 * u, 2.225 + (h - 2.2) * v, from + 0.004]), flat));
  return { wood: merge(wood), dark: merge(dark) };
}

/** Where the floor of the passage is cut for its light: close together beside the line, wide in the middle. */
export const floorEdges = () => steps(-half - 0.02, half + 0.02, 30, { power: 2.4 });
