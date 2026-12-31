// Baked light. Every room has the same furniture plan, only turned to face the corridor, so one room is
// lit once in plain JS and the result is shared by all of them. No three.js in here: arrays in, arrays out.
//
// A value of 1 means "a white surface here has brightness 1 before tone mapping".

/** The strict grid of light panels, in room coordinates (x away from the corridor, both centred on 0). */
export function panelGrid(dim) {
  const nx = 10;
  const nz = 9;
  return { nx, nz, stepX: dim.roomW / nx, stepZ: dim.roomD / nz, size: 1.16, glow: 3.1 };
}

/** The corridor's ceiling strips. Their rhythm repeats every `pitch` metres and is centred on the doors. */
export const STRIP = { pitch: 1.7, length: 1.22, width: 0.92, glow: 3.7 };

/** Turn a world position into the shared room's own coordinates. */
export const toLocal = (room, x, z) => [room.s * (x - room.cx), room.s * (z - room.cz)];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Directions over the upper half dome, denser towards straight up, the way light falls on a floor. */
function dome(count, turn) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count);
    const a = i * 2.399963 + turn;
    out.set([r * Math.cos(a), Math.sqrt(1 - r * r), r * Math.sin(a)], i * 3);
  }
  return out;
}

/** How much of the ceiling a point can see past the given boxes [x0, x1, y0, y1, z0, z1]. */
function openness(px, py, pz, rays, boxes) {
  const count = rays.length / 3;
  let open = 0;
  next: for (let i = 0; i < count; i++) {
    const ix = 1 / (rays[i * 3] || 1e-6);
    const iy = 1 / rays[i * 3 + 1];
    const iz = 1 / (rays[i * 3 + 2] || 1e-6);
    for (let b = 0; b < boxes.length; b += 6) {
      let t0 = (boxes[b + 2] - py) * iy;
      let t1 = (boxes[b + 3] - py) * iy;
      if (t1 < 0) continue;
      let u = (boxes[b] - px) * ix;
      let v = (boxes[b + 1] - px) * ix;
      if (u > v) { const s = u; u = v; v = s; }
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      u = (boxes[b + 4] - pz) * iz;
      v = (boxes[b + 5] - pz) * iz;
      if (u > v) { const s = u; u = v; v = s; }
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      if (t1 > t0 && t1 > 0) continue next;
    }
    open++;
  }
  return open / count;
}

/** Openness over a grid, with the ray fan turned per texel and the grain blurred away again. */
function opennessMap(w, h, at, boxes, rayCount) {
  const fans = [0, 1, 2, 3].map((k) => dome(rayCount, k * 0.6));
  const raw = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [px, py, pz] = at(x, y);
      raw[y * w + x] = openness(px, py, pz, fans[(x & 1) + 2 * (y & 1)], boxes);
    }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          // Mirrored at the edges, because these tiles are mirrored across the middle of a pod.
          const xx = Math.max(0, Math.min(w - 1, Math.abs(x + dx)));
          const yy = Math.max(0, Math.min(h - 1, Math.abs(y + dy)));
          sum += raw[yy * w + xx] * (dx && dy ? 1 : dx || dy ? 2 : 4);
        }
      }
      out[y * w + x] = sum / 16;
    }
  }
  return out;
}

