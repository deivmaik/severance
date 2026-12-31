// What keeps walking smooth: springs for the camera, room for the camera before a wall is there, and even steps in time.

/**
 * One number that follows a goal without ever changing speed abruptly (a critically damped spring).
 * `time` is about how long it takes to get there. The same result at 50, 60, 100 or 120 frames a second.
 */
export class Spring {
  constructor(value = 0) { this.value = value; this.speed = 0; }

  to(goal, time, dt) {
    const w = 2 / Math.max(1e-4, time);
    const e = Math.exp(-w * dt);
    const off = this.value - goal;
    const push = (this.speed + w * off) * dt;
    this.speed = (this.speed - w * push) * e;
    this.value = goal + (off + push) * e;
    return this.value;
  }

  set(value) { this.value = value; this.speed = 0; return value; }
}

/** The part of the way that is left after `dt`, for easing that does not depend on the frame rate. */
export const ease = (perSecond, dt) => 1 - Math.exp(-perSecond * dt);

const SIDES = [0.14, 0.3, 0.5, 0.74]; // radians to the left and right of where the camera is
const AHEAD = 0.28; // seconds: where you will be in a moment

/**
 * How far (0..1) the camera may be behind you. It feels to both sides and a moment ahead, so it starts to come closer
 * before a wall is between you and it, and never has to jump.
 * clear(dx, dz, angle): how far the way is free from the point dx, dz away from you, with the camera turned by `angle`.
 */
export function room(clear, vx, vz) {
  let open = clear(0, 0, 0);
  open = Math.min(open, soften(clear(vx * AHEAD, vz * AHEAD, 0), 0.35));
  for (const a of SIDES) {
    const k = (a / 0.9) ** 1.4;
    open = Math.min(open, soften(clear(0, 0, a), k), soften(clear(0, 0, -a), k));
  }
  return open;
}
const soften = (t, k) => t + (1 - t) * k;

/**
 * Even steps in time. A screen shows a new picture every `beat` milliseconds. While you move we draw on each of them, or
 * on every second one if the laptop cannot keep up: an even 50 looks smoother than a 100 with holes in it.
 */
export class Pace {
  constructor() {
    this.forget();
    this.lastTick = 0;
    this.usual = 1000 / 60;
    this.drawn = 0;
    this.late = 0;
    this.patience = 15000; // before it tries to go faster again; longer each time that fails
    this.since = 0;
    this.raised = -1e9;
  }

  /** The window may be on another screen now. */
  forget() {
    this.beat = 1000 / 60;
    this.isKnown = false;
    this.every = 1;
    this.seen = [];
  }

  /** Call on every animation frame, also when nothing is drawn. */
  tick(t) {
    const gap = t - this.lastTick;
    this.lastTick = t;
    if (gap < 3 || gap > 60) return;
    this.seen.push(gap);
    if (this.seen.length < 24) return;
    const sorted = this.seen.sort((a, b) => a - b);
    const beat = sorted[Math.floor(sorted.length * 0.3)]; // late ones are at the end
    this.seen = [];
    // Slower than before is not another screen, that is a laptop that cannot keep up.
    if (!this.isKnown || beat < this.beat - 0.4) { this.beat = beat; this.isKnown = true; this.late = 0; this.drawn = 0; }
  }

  /** Milliseconds between two pictures. Never more than 125 a second. */
  get step() { return this.beat * Math.max(this.every, Math.ceil(7.6 / this.beat)); }

  isDue(gap) { return gap >= this.step - this.beat * 0.4; }

  /** The time to move everything by. A single late picture must not make you jump; a slow laptop must not mean slow motion. */
  time(gap, isFirst) {
    const { step } = this;
    if (isFirst) { this.usual = step; return step; }
    const most = Math.max(this.usual * 1.6, step * 1.5);
    this.usual += (Math.min(gap, 250) - this.usual) * 0.12;
    const even = Math.round(gap / this.beat) * this.beat; // the clock of the page jitters, the screen does not
    return Math.min(Math.abs(even - gap) < this.beat * 0.3 ? even : gap, most);
  }

  /** After each picture while you move. Says 'slower', 'faster' or nothing; the caller changes `every` or the picture size. */
  judge(gap, t) {
    this.drawn++;
    if (gap > this.step + this.beat * 0.6 || gap > this.step * 1.5) this.late++;
    if (this.drawn < 50) return null;
    const share = this.late / this.drawn;
    this.drawn = 0;
    this.late = 0;
    if (share > 0.16) {
      if (t - this.raised < 8000) this.patience = Math.min(this.patience * 2, 240000);
      this.since = t;
      return 'slower';
    }
    if (share > 0.04) { this.since = t; return null; }
    if (t - this.since < this.patience) return null;
    this.since = t;
    this.raised = t;
    return 'faster';
  }
}
