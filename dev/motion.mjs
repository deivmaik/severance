// Moves one real Person the way main.js and director.js do and writes down where the body is in every frame.
// node dev/motion.mjs [--js ../../old/js] [--fps 60] [--bump] [--only stop,turn90] [--slides] [--seed player] [--role player]
// No pictures: this finds jumps, feet that slide, stretched legs and arms through the head.
import * as THREE from 'three';

const ease = (perSecond, dt) => 1 - Math.exp(-perSecond * dt);
const turn = (from, to) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const lagged = (from, to, k) => from + turn(from, to) * Math.min(1, k);

export async function load(js = '../public/js') {
  const at = (f) => import(`${js}/${f}`);
  const [{ Person }, { createLook }, { BONE }] = await Promise.all([at('people.js'), at('people/look.js'), at('people/frame.js')]);
  return { Person, createLook, BONE };
}

/** What movePlayer in main.js does with the keys. wall: you cannot get further than this z. */
export class Player {
  constructor(p) { Object.assign(this, { p, x: 0, z: 0, ry: 0, vx: 0, vz: 0, pace: 0 }); }

  move(dt, { go = 0, dir = 0, wall = Infinity }) {
    const n = Math.ceil(dt / 0.05 - 1e-9);
    for (let i = 0; i < n; i++) this.step(dt / n, go * Math.sin(dir), go * Math.cos(dir), wall);
  }

  step(dt, wx, wz, wall) {
    const k = ease(wx || wz ? 8 : 11, dt);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k;
    const speed = Math.hypot(this.vx, this.vz);
    const { x, z } = this;
    if (speed < 0.02) { this.vx = 0; this.vz = 0; } else {
      this.x += this.vx * dt; this.z = Math.min(wall, this.z + this.vz * dt);
      this.ry = lagged(this.ry, Math.atan2(this.vx, this.vz), ease(9, dt));
    }
    this.p.setPose(speed > 0.12 ? 'walk' : 'stand', { fade: speed > 0.12 ? 0.28 : 0.5 });
    this.pace += (Math.min(Math.hypot(this.x - x, this.z - z) / dt, speed) - this.pace) * ease(14, dt);
    this.p.setSpeed(this.pace);
    this.p.root.position.set(this.x, 0, this.z);
    this.p.root.rotation.y = this.ry;
  }
}

/** What director.js does: along a path at one pace, then `then`. */
export class Walker {
  constructor(p, pace = 1.45) { Object.assign(this, { p, pace, speed: 0, x: 0, z: 0, then: null }); }

  move(dt, { path: way, then }) {
    if (way && way !== this.way && this.p.pose.startsWith('sit')) { this.x -= 0.7; this.p.root.position.x = this.x; } // director.js: standUp()
    if (way && way !== this.way) { this.way = way; this.left = [...way]; this.then = then; this.p.setPose('walk'); }
    const { root } = this.p;
    const goal = this.left?.[0];
    if (!goal) { const f = this.then; this.then = null; f?.(this); return; }
    const dx = goal[0] - this.x; const dz = goal[1] - this.z; const d = Math.hypot(dx, dz);
    const off = turn(root.rotation.y, Math.atan2(dx, dz));
    root.rotation.y += off * Math.min(1, dt * 9);
    this.speed += (this.pace * (Math.abs(off) > 0.9 ? 0.25 : 1) - this.speed) * Math.min(1, dt * 7);
    this.p.setSpeed(this.speed);
    const go = Math.min(d, this.speed * dt);
    if (d > 1e-4) { this.x += (dx / d) * go; this.z += (dz / d) * go; }
    if (d - go < 0.06) this.left.shift();
    root.position.set(this.x, 0, this.z);
  }
}