/** Boxes that block light around the corner of one pod, in pod coordinates with x and z positive. */
function podBlockers(dim) {
  const outX = dim.deskD + 0.02;
  const outZ = dim.deskW + 0.02;
  const chairX = outX + dim.seatBack - 0.1;
  const chairZ = dim.deskW / 2 + 0.02;
  const boxes = [];
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      const add = (x0, x1, y0, y1, z0, z1) => boxes.push(Math.min(sx * x0, sx * x1), Math.max(sx * x0, sx * x1), y0, y1, Math.min(sz * z0, sz * z1), Math.max(sz * z0, sz * z1));
      add(0.02, outX, dim.deskH - 0.03, dim.deskH, 0.02, outZ);
      if (sx < 0) continue; // the far side only matters as a big lid
      add(0.12, 0.7, 0.05, 0.66, 0.05, 0.44); // drawers
      add(0.1, 0.7, 0.02, 0.7, outZ - 0.07, outZ - 0.035); // side panel
      add(chairX - 0.22, chairX + 0.23, 0.4, 0.47, chairZ - 0.23, chairZ + 0.23); // seat
      add(chairX + 0.2, chairX + 0.27, 0.52, 0.86, chairZ - 0.2, chairZ + 0.2); // back
      add(chairX - 0.03, chairX + 0.03, 0.05, 0.4, chairZ - 0.03, chairZ + 0.03); // column
      for (const [lx, lz] of [[0.26, 0.02], [0.02, 0.26]]) add(chairX - lx, chairX + lx, 0.05, 0.09, chairZ - lz, chairZ + lz); // star base
    }
  }
  boxes.push(-0.025, 0.025, 0.3, dim.partitionH, -outZ - 0.03, outZ + 0.03);
  boxes.push(-outX - 0.03, outX + 0.03, 0.3, dim.partitionH, -0.025, 0.025);
  return new Float32Array(boxes);
}

/** The same for a manager's desk. +x is away from the corridor, where the manager sits. */
function managerBlockers(dim) {
  const chairX = dim.deskD / 2 + dim.seatBack - 0.1;
  return new Float32Array([
    -0.43, 0.43, dim.deskH - 0.04, dim.deskH, -0.9, 0.9,
    -0.36, 0.34, 0.05, 0.7, 0.48, 0.86,
    -0.36, 0.34, 0.05, 0.7, -0.86, -0.48,
    -0.36, -0.33, 0.14, 0.7, -0.5, 0.5,
    chairX - 0.22, chairX + 0.23, 0.4, 0.47, -0.23, 0.23,
    chairX + 0.2, chairX + 0.27, 0.52, 0.86, -0.2, 0.2,
    chairX - 0.03, chairX + 0.03, 0.05, 0.4, -0.03, 0.03,
    chairX - 0.26, chairX + 0.26, 0.05, 0.09, -0.02, 0.02,
    chairX - 0.02, chairX + 0.02, 0.05, 0.09, -0.26, 0.26,
  ]);
}

const sample = (map, w, h, x, y) => {
  const fx = Math.max(0, Math.min(w - 1.001, x));
  const fy = Math.max(0, Math.min(h - 1.001, y));
  const x0 = fx | 0;
  const y0 = fy | 0;
  const tx = fx - x0;
  const ty = fy - y0;
  const i = y0 * w + x0;
  return (map[i] * (1 - tx) + map[i + 1] * tx) * (1 - ty) + (map[i + w] * (1 - tx) + map[i + w + 1] * tx) * ty;
};

/**
 * Light for one room.
 * floor: RGB per texel over the whole carpet. shell: an atlas with the four walls unrolled, then the ceiling.
 */
