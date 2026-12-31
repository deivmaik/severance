// What people do with their bodies. Each pose writes a full set of pose numbers for one moment; the person
// blends from whatever they were doing. Root space: x to their left, y up, z forward, floor at 0.
import { L, P, R } from './rig.js';
import { Spring } from '../smooth.js';
import { clamp, lerp, noise, rad, smooth } from './util.js';

/** The furniture everybody sits at, as layout.js and world/laptop.js build it: the hinge is 0.59 m in front of the seat. */
const DESK = { seat: 0.46, top: 0.735, keyY: 0.7485, keyZ: 0.512, screenY: 0.86, screenZ: 0.63 };

const TAU = Math.PI * 2;
const pulse = (x) => Math.max(0, Math.sin(x)) ** 3;

function rest(o, b) {
  const { m } = b;
  o.fill(0);
  o[P.hipY] = m.hipY - 0.004;
  for (const [S, s] of [[L, 1], [R, -1]]) {
    o[S.clUp] = -0.03; o[S.ab] = rad(7); o[S.el] = 0.24; o[S.sw] = 0.02;
    o[S.ix] = 0.4; o[S.ix2] = 0.6; o[S.gr] = 0.55; o[S.gr2] = 0.8; o[S.th] = 0.3;
    o[S.ex] = s * 0.5; o[S.ey] = -0.7; o[S.ez] = -0.6;
    o[S.fx] = 0; o[S.fy] = -1; o[S.fz] = 0.1; o[S.nx] = -s; o[S.ny] = 0; o[S.nz] = 0;
    o[S.ax] = s * (m.hipX + 0.018); o[S.kx] = s * 0.14; o[S.kz] = 1; o[S.fy2] = 0.1;
  }
}

function breathe(o, b, t, depth = 1) {
  const s = Math.sin(t * b.breath + b.phase);
  o[P.chP] -= 0.012 * s * depth;
  o[P.nkP] += 0.009 * s * depth;
  o[L.clUp] += 0.022 * s * depth + 0.01;
  o[R.clUp] += 0.022 * s * depth + 0.01;
}

/** Fingers to a point, palm facing `n`: works back from the fingertips to the wrist. */
function reach(o, S, b, x, y, z, fx, fy, fz, nx, ny, nz) {
  const h = b.m.hand;
  const a = o[S.gr]; const c = a + o[S.gr2];
  const along = (0.088 + 0.038 * Math.cos(a) + 0.034 * Math.cos(c)) * h;
  const down = (0.038 * Math.sin(a) + 0.034 * Math.sin(c) + 0.006) * h;
  const fl = Math.hypot(fx, fy, fz);
  const nl = Math.hypot(nx, ny, nz);
  o[S.ik] = 1;
  o[S.hx] = x - (fx / fl) * along - (nx / nl) * down;
  o[S.hy] = y - (fy / fl) * along - (ny / nl) * down;
  o[S.hz] = z - (fz / fl) * along - (nz / nl) * down;
  o[S.fx] = fx; o[S.fy] = fy; o[S.fz] = fz; o[S.nx] = nx; o[S.ny] = ny; o[S.nz] = nz;
}

function wrist(o, S, x, y, z, fx, fy, fz, nx, ny, nz) {
  o[S.ik] = 1; o[S.hx] = x; o[S.hy] = y; o[S.hz] = z;
  o[S.fx] = fx; o[S.fy] = fy; o[S.fz] = fz; o[S.nx] = nx; o[S.ny] = ny; o[S.nz] = nz;
}

function sit(o, b, t) {
  const { m } = b;
  o[P.hipY] = DESK.seat + 0.1 * m.k * m.bulk;
  o[P.hipZ] = -0.055;
  const tall = (m.H - 1.72) * 0.35;
  const v = b.legs; // everybody parks their feet their own way
  for (const [S, s] of [[L, 1], [R, -1]]) {
    const mine = s > 0 ? v[0] : v[1];
    o[S.ax] = s * (m.hipX + 0.012 + v[2]); o[S.az] = 0.31 + tall + mine; o[S.ay] = 0;
    o[S.kx] = s * (0.1 + v[2] * 2); o[S.ky] = 0.7; o[S.kz] = 1;
    o[S.fy2] = 0.12;
    if (mine < -0.05) { // tucked back on the toes
      const up = clamp(-mine * 3.2, 0, 0.75);
      o[S.fp] = up; o[S.tb] = -up; o[S.ay] = 0.115 * Math.sin(up) - (1 - Math.cos(up)) * m.ankleY; o[S.az] += 0.02;
    }
  }
  if (b.jiggle) o[R.ay] += 0.007 * Math.max(0, Math.sin(t * 17)) * smooth(0.1, 0.4, noise(t * 0.3, b.phase));
}

