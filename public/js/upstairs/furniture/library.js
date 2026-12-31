// The library: thin shelves of walnut that follow the wall of the hall, light hidden in them, and very few things.
// Drawn straight, x along the wall and +z into the room (0 is the front edge), then bent onto the wall's circle.
import { softBox } from '../../world/geo.js';
import { random } from '../../people/util.js';
import { HALL, SHELVES } from '../plan.js';
import { boardUv, LAMP_ON } from './pile.js';
import { ring, sheet, open, under, contact, circle, box, mix, range } from './shapes.js';
import * as things from './things.js';

const { from: FROM, to: TO, top: TOP } = SHELVES;
const FRONT = HALL.r - 0.46;
const DEEP = 0.36;
const BACK = 0.3475; // the boards end just in front of the back, so that no light is measured behind it
const T = 0.019;
export const LIBRARY = { from: FROM, to: TO, front: FRONT, deep: DEEP + 0.06 };
const wallRing = ring(HALL.x, HALL.z, FRONT, (FROM + TO) / 2);
const LONG = (TO - FROM) * FRONT;

const BASE = 0.7;
/** Heights of the shelf lines between the cabinet and the top. */
const LINES = [BASE, 1.16, 1.63, 2.1, TOP];
/** The bay with a back of stone, for the board that hangs in it. */
const ART = 3;
/** Bays from the passage end to the window end, as a share of the length, with the lines that are left out in each. */
const BAYS = [[2.35, [2]], [1.2, [1, 2]], [2.9, []], [1.75, [1, 2, 3]], [2.6, [3]], [1.2, [2, 3]], [2.5, [1]], [2.75, [2]]];

/** Light of a strip under a shelf at height y, just behind its front edge, on a point below it. */
const STRIP = { z: -0.03, power: 0.6 };
const strip = (y) => (px, py, pz, nx, ny, nz) => {
  const dy = y - 0.006 - py; const dz = STRIP.z - pz;
  const d = Math.max(0.05, Math.hypot(dy, dz));
  return dy < -0.002 ? 0 : (STRIP.power * Math.max(0, (ny * dy + nz * dz) / d)) / d + 0.04;
};