export function bakeRoom(dim, room) {
  const { roomW: W, roomD: D, roomH: H } = dim;
  const grid = panelGrid(dim);
  // Each panel counts as four small emitters. area / (pi * r^2) turns brightness into light received.
  const lamps = [];
  const quarter = grid.size / 4;
  for (let i = 0; i < grid.nx; i++) {
    for (let k = 0; k < grid.nz; k++) {
      const x = -W / 2 + (i + 0.5) * grid.stepX;
      const z = -D / 2 + (k + 0.5) * grid.stepZ;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) lamps.push(x + sx * quarter, z + sz * quarter);
    }
  }
  const power = (grid.glow * (grid.size * grid.size) / 4) / Math.PI;
  const direct = (x, y, z, nx, ny, nz) => {
    let sum = 0;
    const dy = H - y;
    for (let i = 0; i < lamps.length; i += 2) {
      const dx = lamps[i] - x;
      const dz = lamps[i + 1] - z;
      const d2 = dx * dx + dy * dy + dz * dz + 0.02;
      const c = dx * nx + dy * ny + dz * nz;
      if (c > 0) sum += (c * dy) / (d2 * d2);
    }
    return sum * power;
  };

  // ---- carpet
  const podTile = { w: 66, h: 74, cell: 0.04 };
  const podOpen = opennessMap(podTile.w, podTile.h, (x, y) => [x * podTile.cell, 0.001, y * podTile.cell], podBlockers(dim), 56);
  const deskTile = { w: 80, h: 48, cell: 0.05 };
  const deskOpen = opennessMap(deskTile.w, deskTile.h, (x, y) => [x * deskTile.cell - 1.7, 0.001, y * deskTile.cell], managerBlockers(dim), 48);
  const pods = room.pods.map((p) => toLocal(room, p.x, p.z));
  const bosses = room.seats.filter((s) => s.kind === 'manager').map((s) => toLocal(room, s.desk.x, s.desk.z));

  const coarse = { w: 35, h: 31 };
  const base = new Float32Array(coarse.w * coarse.h);
  for (let j = 0; j < coarse.h; j++) for (let i = 0; i < coarse.w; i++) base[j * coarse.w + i] = direct((i / (coarse.w - 1) - 0.5) * W, 0, (j / (coarse.h - 1) - 0.5) * D, 0, 1, 0);

  const floor = { w: 340, h: 300, data: new Float32Array(340 * 300 * 4) };
  for (let j = 0; j < floor.h; j++) {
    const z = ((j + 0.5) / floor.h - 0.5) * D;
    for (let i = 0; i < floor.w; i++) {
      const x = ((i + 0.5) / floor.w - 0.5) * W;
      let open = 1;
      for (const [px, pz] of pods) {
        const ax = Math.abs(x - px) / podTile.cell;
        const az = Math.abs(z - pz) / podTile.cell;
        if (ax < podTile.w - 1 && az < podTile.h - 1) open = Math.min(open, edgeFade(sample(podOpen, podTile.w, podTile.h, ax, az), ax / podTile.w, az / podTile.h));
      }
      for (const [px, pz] of bosses) {
        const ax = (x - px + 1.7) / deskTile.cell;
        const az = Math.abs(z - pz) / deskTile.cell;
        if (ax > 0 && ax < deskTile.w - 1 && az < deskTile.h - 1) open = Math.min(open, edgeFade(sample(deskOpen, deskTile.w, deskTile.h, ax, az), Math.abs(ax / deskTile.w - 0.5) * 2, az / deskTile.h));
      }
      const wall = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z));
      const light = sample(base, coarse.w, coarse.h, (x / W + 0.5) * (coarse.w - 1), (z / D + 0.5) * (coarse.h - 1));
      const e = (light + 0.12) * (0.07 + 0.93 * open) * (1 - 0.32 * Math.exp(-wall / 0.22));
      const o = (j * floor.w + i) * 4;
      // Light that reaches under a desk has bounced off the carpet first, so shadow leans green.
      floor.data[o] = e * (0.9 + 0.1 * open);
      floor.data[o + 1] = e;
      floor.data[o + 2] = e * (0.94 + 0.05 * open);
      floor.data[o + 3] = 1;
    }
  }

  // ---- walls and ceiling
  const shell = { w: 320, wallH: 30, ceilW: 86, ceilH: 76, h: 30 + 2 + 76, data: null };
  shell.data = new Float32Array(shell.w * shell.h * 4);
  const put = (i, j, r, g, b) => shell.data.set([r, g, b, 1], (j * shell.w + i) * 4);
  const total = 2 * (W + D);
  for (let i = 0; i < shell.w; i++) {
    const { x, z, nx, nz, corner } = alongWalls(((i + 0.5) / shell.w) * total, W, D);
    for (let j = 0; j < shell.wallH; j++) {
      const y = (j / (shell.wallH - 1)) * H;
      const e = direct(x + nx * 0.02, Math.min(y, H - 0.03), z + nz * 0.02, nx, 0, nz);
      const bounce = 0.11 * (1 - y / Math.hypot(y, 3)); // carpet, seen from this height
      const room = 0.3;
      const ao = (1 - 0.3 * Math.exp(-corner / 0.3)) * (1 - 0.3 * Math.exp(-y / 0.12)) * (1 - 0.25 * Math.exp(-(H - y) / 0.08));
      put(i, j, (e + room + bounce * 0.75) * ao, (e + room + bounce * 1.5) * ao, (e + room * 0.99 + bounce * 0.85) * ao);
    }
  }
  for (let j = 0; j < shell.ceilH; j++) {
    for (let i = 0; i < shell.ceilW; i++) {
      const x = (i / (shell.ceilW - 1) - 0.5) * W;
      const z = (j / (shell.ceilH - 1) - 0.5) * D;
      const wall = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z));
      const e = (0.5 + 0.16 * Math.exp(-wall / 1.6)) * (1 - 0.35 * Math.exp(-wall / 0.12));
      put(i, j + shell.wallH + 2, e * 0.97, e, e * 0.97);
    }
  }
  // One white block, for things that glow by themselves.
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) put(shell.w - 8 + i, shell.wallH + 4 + j, 1, 1, 1);
  shell.wallUv = (u, y) => [u / total, (0.5 + (y / H) * (shell.wallH - 1)) / shell.h];
  shell.ceilUv = (x, z) => [(0.5 + (x / W + 0.5) * (shell.ceilW - 1)) / shell.w, (shell.wallH + 2.5 + (z / D + 0.5) * (shell.ceilH - 1)) / shell.h];
  shell.whiteUv = [(shell.w - 4) / shell.w, (shell.wallH + 8) / shell.h];
  return { floor, shell, grid };
}

