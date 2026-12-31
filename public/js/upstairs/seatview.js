// The camera while you sit. It goes around you on a string: drag to go round, scroll to come closer. From behind you it looks
// at the screen as much as at you, from the side and from the front only at you. No three.js in here, so it can be tested.
import { ULTRAWIDE, smooth } from './plan.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round = (a) => a - TAU * Math.round(a / TAU);

/** Where V takes you, one after the other. yaw 0 is behind you, a quarter turn is to your right. */
export const ANGLES = [
  { name: 'shoulder', yaw: 0.62, pitch: 0.2, dist: 1.5 },
  { name: 'side', yaw: 1.22, pitch: 0.13, dist: 1.35 },
  { name: 'front', yaw: -2.5, pitch: 0.1, dist: 1 },
  { name: 'wide' }, // all your screens, from behind the chair
  { name: 'eyes' },
];
const NEAR = 0.5;
const FAR = 3.4;
const LOW = -0.32;
const HIGH = 1.15;
const PANE = { z: ULTRAWIDE.z + 0.13, half: ULTRAWIDE.w / 2 + 0.12, top: ULTRAWIDE.y + ULTRAWIDE.h / 2 + 0.07 }; // the wide screen, with room for the camera
const DESK_TOP = 0.735;

/** How far along the string the camera can go before it is in the wide screen. */
export function stringTo(focus, yaw, pitch, dist) {
  const dx = Math.sin(yaw) * Math.cos(pitch);
  const dz = Math.cos(yaw) * Math.cos(pitch);
  if (dz >= 0) return dist;
  const t = (PANE.z - focus.z) / dz; // where it meets the plane of the glass
  if (t > dist || Math.abs(focus.x + dx * t - ULTRAWIDE.x) > PANE.half || focus.y + Math.sin(pitch) * t > PANE.top) return dist;
  return Math.max(NEAR * 0.6, t);
}

export function createSeatView() {
  let at = 0; // which of ANGLES
  const goal = { yaw: ANGLES[0].yaw, pitch: ANGLES[0].pitch, dist: ANGLES[0].dist };
  const now = { ...goal };
  const eye = { x: 0, y: 0, z: 0 };
  const look = { x: 0, y: 0, z: 0 };
  const focus = { x: 0, y: 0, z: 0 };
  const pull = { x: 0, y: 0, z: 0 }; // the head, a little later

  return {
    eye, look,
    get name() { return ANGLES[at].name; },
    /** The camera is on the string. Otherwise main.js has it. */
    get isRound() { return 'yaw' in ANGLES[at]; },
    get yaw() { return now.yaw; },
    set(name) {
      at = Math.max(0, ANGLES.findIndex((a) => a.name === name));
      if (this.isRound) { const { yaw, pitch, dist } = ANGLES[at]; Object.assign(goal, { pitch, dist, yaw: now.yaw + round(yaw - now.yaw) }); }
      return ANGLES[at].name;
    },
    next() { return this.set(ANGLES[(at + 1) % ANGLES.length].name); },
    /** At once, without going there. */
    jump() { Object.assign(now, goal); pull.x = NaN; },
    turn(yaw, pitch) { goal.yaw += yaw; goal.pitch = clamp(goal.pitch + pitch, LOW, HIGH); },
    /** by: 1 is once as far away again. */
    zoom(by) { goal.dist = clamp(goal.dist * Math.exp(by), NEAR, FAR); },
    /** head: where your head is. aside: how much of the picture, 0..1, is covered on the right. wide: width by height of the picture. */
    update(dt, head, { aside = 0, wide = 1.6, fov = 1.01 } = {}) {
      const k = 1 - Math.exp(-dt * 7);
      for (const key of ['yaw', 'pitch', 'dist']) now[key] += (goal[key] - now[key]) * k;
      const h = Number.isNaN(pull.x) ? 1 : 1 - Math.exp(-dt * 5);
      if (h === 1) pull.x = 0;
      for (const key of ['x', 'y', 'z']) pull[key] += (head[key] - pull[key]) * h;
      const behind = ((1 + Math.cos(now.yaw)) / 2) ** 1.6 * smooth(0.5, 1.3, now.dist); // close by, you are what it looks at
      focus.x = pull.x + (ULTRAWIDE.x - pull.x) * behind * 0.5;
      focus.y = pull.y - 0.05 + (ULTRAWIDE.y - pull.y) * behind * 0.5;
      focus.z = pull.z + (ULTRAWIDE.z - pull.z) * behind * 0.42;
      const dist = stringTo(focus, now.yaw, now.pitch, now.dist);
      const flat = Math.cos(now.pitch) * dist;
      eye.x = focus.x + Math.sin(now.yaw) * flat;
      eye.z = focus.z + Math.cos(now.yaw) * flat;
      eye.y = Math.max(eye.z < -15.8 ? DESK_TOP + 0.14 : 0.4, focus.y + Math.sin(now.pitch) * dist);
      // You are in the middle of what the directory leaves free.
      const off = Math.tan(fov / 2) * wide * aside * dist;
      look.x = focus.x + Math.cos(now.yaw) * off;
      look.y = focus.y;
      look.z = focus.z - Math.sin(now.yaw) * off;
    },
  };
}
