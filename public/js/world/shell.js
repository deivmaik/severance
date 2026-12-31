// The building itself: rooms, corridor, elevator. Every surface faces inwards only, so a camera that ends up
// behind a wall looks through it instead of at it, and no light can leak at a joint.
import * as THREE from 'three';
import { QuadList, softBox, plate, slab, roundedRect, rod, finish, mapUv, merge } from './geo.js';
import { alongWalls, STRIP } from './bake.js';
import { PAINTINGS } from './textures.js';

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const WALL = lin('#f1f0ea');
const CEILING = lin('#e9ece7');
const SKIRT = lin('#2a3530');
const FRAME = '#1d2422';

/** The carpet: one quad in room coordinates, uv over the whole floor. */
export function roomFloorGeometry(dim) {
  const g = new THREE.PlaneGeometry(dim.roomW, dim.roomD).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getX(i) / dim.roomW + 0.5, g.attributes.position.getZ(i) / dim.roomD + 0.5);
  return g;
}

/** Walls, skirting, ceiling and glowing panels of one room, in room coordinates (door in the -x wall). */
export function roomShellGeometry(dim, bake) {
  const { roomW: W, roomD: D, roomH: H, doorW, doorH } = dim;
  const { shell, grid } = bake;
  const q = new QuadList();
  const total = 2 * (W + D);

  // A strip of wall between two places along the walk around the room. Seen from inside, u runs right to left.
  const band = (u0, u1, y0, y1, rgb, out = 0, fade) => {
    const a = alongWalls(u0 + 1e-6, W, D);
    const b = alongWalls(u1 - 1e-6, W, D);
    const at = (p, y) => [p.x + p.nx * out, y, p.z + p.nz * out];
    q.add([at(b, y0), at(a, y0), at(a, y1), at(b, y1)], {
      rgb, fade, lm: [shell.wallUv(u1, y0), shell.wallUv(u0, y0), shell.wallUv(u0, y1), shell.wallUv(u1, y1)], uv: [[u1, y0], [u0, y0], [u0, y1], [u1, y1]],
    });
  };
  const gapA = D / 2 - doorW / 2;
  const gapB = D / 2 + doorW / 2;
  band(0, gapA, 0, H, WALL);
  band(gapB, D, 0, H, WALL);
  band(gapA, gapB, doorH, H, WALL);
  band(D, D + W, 0, H, WALL);
  band(D + W, 2 * D + W, 0, H, WALL);
  band(2 * D + W, total, 0, H, WALL);

  // Skirting: a thin dark board with a bright top edge.
  const T = 0.014;
  const S = 0.085;
  for (const [a, b] of [[0, gapA - 0.07], [gapB + 0.07, D], [D, D + W], [D + W, 2 * D + W], [2 * D + W, total]]) {
    band(a, b, 0, S, SKIRT, T, [0.6, 0.6, 1.1, 1.1]);
    const p = alongWalls(a + 1e-6, W, D);
    const r = alongWalls(b - 1e-6, W, D);
    const up = (e, out) => [e.x + e.nx * out, S, e.z + e.nz * out];
    q.add([up(r, T), up(p, T), up(p, 0), up(r, 0)], { rgb: SKIRT.map((c) => c * 2.4), lm: shell.wallUv((a + b) / 2, H * 0.4) });
  }

  // Ceiling: white tiles around recessed light panels, all on one strict grid.
  const rim = 0.035; // depth of the recess
  for (let i = 0; i < grid.nx; i++) {
    for (let k = 0; k < grid.nz; k++) {
      const x0 = -W / 2 + i * grid.stepX;
      const z0 = -D / 2 + k * grid.stepZ;
      const x1 = x0 + grid.stepX;
      const z1 = z0 + grid.stepZ;
      const ax = x0 + (grid.stepX - grid.size) / 2;
      const az = z0 + (grid.stepZ - grid.size) / 2;
      const bx = ax + grid.size;
      const bz = az + grid.size;
      const flat = (xa, xb, za, zb, y, opt) => q.add([[xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb]], opt);
      const tile = (xa, xb, za, zb) => flat(xa, xb, za, zb, H, { rgb: CEILING, lm: [shell.ceilUv(xa, za), shell.ceilUv(xb, za), shell.ceilUv(xb, zb), shell.ceilUv(xa, zb)], uv: [[xa, za], [xb, za], [xb, zb], [xa, zb]] });
      tile(x0, x1, z0, az);
      tile(x0, x1, bz, z1);
      tile(x0, ax, az, bz);
      tile(bx, x1, az, bz);
      // Slim metal rim, brightly lit from the panel, then the panel itself a little higher.
      const lit = { rgb: [1.25, 1.3, 1.27], lm: shell.whiteUv, fade: [0.72, 0.72, 1.15, 1.15] };
      const y1 = H + rim;
      q.add([[ax, H, az], [bx, H, az], [bx, y1, az], [ax, y1, az]], lit);
      q.add([[bx, H, bz], [ax, H, bz], [ax, y1, bz], [bx, y1, bz]], lit);
      q.add([[bx, H, az], [bx, H, bz], [bx, y1, bz], [bx, y1, az]], lit);
      q.add([[ax, H, bz], [ax, H, az], [ax, y1, az], [ax, y1, bz]], lit);
      panel(q, ax, bx, az, bz, y1, grid.glow, shell.whiteUv);
      // The seams between ceiling tiles: thin shadow gaps on the grid lines.
      const seam = { rgb: CEILING.map((c) => c * 0.34), lm: shell.ceilUv(x0, z0) };
      if (i) flat(x0 - 0.004, x0 + 0.004, z0, z1, H - 0.0015, seam);
      if (k) flat(x0, x1, z0 - 0.004, z0 + 0.004, H - 0.0015, seam);
    }
  }
  return q.build();
}