const POSES = {
  sit_type(o, b, t) {
    sit(o, b, t);
    const reachIn = clamp((DESK.keyZ - (b.m.upper + b.m.fore)) * 1.2, -0.03, 0.06); // short arms lean in more
    o[P.hipP] = 0.05; o[P.spP] = 0.1 + reachIn; o[P.chP] = 0.12 + reachIn; o[P.nkP] = 0.1; o[P.hdP] = 0.05;
    const busy = smooth(-0.42, -0.2, noise(t * 0.24 + b.phase * 3, 1));
    const think = b.thinks * smooth(0.42, 0.62, noise(t * 0.085 + b.phase * 7, 5));
    o[P.spR] = 0.02 * noise(t * 0.16, b.phase); o[P.hdR] = 0.05 * noise(t * 0.2, b.phase, 3);
    o[P.chT] = 0.03 * noise(t * 0.3, b.phase, 8);
    for (const [S, s] of [[L, 1], [R, -1]]) {
      const p = b.phase * (s > 0 ? 1 : 2.3);
      const a = pulse(t * (s > 0 ? 25 : 28.5) + p + 2 * noise(t * 1.7, p)) * busy;
      const c = pulse(t * (s > 0 ? 21.5 : 19) + p * 2 + 2 * noise(t * 1.3, p, 2)) * busy;
      o[S.ix] = 0.42 + 0.26 * a; o[S.ix2] = 0.62; o[S.gr] = 0.46 + 0.22 * c; o[S.gr2] = 0.66; o[S.th] = 0.32;
      const x = s * 0.062 + 0.02 * noise(t * 2.1, p, 4) * busy;
      const z = DESK.keyZ + 0.016 * noise(t * 1.8, p, 6) * busy;
      const save = [o[S.gr], o[S.gr2]];
      o[S.gr] = 0.6; o[S.gr2] = 0.7; // the wrist is placed for a pressed key, resting fingers hover above it
      reach(o, S, b, x, DESK.keyY + 0.004 * busy * (1 - Math.max(a, c)), z, -s * 0.24, -0.1, 0.97, -s * 0.1, -1, -0.12);
      [o[S.gr], o[S.gr2]] = save;
      o[S.ex] = s * 0.62; o[S.ey] = -0.7; o[S.ez] = -0.35;
      o[S.clUp] = 0.03 + 0.012 * noise(t * 0.8, p); o[S.clFw] = 0.1;
    }
    if (think > 0) { // a hand goes to the chin while they read
      const S = R;
      o[S.hh] = think; o[S.qx] = -0.05; o[S.qy] = -0.115; o[S.qz] = 0.1;
      o[S.fx] = lerp(o[S.fx], 0.45, think); o[S.fy] = lerp(o[S.fy], 0.85, think); o[S.fz] = lerp(o[S.fz], -0.1, think);
      o[S.nx] = lerp(o[S.nx], 0.35, think); o[S.ny] = lerp(o[S.ny], -0.1, think); o[S.nz] = lerp(o[S.nz], -0.9, think);
      o[S.gr] = lerp(o[S.gr], 1.2, think); o[S.gr2] = lerp(o[S.gr2], 1.1, think); o[S.ix] = lerp(o[S.ix], 0.7, think);
      o[P.nkP] += 0.05 * think; o[P.spP] += 0.05 * think;
    }
    breathe(o, b, t, 0.7);
    b.want.set(0.05 * noise(t * 0.7, b.phase), DESK.screenY - 0.11 * smooth(0.25, 0.45, noise(t * 0.5, b.phase, 9)), DESK.screenZ);
    b.gazeKind = 'point';
  },

  sit_idle(o, b, t) {
    sit(o, b, t);
    o[P.hipZ] = -0.03;
    o[P.hipP] = -0.13; o[P.spP] = -0.05; o[P.chP] = 0.05; o[P.nkP] = 0.1; o[P.hdP] = 0.04;
    o[P.hipR] = 0.02 * noise(t * 0.12, b.phase); o[P.chT] = 0.06 * noise(t * 0.1, b.phase, 2); o[P.hdR] = 0.07 * noise(t * 0.13, b.phase, 3);
    const lap = b.m.hipX + 0.03;
    const y = o[P.hipY] + 0.108 * b.m.k;
    o[L.gr] = 0.35; o[L.gr2] = 0.4;
    wrist(o, L, lap, y + 0.02, 0.14, -0.35, -0.12, 0.93, -0.15, -1, -0.1);
    o[L.ex] = 0.7; o[L.ey] = -0.5; o[L.ez] = -0.6;
    o[R.ex] = -0.7; o[R.ey] = -0.7; o[R.ez] = -0.45;
    if (b.drinks) {
      const cycle = (t / b.sipEvery + b.phase) % 1;
      const sip = smooth(0, 0.075, cycle) * smooth(0.27, 0.19, cycle);
      o[P.cup] = 1;
      wrist(o, R, -0.17, y + 0.13, 0.2, 0.5, 0.02, 0.86, 0.86, 0, -0.5);
      o[R.gr] = 0.75; o[R.gr2] = 0.85; o[R.ix] = 0.7; o[R.ix2] = 0.75; o[R.th] = -0.5;
      o[R.hh] = sip; o[R.qx] = -0.082; o[R.qy] = -0.16; o[R.qz] = 0.15;
      o[R.fx] = lerp(0.5, 0.95, sip); o[R.fz] = lerp(0.86, -0.25, sip); o[R.nx] = lerp(0.86, -0.25, sip); o[R.nz] = lerp(-0.5, -0.95, sip);
      o[P.nkP] += 0.05 * sip;
    } else {
      o[R.gr] = 0.35; o[R.gr2] = 0.4;
      wrist(o, L, 0.075, y - 0.004, 0.14, -0.75, -0.1, 0.65, -0.1, -1, -0.15);
      wrist(o, R, -0.075, y + 0.02, 0.155, 0.8, -0.1, 0.6, 0.05, -1, -0.15);
    }
    breathe(o, b, t, 1.2);
    b.gazeKind = 'wander';
  },

  sit_hand(o, b, t) {
    sit(o, b, t);
    o[P.hipP] = 0.02; o[P.spP] = 0.02; o[P.chP] = -0.02; o[P.nkP] = -0.02; o[P.hdP] = -0.1;
    o[P.spR] = 0.05; o[P.chR] = 0.03; o[P.hdR] = -0.05 + 0.03 * noise(t * 0.4, b.phase);
    const wave = Math.sin(t * 5.2) * smooth(0.1, 0.45, noise(t * 0.35, b.phase, 4));
    const top = b.shoulderSit + (b.m.upper + b.m.fore) * 0.76;
    wrist(o, R, -0.285 - 0.03 * wave, top + 0.012 * Math.sin(t * 1.1 + b.phase), 0.05, 0.02 - 0.24 * wave, 1, 0.06, 0.1, -0.05, 1);
    o[R.ex] = -0.75; o[R.ey] = -0.2; o[R.ez] = -0.45; o[R.clUp] = 0.34;
    o[R.ix] = 0.05; o[R.ix2] = 0.08; o[R.gr] = 0.12 + 0.05 * wave; o[R.gr2] = 0.16; o[R.th] = -0.15;
    o[L.gr] = 0.3; o[L.gr2] = 0.35;
    reach(o, L, b, 0.05, DESK.top + 0.01, 0.4, -0.85, -0.06, 0.5, 0, -1, -0.05);
    o[L.ex] = 0.8; o[L.ey] = -0.5; o[L.ez] = -0.2;
    breathe(o, b, t);
    b.gazeKind = 'viewer';
  },

  /** Scrolling: one cheek on a fist, one finger that goes on by itself. doom: 0 just sat down, 1 nobody home. */
  sit_scroll(o, b, t) {
    sit(o, b, t);
    const d = b.doom;
    const slow = Math.sin(t * 0.42 + b.phase);
    const laugh = b.laugh * Math.sin(t * 27); // a short breath through the nose, that is all
    o[P.hipZ] = 0.05 + 0.03 * d; // to the edge of the chair
    o[P.hipY] -= 0.012 * d;
    o[P.hipP] = 0.22 + 0.02 * d; o[P.spP] = 0.3 + 0.1 * d; o[P.chP] = 0.26 + 0.1 * d + 0.008 * slow + 0.014 * laugh;
    o[P.nkP] = 0.16 + 0.1 * d; o[P.hdP] = 0.02;
    o[P.chR] = 0.05 + 0.03 * d; o[P.nkR] = 0.07 + 0.05 * d; o[P.hdR] = 0.1 + 0.08 * d + 0.012 * slow; // heavy, onto the fist
    // The fist under the cheekbone; the elbow stands on the desk.
    o[L.hh] = 1; o[L.qx] = 0.078; o[L.qy] = -0.075; o[L.qz] = 0.062;
    wrist(o, L, 0.12, 1, 0.4, -0.3, 0.86, 0.1, -0.86, -0.2, -0.36);
    o[L.ex] = 0.34; o[L.ey] = -1; o[L.ez] = 0.32; o[L.clUp] = 0.16 + 0.06 * d; o[L.clFw] = 0.2;
    o[L.gr] = 1.35; o[L.gr2] = 1.45; o[L.ix] = 1.2; o[L.ix2] = 1.4; o[L.th] = 0.5;
    // The other hand lies on the desk. For the next one the finger pushes the glass away, lifts and comes back.
    const s = b.swiped;
    const push = smooth(0, 0.13, s) * smooth(0.62, 0.3, s);
    const lift = smooth(0.13, 0.24, s) * smooth(0.66, 0.4, s);
    const idle = 0.004 * noise(t * 0.8, b.phase, 3);
    o[R.ix] = 0.1 + 0.2 * smooth(0, 0.06, s) * smooth(0.2, 0.12, s) - 0.2 * lift; o[R.ix2] = 0.24 - 0.16 * lift;
    o[R.gr] = 0.24; o[R.gr2] = 0.34; o[R.th] = 0.05;
    reach(o, R, b, -0.17 + idle, DESK.top + 0.012 + 0.02 * lift, 0.64 + 0.085 * push + idle, 0.3, -0.06, 0.95, 0.1, -1, -0.08);
    o[R.ex] = -0.8; o[R.ey] = -0.6; o[R.ez] = -0.3; o[R.clFw] = 0.12; o[R.clUp] = 0.05;
    breathe(o, b, t, 0.8 + 0.5 * d);
    b.want.set(0, 1.05, 1.3);
    b.gazeKind = 'point';
  },

  sit_slump(o, b, t) {
    sit(o, b, t);
    const slow = Math.sin(t * 0.55 + b.phase);
    o[P.hipP] = 0.14; o[P.spP] = 0.3; o[P.chP] = 0.24 + 0.012 * slow; o[P.nkP] = 0.28; o[P.hdP] = 0.24 + 0.05 * noise(t * 0.2, b.phase);
    o[P.hdR] = 0.05 * noise(t * 0.12, b.phase, 2);
    for (const [S, s] of [[L, 1], [R, -1]]) {
      wrist(o, S, s * 0.1, 1, 0.3, -s * 0.22, 0.9, -0.42, -s * 0.72, -0.12, -0.62);
      o[S.hh] = 1; o[S.qx] = s * 0.088; o[S.qy] = -0.052; o[S.qz] = 0.085;
      o[S.ex] = s * 0.42; o[S.ey] = -1; o[S.ez] = 0.2; o[S.clUp] = 0.12; o[S.clFw] = 0.22;
      o[S.ix] = 0.22; o[S.ix2] = 0.3; o[S.gr] = 0.25; o[S.gr2] = 0.34; o[S.th] = 0;
    }
    breathe(o, b, t, 1.5);
    b.want.set(0, DESK.top, 0.5);
    b.gazeKind = 'down';
  },

  stand(o, b, t) {
    const sway = noise(t * 0.13, b.phase) * 1.4;
    const w = clamp(sway, -1, 1); // which leg carries the weight
    o[P.hipX] = 0.024 * w; o[P.hipR] = 0.035 * w; o[P.spR] = -0.03 * w; o[P.chR] = -0.014 * w; o[P.hdR] = 0.012 * w;
    o[P.hipT] = 0.04 * noise(t * 0.1, b.phase, 5); o[P.spP] = 0.02; o[P.chP] = 0.03; o[P.nkP] = 0.06; o[P.hdP] = -0.05;
    o[P.hipY] -= 0.003 * Math.abs(w);
    o[L.az] = -0.015; o[R.az] = 0.035;
    for (const [S, s] of [[L, 1], [R, -1]]) {
      o[S.sw] = 0.05 + 0.03 * noise(t * 0.22, b.phase, s); o[S.el] = 0.26 + 0.05 * noise(t * 0.17, b.phase, s + 3); o[S.tw] = 0.15;
    }
    breathe(o, b, t);
    carry(o, b, 1);
    b.gazeKind = 'wander';
  },

  walk(o, b, t) { gait(o, b, t); },

  inspect(o, b, t) {
    POSES.stand(o, b, t);
    const lean = 0.8 + 0.25 * noise(t * 0.18, b.phase, 7);
    o[P.hipP] = 0.13 * lean; o[P.spP] = 0.12 * lean; o[P.chP] = 0.1 * lean; o[P.nkP] = 0.04; o[P.hdP] = 0;
    o[P.hipZ] = -0.035 * lean; o[P.hipY] -= 0.008;
    o[P.tab] = 1;
    const y = b.m.shoulderY - 0.36 * b.m.k;
    wrist(o, L, 0.15, y, 0.235, -0.62, 0.1, 0.78, 0.1, 0.93, -0.42);
    o[L.ex] = 0.75; o[L.ey] = -0.8; o[L.ez] = -0.35; o[L.ix] = 0.2; o[L.ix2] = 0.2; o[L.gr] = 0.2; o[L.gr2] = 0.2; o[L.th] = -0.5;
    // The free hand rests on the edge, and now and then goes to the chin.
    const chin = smooth(0.05, 0.3, noise(t * 0.16, b.phase, 11));
    wrist(o, R, -0.13, y + 0.055, 0.29, 0.75, -0.2, 0.62, 0.25, -0.9, -0.35);
    o[R.ex] = -0.8; o[R.ey] = -0.75; o[R.ez] = -0.3; o[R.gr] = 0.5; o[R.gr2] = 0.6; o[R.ix] = 0.15; o[R.ix2] = 0.2;
    o[R.hh] = chin; o[R.qx] = -0.05; o[R.qy] = -0.115; o[R.qz] = 0.1;
    o[R.fx] = lerp(0.75, 0.45, chin); o[R.fy] = lerp(-0.2, 0.85, chin); o[R.fz] = lerp(0.62, -0.1, chin);
    o[R.nx] = lerp(0.25, 0.35, chin); o[R.ny] = lerp(-0.9, -0.1, chin); o[R.nz] = lerp(-0.35, -0.9, chin);
    o[R.gr] = lerp(0.5, 1.2, chin); o[R.gr2] = lerp(0.6, 1.1, chin);
    b.gazeKind = 'wander';
  },

  point(o, b, t) {
    POSES.inspect(o, b, t);
    const tap = 0.02 * Math.sin(t * 3.1) * smooth(0, 0.3, noise(t * 0.4, b.phase));
    o[P.hipP] = 0.15; o[P.spP] = 0.1; o[P.chT] = 0.16;
    wrist(o, R, -0.1, 1.1, 0.5, 0.05, -0.1 + tap, 1, 0.35, -0.9, -0.1);
    o[R.hh] = 0; o[R.pt] = 0.94 + tap; o[R.clFw] = 0.14;
    o[R.ix] = 0.03; o[R.ix2] = 0.03; o[R.gr] = 1.35; o[R.gr2] = 1.4; o[R.th] = 0.5;
  },
};