export function library(pile, shade) {
  const bend = (g) => wallRing.bend(g);
  const n = (w) => Math.max(1, Math.round(w / 0.42));
  const board = (w, h, d, x, y, z, along, seed, extra) => {
    const e = 0.0023; // the edges are 2.2 mm round
    const lying = along === 'x';
    const g = open(softBox(w, h, d, 0.0022, { mid: [lying ? n(w) : 1, lying ? 1 : 4, 1] }), (px, py, pz) => pz < e - d / 2, ...(h < 0.03 || !lying ? [-1, 1].map((s) => (px, py) => (lying ? px * s > w / 2 - e : py * s > h / 2 - e)) : []));
    return pile.add(bendLit(boardUv(g, along, seed).translate(x, y, z), extra), 'walnut', { rough: 0.42, ...extra, glow: null });
  };
  // Light is worked out while everything is still straight, and kept until the shape has its finish.
  function bendLit(g, extra) { g.userData.glow = extra?.glow ? lit(g, extra.glow) : null; return bend(g); }
  const lit = (g, glow) => { const { position: p, normal: q } = g.attributes; return Float32Array.from({ length: p.count }, (_, i) => glow(p.getX(i), p.getY(i), p.getZ(i), q.getX(i), q.getY(i), q.getZ(i))); };
  const keep = (g) => { if (g.userData.glow) g.attributes.glow.array.set(g.userData.glow); return g; };

  const x0 = -LONG / 2;
  const total = BAYS.reduce((s, [w]) => s + w, 0);
  let x = x0;
  const bays = BAYS.map(([share, skip]) => { const w = (share / total) * LONG; x += w; return { x: x - w, w, lines: LINES.filter((_, i) => !skip.includes(i)) }; });
  const onCabinet = (px, ...rest) => strip((bays.findLast((b) => b.x <= px) ?? bays[0]).lines[1] - T)(px, ...rest);

  // Cabinet: fronts without handles, a finger's gap under the top, standing back over the floor.
  let seed = 0;
  keep(board(LONG, 0.024, BACK + 0.03, 0, BASE - 0.012, 0.015 - BACK / 2, 'x', seed++, { glow: onCabinet }));
  pile.add(bend(softBox(LONG - 0.02, 0.012, 0.004, 0.001, { mid: [n(LONG), 1, 1] }).translate(0, BASE - 0.031, 0.004)), 'bronze');
  // Black, one step back: the plinth, what shows between the doors, and what shows between the shelves and their backs.
  const dark = (w, y0, y1, z) => pile.add(bend(sheet((u, v) => [(u - 0.5) * w, mix(y0, y1, v), z], n(LONG), 1, { flip: true })), 'shadow');
  dark(LONG - 0.06, 0.001, 0.072, -0.07);
  dark(LONG - 0.02, 0.07, BASE - 0.05, -0.022);
  dark(LONG - 0.01, BASE - 0.02, TOP - 0.004, -DEEP + 0.007);
  const doors = range(16, (i) => i);
  const dw = LONG / doors.length;
  for (const i of doors) keep(board(dw - 0.005, BASE - 0.112, 0.02, x0 + dw * (i + 0.5), 0.072 + (BASE - 0.112) / 2, -0.012, 'x', 20 + (i >> 1), { rough: 0.4 }));
  for (const s of [-1, 1]) keep(board(0.024, BASE - 0.1, DEEP - 0.002, s * (LONG / 2 - 0.012), 0.072 + (BASE - 0.112) / 2, -DEEP / 2 - 0.012, 'y', 40 + s));
  shade.push(withNormal(contact(longBox(LONG - 0.02, DEEP + 0.02), 0.16, 0.55), (g) => bend(g.translate(0, 0, -DEEP / 2))));

  // Shelves, uprights, back and light, bay by bay.
  const cells = [];
  keep(board(LONG, 0.026, BACK, 0, TOP - 0.013, -BACK / 2, 'x', seed++));
  // On top, where nobody looks: a line of lamps that washes the wall and the ribs above. These the baker counts as a light.
  pile.add(bend(sheet((u, v) => [(u - 0.5) * (LONG - 0.1), TOP + 0.003, mix(-0.17, -0.215, v)], n(LONG), 1, { flip: true })), ['plain', { color: '#ffd2a0', rough: 1 }], { shade: () => 5 });
  bays.forEach(({ x, w, lines }, b) => {
    if (b) keep(board(T, TOP - BASE - 0.026, BACK - 0.006, x, (TOP + BASE) / 2 - 0.013, -BACK / 2 - 0.003, 'y', 60 + b, { glow: sides(lines) }));
    lines.forEach((y, i) => {
      if (i === 0) return;
      const below = y - (y === TOP ? 0.026 : T); // underside of this shelf
      const floor = lines[i - 1];
      const glow = strip(below);
      if (y < TOP) keep(board(w - T, T, BACK - 0.006, x + w / 2, y - T / 2, -BACK / 2 - 0.003, 'x', seed++, { glow: strip(lines[i + 1] - T) }));
      // The back, with rows close together near the light.
      const back = sheet((u, v) => [x + T / 2 + u * (w - T), mix(floor, below, 1 - (1 - v) ** 1.6), -DEEP + 0.012], n(w), 8, { uv: (u, v) => [x + u * w + b * 0.7, mix(floor, below, v) + i * 0.13], flip: true });
      keep(pile.add(bendLit(back, { glow }), b === ART ? 'stone' : 'walnut', { rough: 0.5 }));
      // The strip itself, and the bronze lip that hides it from the eye.
      const slip = (z0, z1, y0, y1, look, extra) => pile.add(bend(sheet((u, v) => [x + T / 2 + u * (w - T), mix(y0, y1, v), mix(z0, z1, v)], n(w), 1, { flip: true })), look, extra);
      slip(-0.026, -0.04, below - 0.0015, below - 0.0015, ['plain', { color: '#ffd7a6', rough: 1 }], { shade: () => LAMP_ON });
      slip(-0.014, -0.014, below - 0.012, below, 'bronze');
      slip(-0.018, -0.014, below - 0.012, below - 0.012, 'bronze');
      slip(-0.018, -0.018, below, below - 0.012, 'bronzeDark');
      cells.push({ bay: b, y: floor, x: x + w / 2, w: w - T, h: below - floor, glow });
    });
  });
  for (const s of [-1, 1]) keep(board(0.026, TOP - BASE, BACK, s * (LONG / 2 - 0.013), (TOP + BASE) / 2, -BACK / 2, 'y', 80 + s, { glow: sides(LINES) }));

  return furnish(pile, shade, cells);
}
const sides = (lines) => (x, y, z, nx, ny, nz) => { const up = lines.find((l) => l > y + 0.001) ?? TOP; const d = Math.hypot(up - y, z + 0.05); return (0.13 * Math.abs(nx) * 0.7) / Math.max(0.09, d) + 0.03; };
const withNormal = (g, fn) => { g.setAttribute('normal', g.attributes.position.clone()); return fn(g); };
/** Like box(), with enough points along the length to be bent. */
const longBox = (w, d) => { const m = 30; return [...range(m, (i) => ({ x: mix(w / 2, -w / 2, i / (m - 1)), z: d / 2, nx: 0, nz: 1 })), ...range(m, (i) => ({ x: mix(-w / 2, w / 2, i / (m - 1)), z: -d / 2, nx: 0, nz: -1 }))]; };