/** A light panel is a touch brighter in the middle than at its rim, like a real diffuser. */
function panel(q, x0, x1, z0, z1, y, glow, white) {
  const inset = Math.min(x1 - x0, z1 - z0) * 0.16;
  const rim = 0.7;
  const tone = [glow * 0.965, glow, glow * 0.985];
  const o = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const n = [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x1 - inset, z1 - inset], [x0 + inset, z1 - inset]];
  const at = ([x, z]) => [x, y, z];
  q.add(n.map(at), { rgb: tone, lm: white });
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    q.add([at(o[i]), at(o[j]), at(n[j]), at(n[i])], { rgb: tone, lm: white, fade: [rim, rim, 1, 1] });
  }
}

/** Corridor walls, ceiling and strips, in world coordinates. The light map repeats along z. */
export function corridorGeometry(layout, bake) {
  const { dim: d, corridor } = layout;
  const half = d.corridorW / 2;
  const H = d.corridorH;
  const phase = layout.rooms[0].cz + STRIP.pitch / 2; // middle of a strip
  const u = (z) => (z - phase) / STRIP.pitch;
  const lit = (z) => 0.3 + 0.7 * smooth(corridor.minZ + 0.5, corridor.minZ + 7.5, z);
  const q = new QuadList();

  // Long surfaces are cut at every strip, so the slow fade towards the far end has vertices to live on.
  const cuts = [];
  for (let z = d.lobbyZ; z > corridor.minZ; z -= STRIP.pitch) cuts.push(z);
  cuts.push(corridor.minZ);

  const wall = (s, zLow, zHigh, y0, y1, rgb, out = 0, tone = [1, 1]) => {
    const x = s * (half - out);
    const lm = (z, y) => [u(z), bake.wallV(y)];
    const zs = [zHigh, ...cuts.filter((c) => c < zHigh && c > zLow), zLow];
    for (let i = 0; i < zs.length - 1; i++) {
      const [a, b] = s < 0 ? [zs[i], zs[i + 1]] : [zs[i + 1], zs[i]];
      q.add([[x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a]], {
        rgb, fade: [tone[0] * lit(a), tone[0] * lit(b), tone[1] * lit(b), tone[1] * lit(a)],
        lm: [lm(a, y0), lm(b, y0), lm(b, y1), lm(a, y1)], uv: [[a, y0], [b, y0], [b, y1], [a, y1]],
      });
    }
  };
  const skirt = lin('#aeb7b1');
  for (const s of [-1, 1]) {
    let top = d.lobbyZ;
    const doors = layout.rooms.filter((r) => r.s === s).map((r) => r.cz).sort((a, b) => b - a);
    for (const cz of [...doors, null]) {
      const low = cz === null ? corridor.minZ : cz + d.doorW / 2;
      wall(s, low, top, 0, H, WALL);
      wall(s, low + (cz === null ? 0 : 0.07), top - (top === d.lobbyZ ? 0 : 0.07), 0, 0.09, skirt, 0.012, [0.7, 1]);
      if (cz === null) break;
      wall(s, cz - d.doorW / 2, cz + d.doorW / 2, d.doorH, H, WALL);
      top = cz - d.doorW / 2;
    }
  }
  // Hairline joints between wall panels, one for every second strip, so the length can be felt.
  for (let z = phase + STRIP.pitch * 6.5; z > corridor.minZ; z -= STRIP.pitch * 2) {
    if (z > d.lobbyZ) continue;
    for (const s of [-1, 1]) {
      if (layout.rooms.some((r) => r.s === s && Math.abs(r.cz - z) < d.doorW / 2 + 0.1)) continue;
      const x = s * (half - 0.001);
      const [a, b] = s < 0 ? [z + 0.0025, z - 0.0025] : [z - 0.0025, z + 0.0025];
      q.add([[x, 0.09, a], [x, 0.09, b], [x, H, b], [x, H, a]], { rgb: WALL.map((c) => c * 0.5 * lit(z)), lm: [u(z), bake.wallV(1.2)] });
    }
  }
  // Ceiling and its strips.
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i + 1], cuts[i]];
    const lm = (x, z) => [u(z), bake.ceilV(x)];
    q.add([[-half, H, a], [half, H, a], [half, H, b], [-half, H, b]], { rgb: CEILING, fade: [lit(a), lit(a), lit(b), lit(b)], lm: [lm(-half, a), lm(half, a), lm(half, b), lm(-half, b)], uv: [[-half, a], [half, a], [half, b], [-half, b]] });
  }
  const first = phase + Math.floor((d.lobbyZ - STRIP.length / 2 - phase) / STRIP.pitch) * STRIP.pitch;
  for (let z = first; z - STRIP.length / 2 > corridor.minZ; z -= STRIP.pitch) {
    const w = STRIP.width / 2;
    const l = STRIP.length / 2;
    const y = H - 0.004;
    // Dark trim first, then the diffuser just under it.
    q.add([[-w - 0.018, y + 0.002, z - l - 0.018], [w + 0.018, y + 0.002, z - l - 0.018], [w + 0.018, y + 0.002, z + l + 0.018], [-w - 0.018, y + 0.002, z + l + 0.018]], { rgb: [0.42, 0.44, 0.43], lm: bake.whiteUv });
    panel(q, -w, w, z - l, z + l, y - 0.004, STRIP.glow * lit(z), bake.whiteUv);
  }
  // Far end.
  const e = corridor.minZ;
  q.add([[-half, 0, e], [half, 0, e], [half, H, e], [-half, H, e]], { rgb: WALL, fade: [0.3, 0.3, 0.42, 0.42], lm: [[0.5, bake.wallV(0)], [0.5, bake.wallV(0)], [0.5, bake.wallV(H)], [0.5, bake.wallV(H)]] });
  q.add([[-half, 0, e + 0.012], [half, 0, e + 0.012], [half, 0.09, e + 0.012], [-half, 0.09, e + 0.012]], { rgb: skirt, lm: [0.5, bake.wallV(1)], fade: [0.25, 0.25, 0.3, 0.3] });
  // Wall around the elevator doors. The steel surround covers the edge of the opening.
  const front = (x0, x1, y0, y1) => q.add([[x1, y0, d.lobbyZ], [x0, y0, d.lobbyZ], [x0, y1, d.lobbyZ], [x1, y1, d.lobbyZ]], { rgb: WALL, lm: [y0, y0, y1, y1].map((y) => [0.5, bake.wallV(y)]), uv: [[x1, y0], [x0, y0], [x0, y1], [x1, y1]] });
  front(-half, -0.75, 0, H);
  front(0.75, half, 0, H);
  front(-0.75, 0.75, d.doorH, H);
  return q.build();
}

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The corridor floor, cut in pieces so its light map can repeat. */
export function corridorFloorGeometry(layout, bake) {
  const { dim: d, corridor } = layout;
  const half = d.corridorW / 2;
  const phase = layout.rooms[0].cz + STRIP.pitch / 2;
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 2 * half;
    const z = p.getZ(i) > 0 ? d.lobbyZ : corridor.minZ;
    p.setXYZ(i, x, 0, z);
    g.attributes.uv.setXY(i, (z - phase) / STRIP.pitch, bake.floorV(x));
  }
  return g;
}