/** Managers keep their tablet against the ribs while they stand and walk. */
function carry(o, b, k) {
  if (!b.carries) return;
  o[P.tab] = 1;
  const y = b.m.shoulderY - 0.33 * b.m.k + (o[P.hipY] - b.m.hipY);
  wrist(o, L, 0.13 + o[P.hipX], y, 0.215, -0.92, 0.3, 0.2, -0.16, -0.12, -1);
  o[L.ik] = k; o[L.ex] = 0.8; o[L.ey] = -0.75; o[L.ez] = -0.45;
  o[L.gr] = 0.25; o[L.gr2] = 0.3; o[L.ix] = 0.2; o[L.ix2] = 0.25; o[L.th] = -0.4;
}

// ------------------------------------------------------------------ walking and running
// Nobody here walks like a grown-up. Walking is a loose waddle with arms like cooked spaghetti. Running is worse:
// both arms thrown out in a wide V, quick little legs close together, and the whole body leaning: forward, from side to
// side with every step, and into every turn like a motorbike.

/** Strides per second. Step length follows from it, so the feet never slide. */
export const cadence = (v) => (v < 2 ? 0.76 + 0.39 * v : lerp(1.54, 2.35, clamp((v - 2) / 2.6)));

const HEEL = 0.06;
const BALL = 0.115; // where frame.js puts the joint of the toes
const SIDES = [L, R];