const RUN = 4.6; const WALK = 1.9;
/** [seconds, what to do] one after the other. */
export const SCENES = {
  walk: [[0.6, {}], [2.5, { go: WALK }]],
  run: [[0.6, {}], [2.5, { go: RUN }]],
  stop: [[0.3, {}], [1.5, { go: RUN }], [1.6, {}]],
  walkstop: [[0.3, {}], [1.5, { go: WALK }], [1.6, {}]],
  restart: [[0.3, {}], [1.2, { go: RUN }], [0.35, {}], [1.2, { go: RUN }]],
  shift: [[0.3, {}], [1.2, { go: WALK }], [1.2, { go: RUN }], [1.4, { go: WALK }]],
  turn90: [[0.3, {}], [1.2, { go: RUN }], [1.4, { go: RUN, dir: Math.PI / 2 }]],
  turn180: [[0.3, {}], [1.2, { go: RUN }], [1.4, { go: RUN, dir: Math.PI - 0.02 }]],
  walk90: [[0.3, {}], [1.2, { go: WALK }], [1.6, { go: WALK, dir: Math.PI / 2 }]],
  walk180: [[0.3, {}], [1.2, { go: WALK }], [1.6, { go: WALK, dir: Math.PI - 0.02 }]],
  curve: [[0.3, {}], [1.2, { go: RUN }], ...Array.from({ length: 40 }, (_, i) => [0.05, { go: RUN, dir: 0.115 * (i + 1) }]), [1, { go: RUN, dir: 4.6 }]],
  wall: [[0.3, {}], [2.6, { go: RUN, wall: 4 }], [1, { go: WALK, wall: 4 }], [1, { wall: 4 }]],
  slow: [[0.3, {}], [1, { go: WALK }], [2, { go: 0.3 }]], // along a wall
  zigzag: [[0.3, {}], [0.9, { go: RUN }], ...Array.from({ length: 5 }, (_, i) => [0.4, { go: RUN, dir: i % 2 ? -0.8 : 0.8 }]), [0.8, { go: RUN }]],
};
const visit = { then: (w) => { w.speed = 0; w.p.setSpeed(0); w.p.setPose('inspect'); w.p.lookAt({ x: w.x + 1, y: 0.9, z: w.z + 0.6 }); w.turnTo = 1; } };
const seat = { then: (w) => { w.x += 0.7; w.speed = 0; w.p.root.position.set(w.x, 0, w.z); w.p.root.rotation.y = Math.PI / 2; w.p.setSpeed(0); w.p.setPose('sit_type'); } };
/** Agents: [seconds, what to do], pace. */
export const AGENTS = {
  rounds: { pace: 1.45, steps: [[4, { path: [[0, 1.5], [1.5, 1.8], [1.6, 3]], ...visit }], [3, { path: [[0.5, 3], [0, 1.5]], ...visit }]] },
  sitdown: { pace: 1.45, steps: [[3.6, { path: [[0, 1.8], [0.4, 3]], ...seat }]] },
  getup: { pace: 1.45, sits: true, steps: [[1, {}], [2.6, { path: [[-0.7, 0], [-0.7, 3]], ...visit }]] },
  late: { pace: 3.1, steps: [[3.6, { path: [[0, 5], [0.8, 7]], ...seat }]] },
  hurry: { pace: 3.1, steps: [[2.6, { path: [[0, 9]] }]] },
  jog: { pace: 2.5, steps: [[3.2, { path: [[0, 6]], ...visit }]] },
};

const NAMES = ['hips', 'chest', 'head', 'handL', 'handR', 'footL', 'footR'];
const v = new THREE.Vector3(); const a = new THREE.Vector3(); const b = new THREE.Vector3();

