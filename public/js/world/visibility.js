// Which rooms can the camera see? Rooms meet the corridor only through a door, so a room is visible when its
// door is on screen, and from inside another room only through that room's door as well. Plain math, no three.js.

/** Screen rectangle of a doorway as [x0, y0, x1, y1] in -1..1, or null when it is off screen. */
function doorOnScreen(m, { x, z, w, h }, close, out) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let behind = 0;
  for (let i = 0; i < 4; i++) {
    const pz = z + (i & 1 ? w / 2 : -w / 2);
    const py = i & 2 ? h : 0;
    const cw = m[3] * x + m[7] * py + m[11] * pz + m[15];
    if (cw < 0.05) { behind++; continue; }
    const cx = (m[0] * x + m[4] * py + m[8] * pz + m[12]) / cw;
    const cy = (m[1] * x + m[5] * py + m[9] * pz + m[13]) / cw;
    if (cx < x0) x0 = cx;
    if (cx > x1) x1 = cx;
    if (cy < y0) y0 = cy;
    if (cy > y1) y1 = cy;
  }
  if (behind === 4) return null;
  if (behind) {
    if (!close) return null; // far away and level with the camera's shoulders: out of view
    x0 = y0 = -1; x1 = y1 = 1; // standing in the doorway: assume it fills the view
  }
  if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return null;
  out[0] = x0; out[1] = y0; out[2] = x1; out[3] = y1;
  return out;
}

/**
 * A doorway is a short tunnel through the wall. From far down the corridor the view through it is closed by its own
 * depth. True when some straight line from (x, z) still gets through both of its ends.
 */
function throughDoor(room, x, z) {
  const near = room.door.x - room.s * 0.1;
  const far = room.door.x + room.s * 0.1;
  const a = Math.abs(near - x);
  const b = Math.abs(far - x);
  if ((near - x) * (far - x) <= 0 || Math.min(a, b) < 0.05) return true; // standing in it
  const lo = room.door.z - room.door.w / 2 + 0.03 - z;
  const hi = room.door.z + room.door.w / 2 - 0.03 - z;
  return Math.max(lo / a, lo / b) < Math.min(hi / a, hi / b);
}

/** How much of a room to draw: nothing, the big shapes, or everything. */
export const FAR = 1;
export const NEAR = 2;
const FULL_DETAIL = 7; // metres from the camera to the room's door

const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

export function createVisibility(layout) {
  const { rooms } = layout;
  const seen = new Uint8Array(rooms.length).fill(NEAR);
  const next = new Uint8Array(rooms.length);
  const own = [0, 0, 0, 0];
  const other = [0, 0, 0, 0];
  const state = { rooms: seen, corridor: true, inRoom: -1 };
  // Door frames stand out from the wall and are drawn with the corridor, so a room looks for a slightly bigger door.
  const frames = rooms.map(({ door, s }) => ({ x: door.x + s * 0.13, z: door.z, w: door.w + 0.4, h: door.h + 0.2 }));

  /** The room this point is in, or -1 for the corridor and the elevator. */
  const roomAt = (x, z) => {
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i].rect;
      const door = 0.08; // half a wall on the corridor side, a little slack where a camera may poke out elsewhere
      const x0 = rooms[i].s > 0 ? r.minX - door : r.minX - 0.5;
      const x1 = rooms[i].s > 0 ? r.maxX + 0.5 : r.maxX + door;
      if (x > x0 && x < x1 && z > r.minZ - 0.5 && z < r.maxZ + 0.5) return i;
    }
    return -1;
  };

  let cameraX = 0;
  let cameraZ = 0;
  const distance = (i) => Math.hypot(rooms[i].door.x - cameraX, rooms[i].door.z - cameraZ);
  const level = (i) => (distance(i) < FULL_DETAIL ? NEAR : FAR);

  /** viewProjection: 16 numbers, column major. Returns true when something changed. */
  state.update = (viewProjection, x, z) => {
    const here = roomAt(x, z);
    cameraX = x;
    cameraZ = z;
    state.inRoom = here;
    next.fill(0);
    let corridor = true;
    const test = (i, out) => throughDoor(rooms[i], x, z) && doorOnScreen(viewProjection, rooms[i].door, distance(i) < 3, out);
    if (here < 0) {
      for (let i = 0; i < rooms.length; i++) if (test(i, other)) next[i] = level(i);
    } else {
      next[here] = NEAR;
      corridor = !!doorOnScreen(viewProjection, frames[here], distance(here) < 3, own);
      if (corridor && test(here, own)) {
        // Doors on the same side lie in the same wall, so only the opposite side can line up with ours.
        for (let i = 0; i < rooms.length; i++) if (rooms[i].s !== rooms[here].s && test(i, other) && overlap(own, other)) next[i] = level(i);
      }
    }
    let changed = corridor !== state.corridor;
    state.corridor = corridor;
    for (let i = 0; i < rooms.length; i++) if (seen[i] !== next[i]) { seen[i] = next[i]; changed = true; }
    return changed;
  };
  return state;
}