/** Where the ankle is over a sole that stays where it is, turned about the heel (toes up, p < 0) or the joint of the toes, which lie flat. */
function roll(p, m, out) {
  const c = Math.cos(p); const n = Math.sin(p); const h = m.ankleY;
  if (p < 0) { out.z = -HEEL + h * n + HEEL * c; out.y = h * c - HEEL * n - h; } else {
    const up = h - m.sole - 0.012; // the ankle over that joint
    out.z = BALL + up * n - BALL * c; out.y = up * c + BALL * n - up;
  }
  out.p = p;
  return out;
}

function foot(o, i, b, phase, v, run) {
  const { m } = b;
  const S = SIDES[i]; const s = i ? -1 : 1;
  const duty = lerp(0.6, 0.33, run);
  const T = 1 / cadence(v);
  const travel = v * T * duty;
  const mid = lerp(-0.045, -0.01, run) * smooth(0, 1, v);
  const strike = -lerp(0.36, 0.1, run) * smooth(0.1, 1.2, v); // toes up when the heel lands
  const off = lerp(0.95, 1.05, run) * smooth(0, 1.2, v); // heel up when the toes leave
  const at = (u, set) => { // ankle for a foot planted `u` of the way through its step
    roll(u < 0.16 ? strike * (1 - smooth(0, 0.16, u)) : u > 0.5 ? off * smooth(0.5, 1.06, u) * 1.1 : 0, m, set);
    set.z += mid + travel * (0.5 - u);
  };
  const f = b.foot;
  let toe = 0;
  b.air[i] = 0;
  if (phase < duty) {
    at(phase / duty, f);
    toe = f.p > 0 ? -f.p : 0;
  } else {
    const w = (phase - duty) / (1 - duty);
    b.air[i] = Math.max(w, 1e-6);
    at(1, f); const y0 = f.y; const z0 = f.z; const p0 = f.p;
    at(0, f); const y1 = f.y; const z1 = f.z; const p1 = f.p;
    const pull = -v * T * (1 - duty) * 0.7; // it keeps drifting back a moment, and lands moving back, nearly as fast as the floor
    const w2 = w * w; const w3 = w2 * w;
    f.z = z0 * (2 * w3 - 3 * w2 + 1) + pull * (w3 - 2 * w2 + w) + z1 * (3 * w2 - 2 * w3) + pull * (w3 - w2);
    const lift = lerp(0.12, 0.2, run) * smooth(0, 1.2, v);
    f.y = lerp(y0, y1, smooth(0, 0.9, w)) + lift * Math.sin(Math.PI * w ** lerp(0.8, 0.72, run)) ** lerp(1.4, 1, w);
    f.p = lerp(p0 * (1 + lerp(0.1, 0.35, run) * Math.sin(Math.PI * Math.min(1, w * 1.8))), p1, smooth(0.12, 0.88, w));
    toe = -p0 * (1 - smooth(0, 0.35, w));
  }
  o[S.az] = f.z; o[S.ay] = f.y; o[S.fp] = f.p; o[S.tb] = toe;
  o[S.ax] = s * lerp(m.hipX + 0.004, 0.05, smooth(0.8, 4.5, v));
  o[S.kx] = s * 0.1; o[S.ky] = 0; o[S.kz] = 1; o[S.fy2] = lerp(0.09, 0.02, run);
}