/** Shadow maps stop at the edge of their tile, so let them run out softly before it. */
function edgeFade(open, u, v) {
  const k = clamp01((1 - Math.max(u, v)) / 0.25);
  return 1 - (1 - open) * k;
}

/** Walk around the room: near wall, +z wall, far wall, -z wall. Gives the point, its normal and the distance to the closest corner. */
export function alongWalls(u, W, D) {
  if (u < D) return { x: -W / 2, z: -D / 2 + u, nx: 1, nz: 0, corner: Math.min(u, D - u) };
  u -= D;
  if (u < W) return { x: -W / 2 + u, z: D / 2, nx: 0, nz: -1, corner: Math.min(u, W - u) };
  u -= W;
  if (u < D) return { x: W / 2, z: D / 2 - u, nx: -1, nz: 0, corner: Math.min(u, D - u) };
  u -= D;
  return { x: W / 2 - u, z: -D / 2, nx: 0, nz: 1, corner: Math.min(u, W - u) };
}

/**
 * Soft shadow on the desk tops, as multipliers in one small atlas: a quarter pod, a manager's desk with the
 * warm pool of its lamp, and a white block. uvs are in the furniture's own coordinates.
 * hinge: how far the laptop's hinge sits from the middle of the desk, towards the person.
 */
export function bakeDesks(dim, lampAt, hinge) {
  const cell = 0.015;
  const w = 128;
  const h = 180;
  const data = new Float32Array(w * h * 4).fill(1);
  const y = dim.deskH + 0.001;
  const laptopHalf = 0.178;
  const pod = { w: 56, h: 104 };
  const seatX = 0.02 + dim.deskD / 2;
  const seatZ = 0.02 + dim.deskW / 2;
  const wallsAndLaptop = new Float32Array([
    -0.025, 0.025, 0.3, dim.partitionH, -2, 2,
    -1, 1, 0.3, dim.partitionH, -0.025, 0.025,
    seatX + hinge, seatX + hinge + 0.24, dim.deskH, dim.deskH + 0.018, seatZ - laptopHalf, seatZ + laptopHalf,
  ]);
  const podOpen = opennessMap(pod.w, pod.h, (i, j) => [i * cell, y, j * cell], wallsAndLaptop, 48);
  for (let j = 0; j < pod.h; j++) {
    for (let i = 0; i < pod.w; i++) {
      const k = 0.3 + 0.7 * podOpen[j * pod.w + i];
      data.set([k * (0.96 + 0.04 * k), k, k * (0.97 + 0.03 * k), 1], (j * w + i) * 4);
    }
  }
  const boss = { w: 122, h: 60, y0: 112 };
  const laptop = new Float32Array([hinge, hinge + 0.24, dim.deskH, dim.deskH + 0.018, -laptopHalf, laptopHalf, lampAt.x - 0.07, lampAt.x + 0.07, dim.deskH, dim.deskH + 0.02, lampAt.z - 0.07, lampAt.z + 0.07]);
  const bossOpen = opennessMap(boss.w, boss.h, (i, j) => [j * cell - 0.44, y, i * cell - 0.91], laptop, 40);
  for (let j = 0; j < boss.h; j++) {
    for (let i = 0; i < boss.w; i++) {
      const d = Math.hypot(j * cell - 0.44 - lampAt.glowX, i * cell - 0.91 - lampAt.z);
      const pool = 1.5 * Math.exp(-(d * d) / 0.05);
      const k = 0.45 + 0.55 * bossOpen[j * boss.w + i];
      data.set([k + pool, k + pool * 0.72, k + pool * 0.4, 1], ((j + boss.y0) * w + i) * 4);
    }
  }
  return {
    w, h, data,
    podUv: (x, z) => [(Math.abs(x) / cell + 0.5) / w, (Math.abs(z) / cell + 0.5) / h],
    bossUv: (x, z) => [((z + 0.91) / cell + 0.5) / w, ((x + 0.44) / cell + boss.y0 + 0.5) / h],
    whiteUv: [120.5 / w, 20.5 / h],
  };
}

