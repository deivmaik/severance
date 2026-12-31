// The floor plan, as plain data. No three.js in here, so it can be tested in Node.
//
// Units are metres. y is up. A person or camera with heading `ry` faces
// (sin ry, 0, cos ry), so ry = 0 looks towards +z and ry = PI looks towards -z.

export const DIM = {
  roomW: 17, // along x, away from the corridor
  roomD: 15, // along z, along the corridor
  roomGap: 2,
  roomH: 2.75,
  corridorW: 2.6,
  corridorH: 2.45,
  wallT: 0.16,
  doorW: 1.6,
  doorH: 2.1,
  lobbyZ: 10, // where the elevator doors are
  elevatorD: 2.1,
  elevatorW: 2.2,
  firstRoomZ: -3, // the corridor is empty between the elevator and here
  deskW: 1.5,
  deskD: 0.78,
  deskH: 0.735,
  partitionH: 1.22,
  seatBack: 0.42, // chair centre to desk edge
};

const box = (minX, maxX, minZ, maxZ, tag) => ({
  minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX),
  minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), tag,
});

/** departments: [{ id, name }] in a stable order. Always returns at least one room. */
export function buildLayout(departments) {
  const list = departments.length ? departments : [{ id: 'empty', name: 'Unassigned' }];
  const D = DIM;
  const half = D.corridorW / 2;
  const rooms = [];
  const walls = []; // { minX, maxX, minZ, maxZ, h, tag }
  const colliders = [];
  const rows = Math.ceil(list.length / 2);
  const endZ = D.firstRoomZ - rows * (D.roomD + D.roomGap) - 1;

  const wall = (minX, maxX, minZ, maxZ, h, tag) => {
    const w = { ...box(minX, maxX, minZ, maxZ, tag), h };
    walls.push(w);
    colliders.push(w);
  };

  const doorSpans = { left: [], right: [] };

  list.forEach((dept, i) => {
    const side = i % 2 === 0 ? 'left' : 'right';
    const s = side === 'left' ? -1 : 1; // the room lies towards s * x
    const row = Math.floor(i / 2);
    const cz = D.firstRoomZ - D.roomD / 2 - row * (D.roomD + D.roomGap);
    const nearX = s * (half + D.wallT); // inside face of the corridor-side wall
    const farX = nearX + s * D.roomW;
    const cx = (nearX + farX) / 2;
    const room = {
      id: dept.id, name: dept.name, index: i, side, s, cx, cz,
      rect: box(nearX, farX, cz - D.roomD / 2, cz + D.roomD / 2),
      door: { x: s * (half + D.wallT / 2), z: cz, w: D.doorW, h: D.doorH },
      inside: { x: nearX + s * 1.1, z: cz },
      outside: { x: 0, z: cz },
      pods: [], seats: [],
    };
    doorSpans[side].push([cz - D.doorW / 2, cz + D.doorW / 2]);

    // The three walls that are not shared with the corridor.
    const t = D.wallT;
    const r = room.rect;
    wall(farX, farX + s * t, r.minZ - t, r.maxZ + t, D.roomH, 'room');
    wall(nearX, farX, r.minZ - t, r.minZ, D.roomH, 'room');
    wall(nearX, farX, r.maxZ, r.maxZ + t, D.roomH, 'room');

    // Two by two pods of four desks, floating in a lot of empty carpet.
    let n = 0;
    for (const u of [4.3, 9.6]) {
      for (const pz of [-3.5, 3.5]) {
        const px = nearX + s * u;
        const pod = { id: `${dept.id}/pod${room.pods.length}`, x: px, z: cz + pz };
        room.pods.push(pod);
        colliders.push(box(px - D.deskD - 0.02, px + D.deskD + 0.02, pod.z - D.deskW - 0.05, pod.z + D.deskW + 0.05, 'pod'));
        for (const fx of [-1, 1]) { // which way this person looks along x
          for (const dz of [-1, 1]) {
            room.seats.push(makeSeat({
              id: `${dept.id}/s${n++}`, roomId: dept.id, podId: pod.id, kind: 'desk',
              deskX: px - fx * (D.deskD / 2 + 0.02), deskZ: pod.z + dz * (D.deskW / 2 + 0.02), fx,
              side: dz,
            }));
          }
        }
      }
    }
    // Managers sit along the far wall and look back at the room.
    [0, -4.6, 4.6].forEach((mz, k) => {
      const dx = nearX + s * 14;
      const fx = -s;
      room.seats.push(makeSeat({
        id: `${dept.id}/m${k}`, roomId: dept.id, podId: null, kind: 'manager',
        deskX: dx, deskZ: cz + mz, fx, side: k === 1 ? -1 : 1,
      }));
      colliders.push(box(dx - 0.45, dx + 0.45, cz + mz - 0.92, cz + mz + 0.92, 'managerDesk'));
    });
    for (const seat of room.seats) {
      colliders.push(box(seat.x - 0.24, seat.x + 0.24, seat.z - 0.26, seat.z + 0.26, 'chair'));
    }
    rooms.push(room);
  });

  // Corridor side walls, cut where the doors are.
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? -1 : 1;
    let z = D.lobbyZ;
    const spans = doorSpans[side].sort((a, b) => b[0] - a[0]);
    for (const [lo, hi] of spans) {
      wall(s * half, s * (half + D.wallT), hi, z, D.roomH, 'corridor');
      z = lo;
    }
    wall(s * half, s * (half + D.wallT), endZ, z, D.roomH, 'corridor');
  }
  wall(-half - D.wallT, half + D.wallT, endZ - D.wallT, endZ, D.corridorH, 'corridorEnd');

  // Elevator: a small open box at the start of the corridor.
  const ew = D.elevatorW / 2;
  const ez = D.lobbyZ + D.elevatorD;
  wall(-half - D.wallT, -0.75, D.lobbyZ, D.lobbyZ + D.wallT, D.corridorH, 'elevatorFront');
  wall(0.75, half + D.wallT, D.lobbyZ, D.lobbyZ + D.wallT, D.corridorH, 'elevatorFront');
  wall(-ew - D.wallT, -ew, D.lobbyZ, ez, D.corridorH, 'elevator');
  wall(ew, ew + D.wallT, D.lobbyZ, ez, D.corridorH, 'elevator');
  wall(-ew - D.wallT, ew + D.wallT, ez, ez + D.wallT, D.corridorH, 'elevator');

  return {
    dim: D, rooms, walls, colliders,
    corridor: box(-half, half, endZ, D.lobbyZ),
    elevator: { ...box(-ew, ew, D.lobbyZ, ez), exit: { x: 0, z: D.lobbyZ + 1 } },
    spawn: { x: 0, z: D.lobbyZ + 0.9, ry: Math.PI },
    bounds: box(-half - D.roomW - 1, half + D.roomW + 1, endZ - 1, ez + 1),
    key: list.map((d) => d.id).join('|'),
  };
}