function gait(o, b, t) {
  const v = b.speed;
  const run = b.run.value;
  const go = b.go.value;
  const a = b.stride * TAU;
  const { m } = b;
  const c = Math.cos(a); const s = Math.sin(a);
  foot(o, 0, b, b.stride, v, run);
  foot(o, 1, b, (b.stride + 0.5) % 1, v, run);

  // The body rocks over the leg it stands on, from the hips up, and the head comes a little later. Running, it is one piece.
  const rock = lerp(0.115, 0.095, run) * go * b.swagger;
  const bank = b.bank.value; const surge = b.surge.value; // how far it leans into the turn, and forward when it speeds up
  o[P.hipX] = lerp(0.038, 0.026, run) * s * go + bank * m.hipY * 0.5;
  o[P.hipZ] = (0.05 + surge * 0.3) * run;
  o[P.hipT] = -lerp(0.15, 0.13, run) * c * go;
  o[P.hipR] = lerp(0.5, -0.42, run) * rock * s - bank * 0.72;
  o[P.spR] = lerp(-0.35, -0.3, run) * rock * Math.sin(a - 0.3) - bank * 0.2;
  o[P.chR] = lerp(-0.75, -0.3, run) * rock * Math.sin(a - 0.45) - bank * 0.14;
  o[P.nkR] = 0.35 * rock * Math.sin(a - 0.7) + bank * 0.35; o[P.hdR] = lerp(-0.85, 0.3, run) * rock * Math.sin(a - 1.15) + bank * 0.25;
  const upright = smooth(0.7, 0.25, Math.min(b.front[0].value, b.front[1].value)); // a wall right in front of them
  o[P.hipP] = lerp(-0.015, 0.22 - 0.2 * upright, run) * go + surge * (1 - upright);
  o[P.spP] = lerp(-0.02, 0.06 - 0.06 * upright, run) * go;
  o[P.chP] = lerp(0.02, 0, run) + 0.02 * go * Math.cos(2 * a - 0.9);
  o[P.spT] = -o[P.hipT] * 0.7; o[P.chT] = -o[P.hipT] * lerp(1.2, 1, run);
  o[P.nkT] = -(o[P.hipT] + o[P.spT] + o[P.chT]) * 0.6; o[P.hdT] = o[P.nkT] * 0.5;
  o[P.nkP] = lerp(0.05, -0.1, run) - surge * 0.4 - 0.02 * go * Math.cos(2 * a - 1.4); o[P.hdP] = -lerp(0.05, 0.15, run) - surge * 0.4 + lerp(0.035, 0.04, run) * go * Math.cos(2 * a - 1.7);

  // Walking, the hips are lowest when both feet stand on the floor; running, they are highest when none does.
  o[P.hipY] += go * lerp(-0.03 - 0.02 * Math.cos(2 * a - 0.35), -0.066 + 0.022 * Math.cos(2 * a - TAU * 1.83), run);

  for (const [S, k] of [[L, 1], [R, -1]]) {
    // A wave runs down each arm: the elbow is later than the shoulder, and the hand is later still.
    const swing = -k * c; // each arm goes with the other leg
    const elbow = -k * Math.cos(a - 1.0);
    const hand = -k * Math.cos(a - 1.9);
    const hop = Math.cos(2 * a - 0.8); // up and down with every step
    const down = {
      sw: (lerp(0.66, 0.62, run) * swing + 0.03) * go * b.swagger + 0.03,
      ab: rad(8) + go * (0.17 + 0.15 * k * Math.sin(a - 0.5)),
      el: 0.18 + go * (0.42 + 0.42 * elbow),
      wr: go * 0.7 * hand,
      tw: 0.18 - 0.25 * go * hand,
    };
    const f = b.thrill.value; // always both arms
    const i = k > 0 ? 0 : 1;
    const steep = Math.max(steeper(m, b.free[i].value), 0.5 * steeper(m, b.free[1 - i].value)); // the other arm goes along, so it stays a V
    const up = { // a wide V, nearly straight, that only gives a little with every step
      sw: 0.02 + 0.06 * swing,
      ab: rad(105) + steep + 0.04 * Math.cos(2 * a - 1.5) + 0.02 * k * Math.sin(a - 0.6) + 0.65 * k * bank, // the low arm goes up in a turn, or it looks like only one hand is raised
      el: 0.17 + 0.06 * Math.cos(2 * a - 2.6),
      wr: -0.05 + 0.16 * Math.cos(2 * a - 3.7),
      tw: 0.9,
    };
    for (const n of ['sw', 'ab', 'el', 'wr', 'tw']) o[S[n]] = lerp(down[n], up[n], f);
    o[S.clFw] = 0.08 * swing * go * (1 - f);
    o[S.clUp] = lerp(-0.03 + 0.05 * go * hop, 0.27 + 0.03 * hop, f);
    const open = Math.max(f, go * 0.6); // loose hands
    o[S.gr] = lerp(0.6, 0.12, open); o[S.gr2] = lerp(0.85, 0.2, open); o[S.ix] = lerp(0.42, 0.06, open); o[S.ix2] = lerp(0.6, 0.12, open); o[S.th] = lerp(0.35, -0.25, open);
  }
  carry(o, b, clamp(1 - b.thrill.value));
  b.gazeKind = 'ahead';
}

