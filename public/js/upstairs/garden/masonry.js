// What a mason cut for the garden, all from one block of travertine: the slabs of the path and the long ledge on the west side.
import { GARDEN, PATH } from '../plan.js';
import { SLAB, BENCH, JOINTS, along, crossing } from './site.js';
import { seeded, noise, lerp } from './noise.js';
import { Sheet, linear } from './sheet.js';

const STONE = [0.4, 0.332, 0.246]; // the mean; the material draws the layers around it

/**
 * A plate from a grid of points on its top face. at(i, j) -> [x, z], i along and j across; both faces, a fine bevel and the
 * sides follow. shift moves the pattern of the stone, so that no two plates look the same. under, tone: painted-in shade.
 */
function plate(sheet, ni, nj, at, top, thick, shift, under, tone = 1) {
  const bevel = 0.005;
  const start = sheet.count;
  const [r, g, b] = STONE.map((v) => v * tone);
  for (const [y, up, k] of [[top, 1, 1], [top - thick, -1, under]]) {
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const [x, z] = at(i, j);
      sheet.point(x, y, z, 0, up, 0, r * k, g * k, b * k, shift[0], shift[1], 0.4);
    }
  }
  const n = (ni + 1) * (nj + 1);
  // Around the plate, seen from above, and which way each point of the edge looks.
  const loop = [];
  for (let i = 0; i < ni; i++) loop.push([i, 0]);
  for (let j = 0; j < nj; j++) loop.push([ni, j]);
  for (let i = ni; i > 0; i--) loop.push([i, nj]);
  for (let j = nj; j > 0; j--) loop.push([0, j]);
  const points = loop.map(([i, j]) => at(i, j));
  const m = loop.length;
  let area = 0;
  for (let k = 0; k < m; k++) { const [x0, z0] = points[k]; const [x1, z1] = points[(k + 1) % m]; area += x0 * z1 - x1 * z0; }
  const turn = area > 0 ? 1 : -1; // corners given clockwise or not
  const out = points.map(([x, z], k) => {
    const [ax, az] = points[(k + m - 1) % m]; const [bx, bz] = points[(k + 1) % m];
    const la = Math.hypot(x - ax, z - az); const lb = Math.hypot(bx - x, bz - z);
    const nx = ((z - az) / la + (bz - z) / lb) * turn; const nz = -((x - ax) / la + (bx - x) / lb) * turn;
    const l = Math.hypot(nx, nz);
    return [nx / l, nz / l];
  });
  // The faces are drawn back by the bevel.
  loop.forEach(([i, j], k) => {
    for (const face of [0, n]) {
      const q = (start + face + i * (nj + 1) + j) * 3;
      sheet.pos[q] -= out[k][0] * bevel * 1.2;
      sheet.pos[q + 2] -= out[k][1] * bevel * 1.2;
    }
  });
  for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
    const a = start + i * (nj + 1) + j;
    const [p, q, s, t] = [a, a + 1, a + nj + 2, a + nj + 1];
    if (turn > 0) { sheet.quad(p, q, s, t); sheet.quad(p + n, t + n, s + n, q + n); } else { sheet.quad(p, t, s, q); sheet.quad(p + n, q + n, s + n, t + n); }
  }
  // Rim: up on the bevel, out on the side, down on the lower bevel.
  const rows = [[1.2, top, 0.8, 0.6, 1], [0, top - bevel, 0.8, 0.6, 1], [0, top - bevel, 1, 0, 1], [0, top - thick + bevel, 1, 0, lerp(1, under, 0.6)], [0, top - thick + bevel, 0.8, -0.6, under], [1.2, top - thick, 0.8, -0.6, under]];
  const first = sheet.count;
  for (const [inset, y, side, up, k] of rows) {
    for (let q = 0; q < m; q++) sheet.point(points[q][0] - out[q][0] * bevel * inset, y, points[q][1] - out[q][1] * bevel * inset, out[q][0] * side, up, out[q][1] * side, r * k, g * k, b * k, shift[0], shift[1], 0.45);
  }
  for (const row of [0, 2, 4]) for (let q = 0; q < m; q++) {
    const a = first + row * m + q; const b2 = first + row * m + ((q + 1) % m);
    if (turn > 0) sheet.quad(a, b2, b2 + m, a + m); else sheet.quad(a, a + m, b2 + m, b2);
  }
}