function makeSeat({ id, roomId, podId, kind, deskX, deskZ, fx, side }) {
  const D = DIM;
  const x = deskX - fx * (D.deskD / 2 + D.seatBack - 0.1);
  const ry = fx > 0 ? Math.PI / 2 : -Math.PI / 2;
  return {
    id, roomId, podId, kind,
    x, z: deskZ, ry, // the chair, and the way the person faces
    desk: { x: deskX, z: deskZ, ry, w: kind === 'manager' ? 1.8 : D.deskW, d: kind === 'manager' ? 0.86 : D.deskD, h: D.deskH },
    // Hinge line of the laptop, close enough for seated hands to reach the keys. The screen faces the person.
    laptop: { x: deskX - fx * 0.12, y: D.deskH, z: deskZ, ry: ry + Math.PI },
    stand: { x: x - fx * 0.7, z: deskZ }, // where they step to when they leave the chair
    visit: { x: x - fx * 0.55, z: deskZ + side * 0.62, ry: Math.atan2(fx * 0.9, -side * 0.62) }, // where a manager looks over a shoulder
  };
}

/**
 * Give every agent a seat and keep it for as long as nothing forces a move.
 * agents: [{ id, departmentId, parentId, isOrchestrator }]
 * prev:   Map(agentId -> seatId) from the last call
 * Returns { seats: Map(agentId -> seat), overflow: Map(roomId -> agentId[]) }
 */