/** How a body moves that a pose alone does not know: how much it walks at all and how much of that is running, arms up or not, and how far it leans. */
export const momentum = () => ({ go: new Spring(), run: new Spring(), thrill: new Spring(), isWild: false, calm: 0, bank: new Spring(), surge: new Spring(), free: [new Spring(REACH), new Spring(REACH)], front: [new Spring(REACH), new Spring(REACH)], wasRy: 0, wasSpeed: 0 });

/** The arms are up or they are not: nobody jogs along with their arms half way. They fly up fast and float down again. */
export function thrill(b, dt) {
  b.go.to(smooth(0, 1.1, b.speed), 0.14, dt);
  b.run.to(smooth(2.1, 3.7, b.speed), 0.16, dt);
  b.calm = b.speed > 2 ? 0 : b.calm + dt;
  if (b.speed > 2.4) b.isWild = true; else if (b.calm > 0.12) b.isWild = false; // not when they only turn round
  const tight = smooth(0.8, 0.4, Math.min(b.free[0].value, b.free[1].value)); // then they go round in front
  b.thrill.to(b.isWild ? 1 : 0, b.isWild ? 0.19 + 0.13 * tight : 0.36, dt);
}

/** How far it is from x, z to the first wall in a direction, at most `max`. */
function clear(walls, x, z, dx, dz, max) {
  for (const w of walls) {
    const ix = 1 / (dx || 1e-9); const iz = 1 / (dz || 1e-9);
    const x0 = (w.minX - x) * ix; const x1 = (w.maxX - x) * ix; const z0 = (w.minZ - z) * iz; const z1 = (w.maxZ - z) * iz;
    const from = Math.max(0, Math.min(x0, x1), Math.min(z0, z1));
    if (from <= Math.min(max, Math.max(x0, x1), Math.max(z0, z1))) max = from;
  }
  return max;
}

export const REACH = 1.2; // metres from the middle of the body, more than any arm needs
/** How much steeper than a wide V an arm goes up when there is this much room beside the body. */
const steeper = (m, free) => Math.max(0, Math.acos(clamp((free - m.shoulderX - 0.1) / (m.upper + m.fore + 0.17 * m.k))) - 0.35);

/** Looks how much room there is beside and in front of each arm, now and in a moment. A hand inside a wall looks like a hand that is not raised. */
export function room(b, at, walls, dt, isPut) {
  const s = Math.sin(at.rotation.y); const c = Math.cos(at.rotation.y); const { x, z } = at.position;
  const ahead = clear(walls, x, z, s, c, clamp(b.speed * 0.32, 0.3, 1.5));
  for (const i of [0, 1]) {
    const sx = i ? -c : c; const sz = i ? s : -s;
    let free = REACH;
    for (let t = -0.15; t < ahead; t += 0.15) free = clear(walls, x + s * t, z + c * t, sx, sz, free);
    free = Math.max(0.27, free); // no wall gets closer to a body than that, see resolveCollision
    const front = Math.max(0.05, clear(walls, x + sx * 0.2, z + sz * 0.2, s, c, REACH + 1) - b.speed * 0.2); // where they will be in a moment
    if (isPut) { b.free[i].set(free); b.front[i].set(front); } else { b.free[i].to(free, 0.16, dt); b.front[i].to(front, 0.08, dt); }
  }
}

/** Leans into turns and into speeding up. ry: where the body faces now. isPut: it was put down somewhere, not turned. */
export function lean(b, ry, dt, isPut) {
  if (dt < 1e-3) return;
  const turned = isPut ? 0 : around(ry - b.wasRy);
  const [left, right] = b.free.map((q) => clamp((q.value - 0.27) * 0.8, 0, 0.3)); // not over into a wall
  b.bank.to(clamp((turned / dt) * b.speed * 0.03, -right, left), left < 0.2 && b.bank.value > left || right < 0.2 && -b.bank.value > right ? 0.15 : 0.3, dt);
  b.surge.to(clamp(((b.speed - b.wasSpeed) / dt) * 0.02, -0.12, 0.16) * smooth(0.3, 2.5, b.speed), 0.26, dt);
  b.wasRy = ry; b.wasSpeed = b.speed;
}

/** Soft like a balloon: a little wider when they land, a little longer in the air. 0 while they stand. */
export const squash = (b) => 0.012 * smooth(0.4, 3.6, b.speed) * -Math.cos(4 * Math.PI * b.stride - 1.9);

// ------------------------------------------------------------------ feet on the floor

const around = (a) => { const b = a % TAU; return b > Math.PI ? b - TAU : b < -Math.PI ? b + TAU : b; };
export const ease = (f) => f * f * f * (f * (f * 6 - 15) + 10);
/** How much further something gets that coasts to a stop while ease() goes from 0 to 1, for a speed and a time of 1. */
export const coast = (f) => f * (1 + f * f * (-6 + f * (8 - 3 * f)));
const TWIST = 0.6; // radians the body turns over a foot before that foot turns along, on its ball
const socket = { x: 0, y: 0, z: 0 };
const sole = { x: 0, y: 0, z: 0, p: 0 };