/** Dark door frames that line each opening, and the metal strip where floor meets carpet. */
export function doorFramesGeometry(layout) {
  const d = layout.dim;
  const parts = [];
  const deep = d.wallT + 0.044;
  const paint = { color: FRAME, rough: 0.38 };
  for (const r of layout.rooms) {
    const at = (g) => g.translate(r.door.x, 0, r.door.z);
    for (const s of [-1, 1]) {
      parts.push(finish(at(softBox(deep, d.doorH + 0.06, 0.09, 0.005).translate(0, (d.doorH + 0.06) / 2, s * (d.doorW / 2 + 0.015))), { ...paint, shade: (x, y) => 0.7 + 0.3 * smooth(0, 0.6, y) }));
    }
    parts.push(finish(at(softBox(deep, 0.09, d.doorW + 0.12, 0.005).translate(0, d.doorH + 0.015, 0)), paint));
    parts.push(finish(at(softBox(d.wallT + 0.02, 0.008, d.doorW, 0.003).translate(0, 0.002, 0)), { color: '#8d918e', rough: 0.35, metal: 1, shade: () => 0.8 }));
  }
  return merge(parts);
}

/** Where a room's sign hangs: a plate beside the door, and a small flag above it that can be read from far away. */
export function signGeometry(layout, room) {
  const d = layout.dim;
  const half = d.corridorW / 2;
  const s = room.s;
  const w = 0.44;
  const h = w * (224 / 768);
  const face = -s * Math.PI / 2; // turns a plane so it looks into the corridor
  const plateAt = (g, out) => g.rotateY(face).translate(s * (half - out), 1.56, room.cz + d.doorW / 2 + 0.16 + w / 2);
  const fw = 0.64;
  const fh = fw * (224 / 768);
  const fx = s * (half - 0.03 - fw / 2);
  const fy = 2.27;
  const faces = merge([
    plateAt(new THREE.PlaneGeometry(w, h), 0.0125),
    new THREE.PlaneGeometry(fw, fh).translate(fx, fy, room.cz + 0.0085),
    new THREE.PlaneGeometry(fw, fh).rotateY(Math.PI).translate(fx, fy, room.cz - 0.0085),
  ]);
  const rim = { color: '#0c1110', rough: 0.4 };
  const bodies = [
    finish(plateAt(slab(roundedRect(w + 0.012, h + 0.012, 0.006, 3), 0.012, 0.002, { seg: 1 }), 0.006), rim),
    finish(slab(roundedRect(fw + 0.012, fh + 0.012, 0.006, 3), 0.016, 0.002, { seg: 1 }).translate(fx, fy, room.cz), rim),
    finish(softBox(0.034, 0.05, 0.05, 0.004).translate(s * (half - 0.013), fy, room.cz), rim),
  ];
  return { faces, bodies };
}