export function assignSeats(layout, agents, prev = new Map()) {
  const seats = new Map();
  const overflow = new Map();
  const taken = new Set();
  const byId = new Map(layout.rooms.flatMap((r) => r.seats.map((s) => [s.id, s])));
  const fits = (a, s) => s && s.roomId === a.departmentId && (s.kind === 'manager') === !!a.isOrchestrator;

  for (const a of agents) {
    const s = byId.get(prev.get(a.id));
    if (fits(a, s) && !taken.has(s.id)) { seats.set(a.id, s); taken.add(s.id); }
  }
  // Managers first, then main sessions, then helpers, so helpers can sit near their boss.
  const rank = (a) => (a.isOrchestrator ? 0 : a.parentId ? 2 : 1);
  const waiting = agents.filter((a) => !seats.has(a.id)).sort((a, b) => rank(a) - rank(b));
  for (const a of waiting) {
    const room = layout.rooms.find((r) => r.id === a.departmentId) || layout.rooms[0];
    const free = room.seats.filter((s) => !taken.has(s.id));
    let options = free.filter((s) => (s.kind === 'manager') === !!a.isOrchestrator);
    if (!options.length) options = free;
    const before = options.find((s) => s.id === prev.get(a.id)); // a fourth manager keeps their normal desk
    if (before) { seats.set(a.id, before); taken.add(before.id); continue; }
    if (!options.length) {
      if (!overflow.has(room.id)) overflow.set(room.id, []);
      overflow.get(room.id).push(a.id);
      continue;
    }
    const boss = a.parentId && seats.get(a.parentId);
    // Without a boss to sit near, new people start by the door, in the emptiest pod.
    const crowd = (s) => room.seats.filter((o) => o.podId && o.podId === s.podId && taken.has(o.id)).length;
    const score = (s) => (boss ? Math.hypot(s.x - boss.x, s.z - boss.z) : crowd(s) * 10 + room.seats.indexOf(s) * 0.1);
    const seat = options.reduce((best, s) => (score(s) < score(best) ? s : best));
    seats.set(a.id, seat);
    taken.add(seat.id);
  }
  return { seats, overflow };
}

/** Push a circle out of every wall and desk it overlaps. */
export function resolveCollision(layout, x, z, radius = 0.27) {
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const c of layout.colliders) {
      if (x < c.minX - radius || x > c.maxX + radius || z < c.minZ - radius || z > c.maxZ + radius) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      let dx = x - nx;
      let dz = z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      hit = true;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * radius;
        z = nz + (dz / d) * radius;
      } else { // centre is inside the box: leave by the nearest face
        const out = [[c.minX - radius - x, 0], [c.maxX + radius - x, 0], [0, c.minZ - radius - z], [0, c.maxZ + radius - z]];
        [dx, dz] = out.reduce((a, b) => (Math.abs(a[0] + a[1]) <= Math.abs(b[0] + b[1]) ? a : b));
        x += dx;
        z += dz;
      }
    }
    if (!hit) break;
  }
  return { x, z };
}

/** True when nothing solid lies between two points, for a walker of this radius. */
export function clearLine(layout, a, b, radius = 0.2) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  for (const c of layout.colliders) {
    let t0 = 0;
    let t1 = 1;
    let miss = false;
    for (const [p, d, lo, hi] of [[a.x, dx, c.minX - radius, c.maxX + radius], [a.z, dz, c.minZ - radius, c.maxZ + radius]]) {
      if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) { miss = true; break; } continue; }
      let u = (lo - p) / d;
      let v = (hi - p) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u);
      t1 = Math.min(t1, v);
      if (t0 >= t1) { miss = true; break; }
    }
    if (!miss) return false;
  }
  return true;
}