export function masonryGeometry() {
  const rand = seeded(5);
  const sheet = new Sheet();
  const half = PATH.w / 2;

  const slabs = JOINTS.length - 1;
  const edge = (s, side) => half + side * 0.022 * noise(s * 0.9, side * 7) - 0.01;
  for (let k = 0; k < slabs; k++) {
    const [from, skew0] = JOINTS[k]; const [to, skew1] = JOINTS[k + 1];
    const ni = 8; const nj = 8;
    const at = (i, j) => {
      const v0 = (j / nj) * 2 - 1;
      const s0 = k ? from + skew0 * v0 + SLAB.gap / 2 : crossing(v0 * half, from - 0.4, 0.004); // the end slabs follow the bronze edge
      const s1 = k < slabs - 1 ? to + skew1 * v0 - SLAB.gap / 2 : crossing(v0 * half, to + 0.4, -0.004);
      const s = lerp(s0, s1, i / ni);
      const [x, z, nx, nz] = along(s);
      const v = v0 * edge(s, Math.sign(v0));
      return [x + nx * v, z + nz * v];
    };
    plate(sheet, ni, nj, at, 0, SLAB.thick, [rand() * 5, rand() * 5], 0.5);
  }
  // The dark beam they rest on, far enough back that you never see it, only that the slabs hold. It ends under the hall.
  const [br, bg, bb] = linear('#2b2520');
  let before = -1;
  for (let i = 0; i <= 24; i++) {
    const [x, z, nx, nz] = along(lerp(JOINTS[0][0] - 0.25, JOINTS[slabs][0] + 0.25, i / 24));
    const first = sheet.count;
    for (const side of [-1, 1]) for (const y of [-SLAB.thick, -0.5]) sheet.point(x + nx * side * 0.42, y, z + nz * side * 0.42, nx * side, 0, nz * side, br, bg, bb, 0, 0, 0.9);
    if (before >= 0) { sheet.quad(before, before + 1, first + 1, first); sheet.quad(before + 2, first + 2, first + 3, before + 3); }
    before = first;
  }

  // The ledge: three long blocks on the curve of the garden, on a foot drawn back into shadow.
  const blocks = 3;
  const onEdge = (a, inset) => {
    const nx = Math.cos(a) / GARDEN.rx; const nz = Math.sin(a) / GARDEN.rz;
    const l = Math.hypot(nx, nz);
    return [GARDEN.x + Math.cos(a) * GARDEN.rx - (nx / l) * inset, GARDEN.z + Math.sin(a) * GARDEN.rz - (nz / l) * inset];
  };
  for (let k = 0; k < blocks; k++) {
    const joint = 0.0006;
    const a0 = lerp(BENCH.from, BENCH.to, k / blocks) + (k ? joint : 0);
    const a1 = lerp(BENCH.from, BENCH.to, (k + 1) / blocks) - (k < blocks - 1 ? joint : 0);
    const shift = [k * 1.7 + 3, k * 0.9];
    plate(sheet, 14, 4, (i, j) => onEdge(lerp(a0, a1, i / 14), BENCH.inset + (j / 4) * BENCH.depth), BENCH.h, BENCH.thick, shift, 0.4);
    plate(sheet, 14, 1, (i, j) => onEdge(lerp(a0 + (k ? 0 : 0.09), a1 - (k < blocks - 1 ? 0 : 0.09), i / 14), BENCH.inset + 0.1 + j * (BENCH.depth - 0.2)), BENCH.h - BENCH.thick, 0.4, shift, 0.4, 0.3);
  }
  const g = sheet.build();
  g.deleteAttribute('sway');
  return g;
}
