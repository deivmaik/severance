// Sitting down like a person does: the chair turns to the side you come from, you sit, and it turns back to the desk with
// you in it. Standing up is the same the other way round.
import { ARC, SEAT, smooth } from './plan.js';

const TURN = 1.25; // how far the chair turns to you, in radians
const FRONT = 0.6; // metres from the middle of the chair to where you stand before it
const BESIDE = 1.75; // from this far around the chair, in radians from straight ahead, neither desk nor screens are in the way
const DOWN = 1.5; // seconds
const UP = 0.75;

/** The way to the chair from x, z. side: 1 is the right one, east. */
export function wayToChair(x, z) {
  const side = x < SEAT.x ? -1 : 1;
  const ry = SEAT.ry - side * TURN;
  const path = [{ x: SEAT.x + Math.sin(ry) * FRONT, z: SEAT.z + Math.cos(ry) * FRONT }];
  const angle = Math.abs(Math.atan2(x - SEAT.x, SEAT.z - z));
  if (angle > Math.PI / 2) path.unshift({ x: SEAT.x + side * 0.78, z: SEAT.z + 0.2 }); // around it, not through it
  else { // behind the desk, or behind the screens: in a circle around them
    const away = Math.hypot(x - SEAT.x, z - SEAT.z);
    const r = away < ARC.r ? Math.min(Math.max(away, 2.5), ARC.r - 0.6) : Math.max(away, ARC.r + 0.6);
    const steps = Math.ceil((BESIDE - angle) / 0.3);
    for (let i = 0; i < steps; i++) { const a = side * (BESIDE - i * 0.3); path.unshift({ x: SEAT.x + Math.sin(a) * r, z: SEAT.z - Math.cos(a) * r }); }
  }
  return { side, ry, path };
}

/** chair: the group that turns. me: your figure. */
export function createSitting({ chair, me }) {
  let side = 1;
  let isTurned = false; // towards you
  let turn = 0; // 0 faces the desk, 1 faces you
  let k = 0; // 0 stands before the chair, 1 sits at the desk
  let way = 0; // 1 down, -1 up
  const from = { x: 0, z: 0 };

  return {
    /** You are in the chair, or on your way into or out of it: it moves you, your keys do not. */
    get holds() { return k > 0 || way > 0; },
    get isDown() { return way > 0 || (k > 0 && way === 0); },
    /** You sit at the desk and nothing moves any more. */
    get isSeated() { return k === 1 && way === 0; },
    get isMoving() { return way !== 0 || (isTurned ? turn < 1 : turn > 0); },
    /** Turns the chair to you and says how to get there. Call down() when you are there. */
    come(player) {
      const to = wayToChair(player.x, player.z);
      side = to.side;
      isTurned = true;
      return to;
    },
    /** You changed your mind on the way. */
    forget() { if (!k && way <= 0) isTurned = false; },
    down(player) {
      from.x = player.x;
      from.z = player.z;
      way = 1;
      me.setPose('sit_idle', { fade: 0.8 });
      me.setSpeed(0);
    },
    up() {
      if (way < 0) return;
      const { path } = wayToChair(SEAT.x + side * 0.1, SEAT.z);
      Object.assign(from, path[0]);
      way = -1;
    },
    /** No movement: you sit there, or you do not. For example after the page was loaded again. */
    be(sits) {
      k = sits ? 1 : 0;
      way = turn = 0;
      isTurned = false;
      me.setPose(sits ? 'sit_idle' : 'stand', { fade: 0 });
    },
    update(dt, player) {
      if (way) {
        k = Math.max(0, Math.min(1, k + (way * dt) / (way > 0 ? DOWN : UP)));
        if (way < 0 && k < 0.62) me.setPose('stand', { fade: 0.45 });
        if (k === 0 || k === 1) { way = 0; isTurned = false; }
      }
      if (k > 0) turn = 1 - smooth(0.4, 1, k);
      else turn = Math.max(0, Math.min(1, turn + (isTurned ? dt : -dt) / 0.5));
      const ry = SEAT.ry - side * TURN * (k > 0 ? turn : smooth(0, 1, turn));
      chair.rotation.y = ry;
      if (!k) return;
      const on = smooth(0, 0.55, k);
      player.x = from.x + (SEAT.x - from.x) * on;
      player.z = from.z + (SEAT.z - from.z) * on;
      const off = Math.atan2(Math.sin(ry - player.ry), Math.cos(ry - player.ry));
      player.ry += off * (k === 1 ? 1 : Math.min(1, dt * 9));
    },
  };
}