const CELL = 0.3;

/** A* over a coarse grid, then the corners are pulled tight. Built once per layout. */
export function createNav(layout, radius = 0.2) {
  const { bounds } = layout;
  const cols = Math.ceil((bounds.maxX - bounds.minX) / CELL);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / CELL);
  const blocked = new Uint8Array(cols * rows);
  const at = (cx, cz) => cz * cols + cx;
  const px = (cx) => bounds.minX + (cx + 0.5) * CELL;
  const pz = (cz) => bounds.minZ + (cz + 0.5) * CELL;
  for (const c of layout.colliders) {
    const x0 = Math.max(0, Math.ceil((c.minX - radius - bounds.minX) / CELL - 0.5));
    const x1 = Math.min(cols - 1, Math.floor((c.maxX + radius - bounds.minX) / CELL - 0.5));
    const z0 = Math.max(0, Math.ceil((c.minZ - radius - bounds.minZ) / CELL - 0.5));
    const z1 = Math.min(rows - 1, Math.floor((c.maxZ + radius - bounds.minZ) / CELL - 0.5));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) blocked[at(x, z)] = 1;
  }
  const nearest = (p) => {
    const cx = Math.max(0, Math.min(cols - 1, Math.floor((p.x - bounds.minX) / CELL)));
    const cz = Math.max(0, Math.min(rows - 1, Math.floor((p.z - bounds.minZ) / CELL)));
    for (let r = 0; r < 12; r++) {
      let best = -1;
      let bestD = Infinity;
      for (let z = cz - r; z <= cz + r; z++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue;
          if (x < 0 || z < 0 || x >= cols || z >= rows || blocked[at(x, z)]) continue;
          const d = Math.hypot(px(x) - p.x, pz(z) - p.z);
          if (d < bestD) { bestD = d; best = at(x, z); }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  };

  function findPath(from, to) {
    const start = nearest(from);
    const goal = nearest(to);
    if (start < 0 || goal < 0) return [{ x: to.x, z: to.z }];
    const g = new Float32Array(cols * rows).fill(Infinity);
    const came = new Int32Array(cols * rows).fill(-1);
    const gx = goal % cols;
    const gz = (goal / cols) | 0;
    const h = (i) => {
      const dx = Math.abs((i % cols) - gx);
      const dz = Math.abs(((i / cols) | 0) - gz);
      return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
    };
    const heap = [[h(start), start]];
    g[start] = 0;
    const push = (n) => {
      heap.push(n);
      let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          let m = i;
          const l = 2 * i + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    const done = new Uint8Array(cols * rows);
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (done[cur]) continue;
      done[cur] = 1;
      const cx = cur % cols;
      const cz = (cur / cols) | 0;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
          const n = at(nx, nz);
          if (blocked[n]) continue;
          if (dx && dz && (blocked[at(cx + dx, cz)] || blocked[at(cx, cz + dz)])) continue; // no corner cutting
          const cost = g[cur] + (dx && dz ? 1.4142 : 1);
          if (cost < g[n]) { g[n] = cost; came[n] = cur; push([cost + h(n), n]); }
        }
      }
    }
    if (came[goal] < 0 && goal !== start) return null;
    const cells = [];
    for (let i = goal; i >= 0; i = came[i]) cells.push({ x: px(i % cols), z: pz((i / cols) | 0) });
    cells.reverse();
    const path = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !clearLine(layout, cells[i], cells[j], radius * 0.9)) j--;
      path.push(cells[j]);
      i = j;
    }
    path.push({ x: to.x, z: to.z });
    return path;
  }
  return { findPath };
}