/** The board on the wall opposite the door. */
export function boardGeometry(dim) {
  const w = 3.0;
  const h = w * (512 / 1280);
  const at = (g, out) => g.rotateY(-Math.PI / 2).translate(dim.roomW / 2 - out, 1.62, 0);
  return {
    face: at(new THREE.PlaneGeometry(w, h), 0.0315),
    frame: finish(at(slab(roundedRect(w + 0.05, h + 0.05, 0.012, 3), 0.03, 0.005, { seg: 2 }), 0.015), { color: '#d9dcd4', rough: 0.45 }),
  };
}

/** Framed landscapes on the blank stretches between doors. Not everywhere: an empty wall is part of the mood. */
export function paintingsGeometry(layout) {
  const d = layout.dim;
  const half = d.corridorW / 2;
  const w = 1.12;
  const h = 0.7;
  const spots = [{ s: -1, z: 3.4, art: 0 }, { s: 0, z: layout.corridor.minZ, art: 2 }];
  const rows = Math.ceil(layout.rooms.length / 2);
  for (let r = 0; r < rows; r++) {
    const z = layout.rooms[r * 2].cz - (d.roomD + d.roomGap) / 2;
    if (z - 2 > layout.corridor.minZ) spots.push({ s: r % 2 ? -1 : 1, z, art: (r + 1) % PAINTINGS });
  }
  const frames = [];
  const art = [];
  for (const { s, z, art: n } of spots) {
    // s = 0 is the one at the far end, the only thing to walk towards.
    const at = (g, out) => (s ? g.rotateY((-s * Math.PI) / 2).translate(s * (half - out), 1.5, z) : g.translate(0, 1.5, z + out));
    const bar = 0.05;
    const wood = { color: '#33241a', rough: 0.4 };
    for (const k of [-1, 1]) {
      frames.push(finish(at(softBox(w + bar * 2, bar, 0.04, 0.007, { seg: 2 }).translate(0, k * (h / 2 + bar / 2), 0), 0.022), wood));
      frames.push(finish(at(softBox(bar, h + 0.01, 0.04, 0.007, { seg: 2 }).translate(k * (w / 2 + bar / 2), 0, 0), 0.022), wood));
      frames.push(finish(at(softBox(w, 0.007, 0.012, 0.002).translate(0, k * (h / 2 - 0.0035), 0), 0.026), { color: '#a88a50', rough: 0.35, metal: 1 }));
      frames.push(finish(at(softBox(0.007, h, 0.012, 0.002).translate(k * (w / 2 - 0.0035), 0, 0), 0.026), { color: '#a88a50', rough: 0.35, metal: 1 }));
    }
    const picture = new THREE.PlaneGeometry(w, h);
    mapUv(picture, (x, y) => [x / w + 0.5, 1 - (n + 0.5 - y / h) / PAINTINGS]);
    art.push(at(picture, 0.014));
  }
  return { frames, art: merge(art) };
}