/** Where the top of a leg is, for these hips. */
function hipJoint(o, s, m) {
  const p = o[P.hipP]; const t = o[P.hipT]; const r = o[P.hipR];
  const x = Math.cos(r); const z = Math.sin(r) * Math.sin(p);
  const w = s * m.hipX;
  socket.x = o[P.hipX] + w * (x * Math.cos(t) + z * Math.sin(t));
  socket.y = o[P.hipY] + w * Math.sin(r) * Math.cos(p);
  socket.z = o[P.hipZ] + w * (z * Math.cos(t) - x * Math.sin(t));
  return socket;
}

/**
 * A pose only says where it would like the feet. This keeps a foot that stands on the floor exactly there, however the
 * body moves and turns above it, until the pose lifts it, or until it is so far off that it needs a step of its own:
 * after a stop, on a turn on the spot, or on the way to a chair.
 */
export class Feet {
  constructor() {
    this.pose = null;
    this.at = { x: 0, z: 0, ry: 0 };
    this.stuck = 0; // seconds of walking into a wall
    this.sink = new Spring(); // how much lower the hips are for legs that reach far
    this.pair = SIDES.map((S, i) => ({
      S, i, s: i ? -1 : 1,
      x: 0, z: 0, ry: 0, y: 0, p: 0, toe: 0, // the ankle as it was last seen, in the world
      sx: 0, sz: 0, // and its speed
      wx: 0, wz: 0, lx: 0, lz: 0, // answers of world() and local()
      isDown: false, isEarly: false, hx: 0, hz: 0, hr: 0, // the spot it stands on, in the world
      gx: 0, gz: 0, vx: 0, vz: 0, dr: 0, dy: 0, dp: 0, dt: 0, // where it was lifted, how fast it went, and how far it was from the pose
      k: 1, time: 1, from: 0, until: 1, hop: 0, spin: 0, // how much of the way to the pose it has gone since, and how
    }));
  }

  /** o: pose numbers, changed in place. at: where the body is seen, { sx, sz, sry }. isPut: it was put down there, it did not walk. */
  place(o, b, at, dt, pose, isPut) {
    const walks = pose === 'walk'; const sits = pose.startsWith('sit');
    const isChanged = pose !== this.pose;
    const full = (b.m.thigh + b.m.shin) * 0.9985;
    this.m = b.m;
    this.at.x = at.sx; this.at.z = at.sz; this.at.ry = at.sry; this.c = Math.cos(at.sry); this.n = Math.sin(at.sry);
    let worst = null; // one foot at a time while they stand, or get nowhere
    this.stuck = walks && b.speed < 0.1 ? this.stuck + dt : 0;
    if ((!walks || this.stuck > 0.2) && !sits && this.pair.every((f) => f.isDown)) for (const f of this.pair) { const d = this.strays(f, o); if (d > 0.03 && !(worst && d < this.strays(worst, o))) worst = f; }

    for (const f of this.pair) {
      const { S, s } = f;
      if (b.air[f.i] < 0.8) f.isEarly = false;
      const isUp = walks && b.air[f.i] > 0 && !f.isEarly; // the pose has it in the air now
      if (isPut || this.pose === null) { f.isDown = false; f.k = 1; f.from = 0; f.dr = f.dy = f.dp = f.dt = f.hop = 0; } else if (f.isDown && !sits && !isUp) {
        if (isChanged) { f.dp = f.p - o[S.fp]; f.k = 0; f.time = 0.22; } // heel or toes go down where it stands
        if (f === worst || (walks && this.hurts(f, o, b, full))) this.lift(f, o, b.speed, walks && f !== worst ? 0.15 : 0.2 + 0.3 * Math.min(0.4, this.strays(f, o)));
      } else if (sits && f.isDown) { // to the chair one foot after the other
        const { isDown, k } = this.pair[1 - f.i];
        if (isDown ? f.i === this.first : k > 0.7) this.lift(f, o, b.speed, 0.28);
      } else if (f.isDown || isChanged) this.lift(f, o, b.speed, isUp ? 0 : 0.26, isUp ? b.air[f.i] : 0);

      f.k = f.time > 0 ? Math.min(1, f.k + dt / f.time) : clamp((b.air[f.i] - f.from) / Math.max(0.1, f.until - f.from));
      if (f.time === 0 && !isUp) f.k = 1;
      const left = 1 - ease(f.k);
      if (!f.isDown) {
        const arc = f.hop * Math.sin(Math.PI * f.k);
        const p = o[S.fp] + f.dp * left + arc * 2.5 * (1 - f.k);
        const r = s * o[S.fy2] + f.dr * left;
        const drift = left && coast(f.k) * (f.time || 0.2);
        this.local(f.gx + f.vx * drift, f.gz + f.vz * drift, f);
        roll(p, b.m, sole);
        const x = lerp(o[S.ax], f.lx + Math.sin(r) * sole.z, left); const z = lerp(o[S.az], f.lz + Math.cos(r) * sole.z, left);
        const y = Math.max(sole.y, o[S.ay] + f.dy * left + arc);
        f.isEarly = isUp && f.k === 1 && b.air[f.i] > 0.8 && y - sole.y < 0.008; // it touches the floor a moment before the step is over, and then a turn must not drag it along
        if (f.k === 1 && (!isUp || f.isEarly) && !sits) { this.world(x - Math.sin(r) * sole.z, z - Math.cos(r) * sole.z, f); f.hx = f.wx; f.hz = f.wz; f.hr = at.sry + r; f.isDown = true; f.dp = 0; }
        this.set(f, o, x, y, z, p, r, o[S.tb] + f.dt * left, dt);
      }
      if (f.isDown) {
        const over = around(f.hr - at.sry - s * o[S.fy2]);
        if (Math.abs(over) > TWIST) { // turns along on the ball of the foot
          const hr = f.hr - (over - Math.sign(over) * TWIST);
          f.spin += Math.abs(hr - f.hr);
          f.hx += BALL * (Math.sin(f.hr) - Math.sin(hr)); f.hz += BALL * (Math.cos(f.hr) - Math.cos(hr)); f.hr = hr;
        }
        const r = around(f.hr - at.sry);
        this.local(f.hx, f.hz, f);
        roll(Math.max(o[S.fp] + f.dp * left, 0.35 * smooth(0, 0.4, f.spin)), b.m, sole);
        // Too far behind to stand flat: the heel comes up first.
        const j = hipJoint(o, s, b.m);
        const short = Math.hypot(f.lx + Math.sin(r) * sole.z - j.x, b.m.ankleY + sole.y - j.y, f.lz + Math.cos(r) * sole.z - j.z) - full;
        if (short > 0 && f.lz < j.z && sole.p >= 0) roll(Math.min(1.15, sole.p + short * 7), b.m, sole);
        this.set(f, o, f.lx + Math.sin(r) * sole.z, sole.y, f.lz + Math.cos(r) * sole.z, sole.p, r, sole.p > 0 ? -sole.p : 0, dt);
      }
    }
    if (isPut) for (const f of this.pair) { f.sx = 0; f.sz = 0; }
    this.pose = pose;

    // The hips are never higher than the legs can reach. A foot in the air only starts to count when it comes down.
    if (sits) { this.sink.set(0); return; }
    let y = o[P.hipY];
    for (const f of this.pair) {
      const { S, s } = f;
      if (!f.isDown && f.k < 0.5) continue;
      const j = hipJoint(o, s, b.m);
      const flat = (o[S.ax] - j.x) ** 2 + (o[S.az] - j.z) ** 2;
      const slack = f.isDown ? 0 : 0.15 * smooth(0, 0.08, o[S.ay] - roll(o[S.fp], b.m, sole).y);
      const most = b.m.ankleY + o[S.ay] + Math.sqrt(Math.max(0.01, full * full - flat)) - (j.y - o[P.hipY]) + slack;
      const k = clamp(0.5 + (y - most) / 0.05);
      y = lerp(y, most, k) - 0.0125 * k * (1 - k);
    }
    if (isPut) this.sink.set(o[P.hipY] - y);
    o[P.hipY] -= this.sink.to(o[P.hipY] - y, 0.05, dt);
  }