/** Moves p through a scene, one frame at a time. dt: seconds of frame number n. */
export function* act(p, name, dt) {
  const agent = AGENTS[name];
  const mover = agent ? new Walker(p, agent.pace) : new Player(p);
  if (agent?.sits) { p.setPose('sit_type'); p.root.rotation.y = Math.PI / 2; }
  let now = 0; let n = 0;
  for (const [seconds, what] of agent?.steps || SCENES[name]) {
    for (const end = now + seconds; now < end - 1e-9;) {
      const h = dt(n++); now += h;
      mover.move(h, what);
      if (mover.turnTo && !mover.left?.length) p.root.rotation.y += turn(p.root.rotation.y, mover.turnTo) * Math.min(1, h * 9);
      yield { h, now, mover };
    }
  }
}

/** Plays a scene and measures every frame. */
export function play(kit, name, { fps = 60, seed = 'player', role = 'player', dt = () => 1 / fps } = {}) {
  const { Person, createLook, BONE } = kit;
  const p = new Person(seed, createLook(seed, role), null);
  const m = p.body.m; const { bones } = p.skeleton;
  const camera = { position: new THREE.Vector3(0.4, 1.8, -2.7) };
  const frames = [];
  const heel = new THREE.Vector3(0, -m.ankleY, -0.06); const ball = new THREE.Vector3(0, -m.sole - 0.012, 0); // under the joint of the toes
  for (const { h, now } of act(p, name, dt)) {
    p.update(h, now, camera);
    p.root.updateMatrixWorld(true);
    const f = { t: now, dt: h, x: (p.frame || p.root).position.x, z: (p.frame || p.root).position.z, ry: (p.frame || p.root).rotation.y, speed: p.body.speed, pose: p.pose, stride: p.body.stride, thrill: p.body.thrill, bank: p.body.bank, surge: p.body.surge, at: {} };
    for (const k of NAMES) f.at[k] = bones[BONE[k]].getWorldPosition(new THREE.Vector3());
    f.tilt = Math.asin(Math.max(-1, Math.min(1, v.set(1, 0, 0).transformDirection(bones[BONE.chest].matrixWorld).y))); // sideways
    f.fwd = Math.asin(v.set(0, 0, -1).transformDirection(bones[BONE.chest].matrixWorld).y);
    f.feet = ['L', 'R'].map((s) => {
      const w = bones[BONE[`foot${s}`]].matrixWorld;
      const leg = bones[BONE[`thigh${s}`]].getWorldPosition(a).distanceTo(bones[BONE[`foot${s}`]].getWorldPosition(b)) / (m.thigh + m.shin);
      const goal = (p.frame ? v.copy(p.rig.feet[s === 'L' ? 0 : 1]).applyMatrix4(p.mesh.matrixWorld) : p.root.localToWorld(v.copy(p.rig.feet[s === 'L' ? 0 : 1]))); // where the pose wants the ankle
      return { heel: heel.clone().applyMatrix4(w), ball: ball.clone().applyMatrix4(bones[BONE[`toe${s}`]].matrixWorld), leg, miss: goal.distanceTo(b) };
    });
    // How close elbow..fingertips come to the middle of the head.
    const head = bones[BONE.head].localToWorld(a.set(0, 0.1 * m.head, 0.01)).clone();
    f.clear = Math.min(...['L', 'R'].map((s) => {
      const e = bones[BONE[`fore${s}`]].getWorldPosition(new THREE.Vector3()); const h2 = bones[BONE[`grip2${s}`]].getWorldPosition(new THREE.Vector3());
      return new THREE.Line3(e, h2).closestPointToPoint(head, true, b).distanceTo(head);
    }));
    f.up = ['L', 'R'].map((s) => { // upper arm above horizontal, in degrees, and the hand over the head bone
      const s0 = bones[BONE[`arm${s}`]].getWorldPosition(new THREE.Vector3()); const h2 = bones[BONE[`hand${s}`]].getWorldPosition(b);
      return (Math.atan2(h2.y - s0.y, Math.hypot(h2.x - s0.x, h2.z - s0.z)) * 180) / Math.PI;
    });
    f.step = p.feet?.pair.map((q) => ({ isDown: q.isDown, k: q.k, time: q.time, air: p.body.air[q.i] }));
    frames.push(f);
  }
  p.dispose();
  return frames;
}