// ---------------------------------------------------------------- elevator

/** The car: steel panels with shadow gaps, a rail, a warm ceiling. Vertex colours carry the warm light. */
export function elevatorGeometry(layout) {
  const d = layout.dim;
  const w = d.elevatorW;
  const back = d.lobbyZ + d.elevatorD;
  const front = d.lobbyZ + d.wallT;
  const H = d.corridorH - 0.05;
  const steel = [];
  const plain = [];
  const warm = (x, y) => 0.4 + 0.6 * smooth(0, 1.7, y) - 0.12 * smooth(1.9, H, y);
  const metal = { color: '#c9b79a', rough: 0.3, metal: 0.94, shade: warm };
  const uvBrush = (g) => mapUv(g, (x, y, z, nx) => [(Math.abs(nx) > 0.5 ? z : x) * 1.4, y * 0.35]);
  const gap = 0.018;
  const sheet = (wide, high) => softBox(wide - gap, high - gap, 0.014, 0.004);
  const rowsY = [[0.12, 0.98], [0.98, H - 0.02]];
  for (const [y0, y1] of rowsY) {
    const cy = (y0 + y1) / 2;
    const n = 3;
    for (let i = 0; i < n; i++) {
      const pw = w / n;
      steel.push(uvBrush(finish(sheet(pw, y1 - y0).translate(-w / 2 + pw * (i + 0.5), cy, back - 0.014), metal)));
      const pd = (back - front) / n;
      for (const s of [-1, 1]) steel.push(uvBrush(finish(sheet(pd, y1 - y0).rotateY(Math.PI / 2).translate(s * (w / 2 - 0.014), cy, front + pd * (i + 0.5)), metal)));
    }
  }
  // Behind the shadow gaps, and the kick plate.
  const dark = { color: '#1b1712', rough: 0.7 };
  plain.push(finish(new THREE.PlaneGeometry(w, H).rotateY(Math.PI).translate(0, H / 2, back - 0.003), dark));
  for (const s of [-1, 1]) plain.push(finish(new THREE.PlaneGeometry(back - front, H).rotateY((-s * Math.PI) / 2).translate(s * (w / 2 - 0.003), H / 2, (front + back) / 2), dark));
  plain.push(finish(plate(roundedRect(w, back - d.lobbyZ, 0.001, 1), 0.012, 0.001, { seg: 1 }).translate(0, -0.004, (d.lobbyZ + back) / 2), { color: '#33302b', rough: 0.96 }));
  // Rail on three sides.
  const y = 0.92;
  const r = w / 2 - 0.075;
  const rail = { color: '#e6d6bd', rough: 0.16, metal: 1 };
  plain.push(finish(rod([-r, y, back - 0.075], [r, y, back - 0.075], 0.017, 0.017, 12), rail));
  for (const s of [-1, 1]) {
    plain.push(finish(rod([s * r, y, front + 0.12], [s * r, y, back - 0.075], 0.017, 0.017, 12), rail));
    for (const z of [front + 0.3, back - 0.3]) plain.push(finish(rod([s * r, y, z], [s * (w / 2 - 0.01), y, z], 0.009), rail));
  }
  // Ceiling: a dark raft with a warm light well.
  plain.push(finish(plate(roundedRect(w, back - front, 0.001, 1), 0.02, 0.002, { seg: 1 }).translate(0, H + 0.01, (front + back) / 2), { color: '#8a7a64', rough: 0.6 }));
  plain.push(finish(plate(roundedRect(w - 0.5, back - front - 0.5, 0.09, 6), 0.02, 0.006, { seg: 2 }).translate(0, H - 0.008, (front + back) / 2), { color: '#ffe0b0', rough: 1, shade: (x, yy, z, ny) => (ny < -0.5 ? 3 : 1.2) }));

  // Steel surround on the corridor side, a lintel, and the same around the opening inside.
  const jamb = { color: '#b0aba2', rough: 0.3, metal: 0.95 };
  for (const s of [-1, 1]) {
    steel.push(uvBrush(finish(softBox(0.13, d.doorH + 0.13, 0.03, 0.004).translate(s * (0.75 + 0.055), (d.doorH + 0.13) / 2, d.lobbyZ - 0.008), { ...jamb, shade: (x, yy) => 0.7 + 0.3 * smooth(0, 0.6, yy) })));
    steel.push(uvBrush(finish(softBox(0.02, d.doorH, 0.055, 0.003).translate(s * 0.752, d.doorH / 2, d.lobbyZ + 0.022), jamb)));
    steel.push(uvBrush(finish(softBox(w / 2 - 0.75 + 0.01, H, 0.03, 0.004).translate(s * (0.75 + (w / 2 - 0.75) / 2), H / 2, front), metal)));
  }
  steel.push(uvBrush(finish(softBox(1.76, 0.13, 0.03, 0.004).translate(0, d.doorH + 0.065, d.lobbyZ - 0.008), jamb)));
  steel.push(uvBrush(finish(softBox(1.52, 0.02, 0.18, 0.003).translate(0, d.doorH + 0.004, d.lobbyZ + 0.08), jamb)));
  steel.push(uvBrush(finish(softBox(1.5, H - d.doorH, 0.03, 0.004).translate(0, (H + d.doorH) / 2, front), metal)));
  plain.push(finish(softBox(1.5, 0.01, 0.17, 0.003).translate(0, 0.002, d.lobbyZ + 0.08), { color: '#9a9a94', rough: 0.35, metal: 1, shade: () => 0.7 }));
  // Call button beside the doors.
  plain.push(finish(slab(roundedRect(0.075, 0.2, 0.01, 4), 0.01, 0.003, { seg: 2 }).translate(1.04, 1.1, d.lobbyZ - 0.006), { color: '#c9ccca', rough: 0.3, metal: 1 }));
  plain.push(finish(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 20).rotateX(Math.PI / 2).translate(1.04, 1.07, d.lobbyZ - 0.013), { color: '#ffb45c', rough: 0.4, shade: () => 1.6 }));

  // Displays: above the doors outside, and inside.
  const show = merge([
    new THREE.PlaneGeometry(0.2, 0.075).rotateY(Math.PI).translate(0, d.doorH + 0.065, d.lobbyZ - 0.0242),
    new THREE.PlaneGeometry(0.2, 0.075).translate(0, d.doorH + 0.13, front + 0.0162),
  ]);
  return { steel: merge(steel), plain: merge(plain), show };
}

/** One door leaf, centred on its own middle. */
export function elevatorDoorGeometry(dim) {
  const g = finish(softBox(0.752, dim.doorH, 0.028, 0.004, { mid: [1, 4, 1] }), { color: '#b3aea4', rough: 0.3, metal: 0.95, shade: (x, y) => 0.55 + 0.45 * smooth(-1, 0.5, y) });
  mapUv(g, (x, y) => [x * 1.4, y * 0.35]);
  return g.translate(0, dim.doorH / 2 + 0.004, 0);
}