/** What stands where: bay, line from below, place across the bay (-1..1), turn. */
function furnish(pile, shade, cells) {
  const r = random('library');
  const cell = (bay, i) => cells.filter((c) => c.bay === bay)[i];
  const put = (bay, i, across, thing, { z = -0.17, ry = 0, foot = null, up = 0 } = {}) => {
    const c = cell(bay, i);
    const x = c.x + (across * c.w) / 2;
    const m = wallRing.matrix(x, c.y + 0.0003 + up, z, ry).clone();
    const cos = Math.cos(ry); const sin = Math.sin(ry);
    for (const list of Object.values(thing.parts)) for (const g of list) {
      const { position: p, normal: n, glow } = g.attributes;
      for (let k = 0; k < p.count; k++) glow.array[k] = c.glow(0, c.y + up + p.getY(k), z + p.getZ(k) * cos - p.getX(k) * sin, 0, n.getY(k), n.getZ(k) * cos - n.getX(k) * sin);
    }
    pile.take(thing, (g) => open(g, under).applyMatrix4(m));
    if (foot) shade.push(contact(foot, 0.05, 0.85, 0.0009).applyMatrix4(m));
    return m;
  };
  const shelf = (bay, i, across, count, tall) => put(bay, i, across, things.books(r, count, tall), { z: -0.11 });
  const disc = (size) => circle(size, 18);

  shelf(0, 0, -0.86, 11, 0.3); put(0, 0, 0.45, things.pot('bowl', '#4a4238', 1.1), { foot: disc(0.05) });
  put(0, 1, 0.55, things.pot('tall', '#cbbda3', 1.12), { foot: disc(0.052) });
  shelf(0, 2, 0.2, 9, 0.29);
  put(1, 0, 0, things.sculpture(), { ry: 0.35, foot: box(0.24, 0.17, 0.01) });
  shelf(2, 0, 0.42, 14, 0.31); put(2, 0, -0.62, things.pot('jar', '#8f7a5e', 1), { foot: disc(0.077) });
  put(2, 1, -0.2, things.pot('bottle', '#2f2c28', 1), { foot: disc(0.058) }); put(2, 1, -0.06, things.pot('bottle', '#b9a88c', 0.72), { foot: disc(0.042), z: -0.13 });
  shelf(2, 2, -0.78, 12, 0.28);
  put(2, 3, 0.5, things.pot('bowl', '#c9bda6', 1), { foot: disc(0.045) });
  // The board hangs alone in a bay as high as the wall allows.
  put(3, 0, 0, things.skateboard(), { z: -0.262, up: 0.93 });
  // Music.
  const deck = put(4, 0, -0.42, things.turntable(), { z: -0.175, foot: box(0.45, 0.35) });
  put(4, 0, 0.14, things.sleeves(r, 46), { z: -0.026 }); put(4, 0, 0.42, things.sleeves(r, 22), { z: -0.026 });
  shelf(4, 1, 0.5, 10, 0.3); put(4, 2, -0.55, things.pot('jar', '#d2c6af', 0.9), { foot: disc(0.07) });
  const toes = box(0.1, 0.29, 0.045).map((p) => ({ ...p, z: p.z + 0.07 }));
  put(5, 0, -0.16, things.sneaker(1), { ry: 0.5, z: -0.24, foot: toes });
  put(5, 0, 0.14, things.sneaker(-1), { ry: 0.92, z: -0.25, foot: toes });
  put(6, 0, 0.1, things.bucketHat(), { ry: 0.3, foot: disc(0.09) });
  shelf(6, 1, -0.8, 8, 0.29); shelf(6, 2, 0.35, 13, 0.3);
  shelf(7, 0, 0.5, 9, 0.31); put(7, 1, -0.4, things.pot('tall', '#3a332b', 1), { foot: disc(0.047) }); put(7, 1, -0.27, things.pot('bowl', '#a9977b', 0.7), { foot: disc(0.03) });
  put(7, 2, 0.3, things.pot('bottle', '#7d7a63', 1.1), { foot: disc(0.06) });
  return deck;
}