/** The worst of everything in one list of frames. */
export function judge(frames, { floor = 0.006, sitting = false } = {}) {
  const out = { jump: {}, slide: 0, stand: 0, slides: [], under: 0, miss: 0, clear: 9 };
  for (const k of NAMES) {
    let worst = 0; let when = 0;
    for (let i = 2; i < frames.length; i++) {
      const [p, q, r] = [frames[i - 2], frames[i - 1], frames[i]];
      const d = a.subVectors(r.at[k], q.at[k]).divideScalar(r.dt).sub(b.subVectors(q.at[k], p.at[k]).divideScalar(q.dt)).length();
      if (d > worst) { worst = d; when = r.t; }
    }
    out.jump[k] = [worst, when];
  }
  for (const side of [0, 1]) for (const part of ['heel', 'ball']) {
    let from = null;
    let far = 0; let t0 = 0; let was = null; let stand = 0; // stand: only while the foot is locked to the floor
    const close = (t) => { if (from && far > 0.015) out.slides.push([`${side ? 'R' : 'L'} ${part}`, t0, t, far]); out.slide = Math.max(out.slide, far); from = null; far = 0; };
    for (const f of frames) {
      if (sitting && f.pose.startsWith('sit')) { close(f.t); continue; }
      const q = f.feet[side][part]; const other = f.feet[side][part === 'heel' ? 'ball' : 'heel'];
      out.under = Math.min(out.under, q.y);
      if (q.y < floor && q.y <= other.y + 0.004) {
        if (!from) { from = q; t0 = f.t; } else { const d = Math.hypot(q.x - from.x, q.z - from.z); far = Math.max(far, d); if (f.step?.[side].isDown && was) stand = Math.max(stand, Math.hypot(q.x - was.x, q.z - was.z)); }
        was = f.step?.[side].isDown ? was || q : null;
      } else { close(f.t); was = null; }
    }
    close(frames.at(-1).t);
    out.stand = Math.max(out.stand, stand);
  }
  for (const f of frames) {
    out.clear = Math.min(out.clear, f.clear);
    for (const q of f.feet) out.miss = Math.max(out.miss, q.miss);
  }
  return out;
}

if (globalThis.process && process.argv[1] === import.meta.filename) {
  const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
  const js = opt('js', '../public/js'); // from this file
  const kit = await load(js);
  const only = opt('only')?.split(',') || [...Object.keys(SCENES), ...Object.keys(AGENTS)];
  const fps = Number(opt('fps', 60));
  const bump = process.argv.includes('--bump'); // every 20th frame takes 60 ms
  const dt = (n) => (bump && n % 20 === 19 ? 0.06 : 1 / fps);
  console.log(`${js} at ${fps} a second${bump ? ' with frames of 60 ms' : ''}. Change of speed from one frame to the next in m/s @ when; cm`);
  for (const name of only) {
    const agent = name in AGENTS;
    const frames = play(kit, name, { dt, seed: opt('seed', agent ? 'boss' : 'player'), role: opt('role', agent ? (name === 'rounds' ? 'manager' : 'lead') : 'player') });
    const j = judge(frames, { sitting: true });
    console.log(name.padEnd(9), Object.entries(j.jump).map(([k, [d, t]]) => `${k} ${d.toFixed(2)}@${t.toFixed(2)}`).join('  '), '| slide', (j.slide * 100).toFixed(1), `(${j.slides.length})`, 'standing', (j.stand * 100).toFixed(1), '| under', (j.under * 100).toFixed(1), '| miss', (j.miss * 100).toFixed(1), '| head', (j.clear * 100).toFixed(1));
    if (process.argv.includes('--slides')) for (const [w, t0, t1, d] of j.slides) console.log('    ', w, t0.toFixed(2), t1.toFixed(2), (d * 100).toFixed(1));
  }
}
