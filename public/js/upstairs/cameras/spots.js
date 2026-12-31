// Where the camera at each desk hangs and what it looks at. Plain math, so it can be tested in Node.
//
// Every camera hangs behind its person, over one shoulder, above everybody who sits and above the dividers. The person
// fills one side of the picture and the laptop the other, turned towards the lens.
import { DIM } from '../../layout.js';
import { pickProps } from '../../world/props.js';
import { hash } from '../../world/geo.js';

export const LENS = { fov: 33, aspect: 2, near: 0.15, far: 26 };
const BACK = 0.38; // metres behind the chair
const ASIDE = 0.92;
const HEIGHT = 1.78;
const AIM = { ahead: 0.5, y: 0.94 }; // between the person and the lid
const WIDE = { fov: 11, y: 0.21 }; // zoomed out and up by this much, a raised hand is in the picture too
const ZOOM = 1.6; // seconds

const PAN = 0.03; // radians to each side
const SULK = { after: 45, every: 64, lasts: 4.6 }; // seconds without anything to see, between two sulks, and how long one takes

/**
 * at: the camera, to: what it looks at, away: what it looks at when it is bored, seed: so no two cameras move together.
 * nods: there is no plant to look at, so its head sinks until it wakes up again.
 */
export function spotFor(seat) {
  const fx = Math.sin(seat.ry); // desks face along x
  // A manager who comes to look stands at one shoulder (see visit in layout.js), so the camera takes the other one.
  const side = -Math.sign(seat.visit.z - seat.z);
  const plant = pickProps(seat).find((p) => p.name === 'plant');
  return {
    at: { x: seat.x - fx * BACK, y: HEIGHT, z: seat.z + side * ASIDE },
    to: { x: seat.x + fx * AIM.ahead, y: AIM.y, z: seat.z },
    nods: !plant,
    away: plant
      ? { x: seat.desk.x + plant.z * fx, y: DIM.deskH + 0.12, z: seat.desk.z - plant.x * fx }
      : { x: seat.x - fx * 0.1, y: 0, z: seat.z + side * 0.62 },
    seed: hash(seat.id, 77),
  };
}

const smooth = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** How far the camera has turned away out of boredom, 0..1. It drifts off slowly and comes back with a start. */
export function boredom(seed, time, quietFor) {
  if (quietFor < SULK.after) return 0;
  const t = (time + seed * SULK.every) % SULK.every;
  return smooth(t / 1.4) * (1 - smooth((t - SULK.lasts) / 0.18));
}

/** How far the camera is zoomed out, 0..1, `dt` seconds after it was `wide`. It makes room for the hand of someone who asks. */
export const zoomed = (wide, asks, dt) => (asks ? Math.min(1, wide + dt / ZOOM) : Math.max(0, wide - dt / ZOOM));
export const fovOf = (wide) => LENS.fov + WIDE.fov * smooth(wide);

/** The point the camera looks at right now, written into `out`. quietFor: seconds since anything happened at this desk. */
export function aim(spot, time, quietFor, wide, out) {
  const { at, to, away, seed } = spot;
  // It swings to one side, rests, and swings back.
  const swing = Math.max(-1, Math.min(1, Math.sin(time * 0.33 + seed * 40) * 1.6)) * PAN;
  const dx = to.x - at.x;
  const dz = to.z - at.z;
  const k = boredom(seed, time, quietFor);
  const x = at.x + dx * Math.cos(swing) - dz * Math.sin(swing);
  const z = at.z + dz * Math.cos(swing) + dx * Math.sin(swing);
  out.x = x + (away.x - x) * k;
  const y = to.y + WIDE.y * smooth(wide);
  out.y = y + (away.y - y) * k;
  out.z = z + (away.z - z) * k;
  return out;
}