  /** The foot that is further back takes the first step: 0 left, 1 right. */
  get first() { const z = this.pair.map((f) => { this.local(f.x, f.z, f); return f.lz; }); return z[0] <= z[1] ? 0 : 1; }

  world(x, z, f) { f.wx = this.at.x + x * this.c + z * this.n; f.wz = this.at.z + z * this.c - x * this.n; }
  local(x, z, f) { const dx = x - this.at.x; const dz = z - this.at.z; f.lx = dx * this.c - dz * this.n; f.lz = dx * this.n + dz * this.c; }

  set(f, o, x, y, z, p, r, toe, dt) {
    const { S, s } = f;
    o[S.ax] = x; o[S.ay] = y; o[S.az] = z; o[S.fp] = p; o[S.fy2] = s * r; o[S.tb] = toe;
    this.world(x, z, f);
    f.sx = (f.wx - f.x) / dt; f.sz = (f.wz - f.z) / dt;
    f.x = f.wx; f.z = f.wz; f.ry = this.at.ry + r; f.y = y; f.p = p; f.toe = toe;
  }

  /** From where it is now to where the pose wants it, in `time` seconds, or together with the step of the walk when that is 0. */
  lift(f, o, speed, time, from = 0) {
    const { S, s } = f;
    this.local(f.x, f.z, f);
    roll(f.p, this.m, sole); // the toes leave from where they stood, whatever the heel does
    f.gx = f.x - Math.sin(f.ry) * sole.z; f.gz = f.z - Math.cos(f.ry) * sole.z; f.vx = f.isDown ? 0 : f.sx; f.vz = f.isDown ? 0 : f.sz; f.dr = around(f.ry - this.at.ry - s * o[S.fy2]);
    f.dy = f.y - o[S.ay]; f.dp = f.p - o[S.fp]; f.dt = f.toe - o[S.tb];
    f.k = 0; f.time = time; f.from = from; f.isDown = false; f.spin = 0;
    const far = Math.hypot(f.lx - o[S.ax], f.lz - o[S.az]) + Math.abs(f.dr) * 0.12;
    f.until = lerp(0.6, 0.8, smooth(0.05, 0.3, far));
    f.hop = time ? 0.01 + 0.07 * smooth(0, 0.25, far) : 0.06 * smooth(0.02, 0.25, far) * smooth(1.2, 0.2, speed);
  }

  /** How far a standing foot is from where the pose wants it. A turn counts as well. */
  strays(f, o) {
    this.local(f.hx, f.hz, f);
    return Math.hypot(f.lx - o[f.S.ax], f.lz - o[f.S.az]) + Math.max(0, Math.abs(around(f.hr - this.at.ry - f.s * o[f.S.fy2])) - 0.12) * 0.15;
  }

  /** The leg would be too long, or go through the other one. */
  hurts(f, o, b, full) {
    this.local(f.hx, f.hz, f);
    const j = hipJoint(o, f.s, b.m);
    if (f.lx * f.s < -0.16 || f.lx * f.s > 0.36) return true;
    const flat = Math.hypot(f.lx - j.x, f.lz - j.z) - (f.lz < j.z ? 0.13 : 0); // the heel can still come up
    return flat > 0 && Math.hypot(flat, j.y - b.m.ankleY - 0.09) > full;
  }
}

export function pose(name, o, b, t) {
  rest(o, b);
  (POSES[name] || POSES.stand)(o, b, t);
}