/** One repeat of the corridor: wall by height, then ceiling across. The strips make it pulse along z. */
export function bakeCorridor(dim) {
  const H = dim.corridorH;
  const half = dim.corridorW / 2;
  const w = 24;
  const wallH = 48;
  const ceilH = 24;
  const h = wallH + 2 + ceilH + 2 + ceilH + 5;
  const data = new Float32Array(w * h * 4).fill(1); // the last rows stay white, for things that glow
  const lamps = [];
  for (let n = -7; n <= 7; n++) for (const a of [-3, -1, 1, 3]) for (const b of [-0.25, 0.25]) lamps.push(b * STRIP.width, n * STRIP.pitch + (a / 8) * STRIP.length);
  const power = (STRIP.glow * STRIP.width * STRIP.length) / 8 / Math.PI;
  const direct = (x, y, z, nx, ny) => {
    let sum = 0;
    for (let i = 0; i < lamps.length; i += 2) {
      const dx = lamps[i] - x;
      const dy = H - y;
      const dz = lamps[i + 1] - z;
      const d2 = dx * dx + dy * dy + dz * dz + 0.03;
      const c = dx * nx + dy * ny;
      if (c > 0) sum += (c * dy) / (d2 * d2);
    }
    return sum * power;
  };
  const put = (i, j, e) => data.set([e * 1.065, e * 1.08, e * 1.08, 1], (j * w + i) * 4);
  for (let i = 0; i < w; i++) {
    const z = ((i + 0.5) / w) * STRIP.pitch; // z = 0 is the middle of a strip
    for (let j = 0; j < wallH; j++) {
      const y = (j / (wallH - 1)) * H;
      const e = direct(half - 0.02, Math.min(y, H - 0.05), z, -1, 0);
      put(i, j, (e + 0.92) * (1 - 0.28 * Math.exp(-y / 0.1)) * (1 - 0.3 * Math.exp(-(H - y) / 0.07)));
    }
    for (let j = 0; j < ceilH; j++) {
      const x = (j / (ceilH - 1) - 0.5) * 2 * half;
      const edge = half - Math.abs(x);
      put(i, wallH + 2 + j, 1.08 * (1 - 0.3 * Math.exp(-edge / 0.08)));
      put(i, wallH + 2 + ceilH + 2 + j, (direct(x, 0, z, 0, 1) + 0.6) * (1 - 0.35 * Math.exp(-edge / 0.09)));
    }
  }
  const row = (start, t, n) => (start + 0.5 + t * (n - 1)) / h;
  return {
    w, h, data,
    wallV: (y) => row(0, y / H, wallH),
    ceilV: (x) => row(wallH + 2, x / (2 * half) + 0.5, ceilH),
    floorV: (x) => row(wallH + 2 + ceilH + 2, x / (2 * half) + 0.5, ceilH),
    whiteUv: [0.5, (h - 2) / h],
  };
}
