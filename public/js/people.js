// The people on the floor. Each one is a single skinned mesh made from their seed, moved by a handful of
// pose numbers. They share one material, one stack of textures and one set of soft floor shadows.
import * as THREE from 'three';
import { createLayers } from './people/layers.js';
import { createMaterial } from './people/material.js';
import { createLook } from './people/look.js';
import { buildPerson } from './people/build.js';
import { BONE, createSkeleton } from './people/frame.js';
import { L, P, POSE_SIZE, R, Rig } from './people/rig.js';
import { cadence, coast, ease, Feet, lean, momentum, pose as strike, REACH, room, squash, thrill } from './people/poses.js';
import { clamp, lerp, random, smooth } from './people/util.js';

const FAR = 9; // metres; further away people swap to the light version
const MAX = 256;
const ARMS = ['L', 'R'].flatMap((s) => ['clav', 'arm', 'fore', 'hand', 'index', 'index2', 'grip', 'grip2', 'thumb'].map((n) => BONE[n + s])); // in the order of rig.held
const FOOT = ['ax', 'ay', 'az', 'fp', 'fy2', 'tb', 'kx', 'ky', 'kz'];

const hitShape = new THREE.CylinderGeometry(0.27, 0.27, 1, 8).translate(0, 0.5, 0);
const unseen = new THREE.MeshBasicMaterial({ visible: false });
const tmp = new THREE.Vector3();
const ball = new THREE.Sphere();
const frustum = new THREE.Frustum();
const viewProjection = new THREE.Matrix4();
const spin = new THREE.Quaternion();

const angle = (a) => { let b = a % (Math.PI * 2); if (b > Math.PI) b -= Math.PI * 2; if (b < -Math.PI) b += Math.PI * 2; return b; };
const settle = (dt, rate) => 1 - Math.exp(-dt * rate);

/** What is left of a sudden change: it starts with the whole difference and its speed, and ends at nothing without a jolt. */
class Rest {
  constructor() { this.value = 0; this.x = 0; this.v = 0; this.t = 0; this.time = 0; }

  start(x, v, time) { this.x = x; this.v = v; this.t = 0; this.time = time; this.value = x; }

  step(dt) {
    if (this.t >= this.time) return this.value = 0;
    this.t = Math.min(this.time, this.t + dt);
    const f = this.t / this.time;
    return this.value = this.x * (1 - ease(f)) + this.v * this.time * coast(f);
  }
}

export class Person {
  constructor(id, look, material) {
    const { m, near, far } = buildPerson(look);
    const { bones, rest, skeleton } = createSkeleton(m);
    this.id = id;
    this.look = look;
    this.near = near.geometry;
    this.far = far.geometry;
    this.skeleton = skeleton;
    this.rig = new Rig(m, bones, rest);

    this.root = new THREE.Group();
    this.mesh = new THREE.SkinnedMesh(this.near, material);
    this.mesh.add(bones[0]);
    this.mesh.bind(skeleton, new THREE.Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0.05), 1.15);
    this.mesh.receiveShadow = true;
    this.hitbox = new THREE.Mesh(hitShape, unseen);
    this.hitbox.userData.personId = id;
    this.root.add(this.mesh, this.hitbox);
    // Where the body is seen. The root can stop, turn or be put on a chair from one frame to the next; a body can't.
    this.frame = { position: new THREE.Vector3(), rotation: { y: 0 } };
    this.late = { x: new Rest(), z: new Rest(), ry: new Rest() };
    this.round = { x: 0, z: 0, f: 1, time: 1 }; // the way round the back of a chair
    this.byChair = false;
    this.was = { x: 0, z: 0, ry: 0, vx: 0, vz: 0, vry: 0, sx: 0, sz: 0, sry: 0, svx: 0, svz: 0, svry: 0 }; // root, then body
    this.feet = new Feet();

    const r = random(`habits${look.seed}`);
    this.r = r;
    // Habits: what makes two people in the same pose look different.
    this.body = {
      m, phase: r.range(0, 60), breath: r.range(1.3, 1.75), speed: 0, stride: r.next(), swagger: r.range(0.85, 1.12),
      legs: r.pick([[0, 0.05, 0.01], [0.07, -0.02, 0.015], [-0.13, 0.05, 0], [0.06, -0.15, 0.01], [-0.02, 0.02, 0.05], [0.1, 0.06, 0.02], [-0.12, -0.14, 0.01]]),
      jiggle: r.chance(0.3), thinks: r.chance(0.7) ? 1 : 0, drinks: look.drinks, sipEvery: r.range(9, 15), carries: look.role === 'manager',
      shoulderSit: 0, want: new THREE.Vector3(), gazeKind: 'wander', foot: { y: 0, z: 0, p: 0 },
    };
    Object.assign(this.body, { doom: 0, swiped: 9, laugh: 0 }); // scrolling: how far gone, seconds since the last one, how funny it was
    Object.assign(this.body, momentum(), { air: [0, 0] });
    this.rig.free = this.body.free; this.rig.front = this.body.front;
    this.body.shoulderSit = 0.46 + 0.09 * m.k * m.bulk + (m.shoulderY - m.hipY);

    this.pose = 'stand';
    this.now = new Float32Array(POSE_SIZE);
    this.before = new Float32Array(POSE_SIZE); // one frame ago
    this.to = new Float32Array(POSE_SIZE);
    this.off = new Float32Array(POSE_SIZE); // how far it was from the new pose when that began, and how fast it moved
    this.rate = new Float32Array(POSE_SIZE);
    this.arms = ARMS.map(() => ({ was: new THREE.Quaternion(), axis: new THREE.Vector3(), rate: 0 }));
    this.lastDt = 1 / 60;
    this.since = 1; // seconds since the last change of pose
    this.fade = 1;
    this.fadeTime = 0;
    this.fresh = true; // nothing shown yet, so the first pose does not blend from zero
    this.target = null;
    this.targetAt = new THREE.Vector3();
    this.gaze = { yaw: 0, pitch: 0, eyeYaw: 0, eyePitch: 0, blink: 0, aim: new THREE.Vector3(0, 1.2, 1) };
    this.glance = { yaw: 0, pitch: 0, until: 0 };
    this.blinkAt = r.range(0.5, 4);
    this.swing = { badgeP: 0, badgeR: 0, hairP: 0, hairR: 0, vP: 0, vR: 0, hP: 0, hR: 0 };
    this.owed = 0; // time not animated yet, while nobody was looking
    this.fitHitbox();
  }

  setPose(name, { fade = 0.35 } = {}) {
    if (name === this.pose) return;
    if (name === 'walk' && this.body.speed < 0.5) this.body.stride = this.feet.first === 0 ? 0.58 : 0.08; // a foot goes up right away
    this.byChair = name.startsWith('sit') || this.pose.startsWith('sit');
    const isCalm = [name, this.pose].some((n) => n !== 'walk' && n !== 'stand'); // hands that go to a chin or a tablet take their time
    this.pose = name;
    this.since = 0;
    this.rig.holdArms();
    this.fade = this.fresh ? 1 : 0;
    this.fadeTime = Math.max(isCalm ? 0.55 : 0.001, fade);
    this.fitHitbox();
  }

  setSpeed(mps) { this.body.speed = mps; }

  lookAt(point) {
    this.target = point ? this.targetAt.set(point.x, point.y, point.z) : null;
  }

  headPosition(out) {
    out.copy(this.rig.headAt);
    const { position: p, rotation } = this.frame;
    const c = Math.cos(rotation.y); const s = Math.sin(rotation.y);
    return out.set(p.x + out.x * c + out.z * s, p.y + out.y, p.z + out.z * c - out.x * s);
  }

  setVisible(on) { this.mesh.visible = on; }

  fitHitbox() {
    const sits = this.pose.startsWith('sit');
    this.hitbox.scale.set(1.1, sits ? 1.34 : this.body.m.H + 0.06, sits ? 1.25 : 1.1);
    this.hitbox.position.z = sits ? 0.06 : 0;
  }

  /** World point into the space of this person. */
  toLocal(from, out) {
    const { position: p, rotation } = this.frame;
    const c = Math.cos(rotation.y); const s = Math.sin(rotation.y);
    const x = from.x - p.x; const z = from.z - p.z;
    return out.set(x * c - z * s, from.y - p.y, x * s + z * c);
  }

  /** Moves the body along with the root, but softly where the root jumps. Says whether it was put somewhere else instead. */
  follow(dt) {
    const { position: p, rotation } = this.root;
    const { frame, late, was, round } = this;
    const dx = p.x - was.x; const dz = p.z - was.z; const dry = angle(rotation.y - was.ry);
    const jump = Math.hypot(dx, dz);
    const isPut = this.fresh || dt > 0.4 || jump > 1.3;
    const isMoved = this.since === 0 && jump > 0.3; // onto a chair or off it
    let vx = isMoved || isPut ? 0 : dx / dt; let vz = isMoved || isPut ? 0 : dz / dt; let vry = isMoved || isPut ? 0 : dry / dt;
    if (isPut) { for (const r of [late.x, late.z, late.ry]) r.start(0, 0, 0); round.f = 1; } else {
      const jolt = Math.hypot(vx - was.vx, vz - was.vz);
      const isNew = this.since < 0.1;
      const isStopped = !isNew && Math.hypot(vx, vz) < 0.6 * Math.hypot(was.vx, was.vz); // by a wall, and that may be hard
      if (isMoved || (jolt > (isNew ? 0.7 : 0.7 + 40 * dt) && !isStopped)) {
        const time = isMoved ? 0.8 : Math.min(0.32, 0.4 / jolt);
        if (isMoved) this.fadeTime = Math.max(this.fadeTime, this.pose.startsWith('sit') ? 0.85 : 0.5);
        if (isMoved && this.byChair) { // past the side they were going to
          const c = Math.cos(rotation.y); const s = Math.sin(rotation.y);
          const on = was.svx * c - was.svz * s;
          const side = (Math.abs(on) > 0.3 ? on : this.body.legs[0]) > 0 ? 0.4 : -0.4;
          round.x = side * c; round.z = -side * s; round.f = 0; round.time = time;
        }
        late.x.start(was.sx - p.x + vx * dt, was.svx - vx, time); late.z.start(was.sz - p.z + vz * dt, was.svz - vz, time);
      }
      if (isMoved || Math.abs(vry - was.vry) > 4) late.ry.start(angle(was.sry - rotation.y) + vry * dt, clamp(was.svry - vry, -30, 30), isMoved ? 0.7 : 0.34);
    }
    was.x = p.x; was.z = p.z; was.ry = rotation.y; was.vx = vx; was.vz = vz; was.vry = vry;
    round.f = Math.min(1, round.f + dt / round.time);
    const out = Math.sin(Math.PI * round.f) ** 2;
    const x = p.x + late.x.step(dt) + round.x * out; const z = p.z + late.z.step(dt) + round.z * out; const ry = rotation.y + late.ry.step(dt);
    was.svx = isPut ? 0 : (x - was.sx) / dt; was.svz = isPut ? 0 : (z - was.sz) / dt; was.svry = isPut ? 0 : angle(ry - was.sry) / dt;
    was.sx = x; was.sz = z; was.sry = ry;
    frame.position.set(x, p.y, z); frame.rotation.y = ry;
    const c = Math.cos(rotation.y); const s = Math.sin(rotation.y);
    this.mesh.position.set((x - p.x) * c - (z - p.z) * s, 0, (x - p.x) * s + (z - p.z) * c);
    this.mesh.rotation.y = late.ry.value;
    return isPut;
  }

  update(dt, time, camera, walls = []) {
    if (dt <= 0) return;
    const b = this.body;
    const isPut = this.follow(dt);
    if (b.speed > 0.01) b.stride = (b.stride + dt * cadence(b.speed)) % 1;
    b.swiped += dt;
    b.laugh = Math.max(0, b.laugh - dt / 1.2);
    thrill(b, dt);
    lean(b, this.frame.rotation.y, dt, isPut);
    if (this.pose === 'walk' || this.pose === 'stand') room(b, this.frame, walls, dt, isPut);
    else for (const q of [...b.free, ...b.front]) q.to(REACH, 0.3, dt);
    strike(this.pose, this.to, b, time + b.phase);
    const { now: o, before, off, rate, to } = this;
    let arms = 1;
    if (this.fade < 1) {
      const swingTime = Math.min(0.35, this.fadeTime); // how long the old movement goes on
      if (this.fade === 0) {
        for (let i = 0; i < POSE_SIZE; i++) { off[i] = o[i] - to[i]; rate[i] = ((o[i] - before[i]) / this.lastDt) * swingTime; }
        this.swingOn(swingTime);
      }
      const past = ease(this.fade); const gone = coast(Math.min(1, (this.fade * this.fadeTime) / swingTime));
      before.set(o);
      this.fade = Math.min(1, this.fade + dt / this.fadeTime);
      const k = ease(this.fade); const v = coast(Math.min(1, (this.fade * this.fadeTime) / swingTime));
      arms = (k - past) / (1 - past);
      for (let i = 0; i < POSE_SIZE; i++) o[i] = to[i] + off[i] * (1 - k) + rate[i] * v;
      this.arms.forEach((a, n) => { if (a.rate) this.rig.held[n].premultiply(spin.setFromAxisAngle(a.axis, a.rate * (v - gone))); });
    } else { before.set(o); o.set(to); }
    for (const S of [L, R]) for (const n of FOOT) o[S[n]] = to[S[n]]; // the feet have their own way of getting there
    this.feet.place(o, b, this.was, dt, this.pose, isPut);
    this.lastDt = dt; this.since += dt;
    this.look_(dt, time, camera, o);
    this.dangle(dt, o);
    this.arms.forEach((a, n) => a.was.copy(this.rig.bones[ARMS[n]].quaternion));
    this.rig.apply(o, this.gaze, this.swing, to, arms, dt);
    const soft = this.pose === 'walk' ? squash(b) : 0;
    this.mesh.scale.set(1 - soft * 0.6, 1 + soft, 1 - soft * 0.6);
    this.fresh = false;
  }

  /** A new pose must not freeze arms that are on their way: remembers how each bone was turning. */
  swingOn(time) {
    this.arms.forEach((a, n) => {
      spin.copy(a.was).invert().premultiply(this.rig.bones[ARMS[n]].quaternion);
      if (spin.w < 0) spin.set(-spin.x, -spin.y, -spin.z, -spin.w);
      const sin = Math.hypot(spin.x, spin.y, spin.z);
      a.rate = sin < 1e-4 ? 0 : (Math.min(0.5, 2 * Math.atan2(sin, spin.w)) / this.lastDt) * time;
      if (a.rate) a.axis.set(spin.x, spin.y, spin.z).divideScalar(sin);
    });
  }

  /** Eyes go first, the head follows, the chest helps a little. */
  look_(dt, time, camera, o) {
    const { gaze, glance, body: b, rig, r } = this;
    if (time > glance.until || glance.until > time + 20) {
      glance.until = time + r.range(1.4, 4.6);
      const far = r.chance(0.3) ? 1 : 0.4;
      glance.yaw = r.range(-0.75, 0.75) * far;
      glance.pitch = r.range(-0.12, 0.16);
      if (Math.abs(glance.yaw) > 0.4) this.blinkAt = Math.min(this.blinkAt, 0.05);
    }
    let point = null;
    if (this.target) point = this.toLocal(this.target, tmp);
    else if (b.gazeKind === 'point' || b.gazeKind === 'down') point = tmp.copy(b.want);
    else if (b.gazeKind === 'viewer' && camera) point = this.toLocal(camera.position, tmp);
    let yaw = glance.yaw;
    let pitch = glance.pitch;
    if (b.gazeKind === 'ahead') { yaw *= 0.35; pitch *= 0.4; }
    if (point) {
      gaze.aim.copy(point);
      const x = point.x - rig.headAt.x; const y = point.y - rig.headAt.y; const z = point.z - rig.headAt.z;
      yaw = angle(Math.atan2(x, z) - (o[P.hipT] + o[P.spT] + o[P.chT] + o[P.nkT] + o[P.hdT]));
      pitch = Math.atan2(-y, Math.hypot(x, z)) - (o[P.hipP] + o[P.spP] + o[P.chP] + o[P.nkP] + o[P.hdP]);
      if (Math.abs(yaw) > 1.9) { yaw = 0; pitch = 0; } // behind them
      yaw = clamp(yaw, -1.3, 1.3) + glance.yaw * 0.06;
      pitch = clamp(pitch, -0.6, 0.7) + glance.pitch * 0.12;
    }
    const k = settle(dt, 5.5);
    gaze.yaw += (yaw * 0.84 - gaze.yaw) * k;
    gaze.pitch += (pitch * 0.76 - gaze.pitch) * k;
    const e = settle(dt, 22);
    gaze.eyeYaw += (clamp(yaw - gaze.yaw, -0.42, 0.42) - gaze.eyeYaw) * e;
    gaze.eyePitch += (clamp(pitch - gaze.pitch, -0.22, 0.3) - gaze.eyePitch) * e;

    this.blinkAt -= dt;
    if (this.blinkAt < -0.17) this.blinkAt = r.chance(0.15) ? 0.12 : r.range(1.8, 5.8);
    gaze.blink = this.blinkAt < 0 ? smooth(0, 0.055, -this.blinkAt) * smooth(0.17, 0.08, -this.blinkAt) : 0;
    if (this.pose === 'sit_scroll') gaze.blink = Math.max(gaze.blink, 0.34 * b.doom); // the lids get heavy
  }

  /** The card and long hair hang down whatever the body does, and swing with every step. */
  dangle(dt, o) {
    const w = this.swing;
    const lean = o[P.hipP] + o[P.spP] + o[P.chP];
    const tilt = o[P.hipR] + o[P.spR] + o[P.chR];
    const beat = Math.min(1, this.body.speed / 3) * Math.sin(this.body.stride * Math.PI * 4);
    const head = lean + o[P.nkP] + o[P.hdP] + this.gaze.pitch;
    const goalP = Math.min(0, -lean * 0.95) - Math.max(0, beat) * 0.28;
    const back = 1.5 * (o[P.nkP] + o[P.hdP] + this.gaze.pitch * 0.92); // a head that tips back lays its hair on the hood or the back
    const goalH = Math.max(clamp(-head * 0.62, -0.5, 0.16) + beat * 0.07, -back);
    let left = Math.min(dt, 0.1);
    while (left > 0) {
      const h = Math.min(left, 1 / 60);
      left -= h;
      w.vP += ((goalP - w.badgeP) * 90 - w.vP * 6) * h; w.badgeP = Math.min(0.03, w.badgeP + w.vP * h);
      w.vR += ((-tilt + beat * 0.12 - w.badgeR) * 80 - w.vR * 5) * h; w.badgeR += w.vR * h;
      w.hP += ((goalH - w.hairP) * 70 - w.hP * 9) * h; w.hairP = Math.max(-0.95 * back, w.hairP + w.hP * h);
      w.hR += ((-tilt * 0.4 + beat * 0.04 - w.hairR) * 70 - w.hR * 8) * h; w.hairR += w.hR * h;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.near.dispose();
    this.far.dispose();
    this.skeleton.dispose();
  }
}

/** Soft round shadows: one under the body and one under each foot, all people in one draw call. */
class Shadows {
  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 8; i++) f.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 1.7})`);
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
    this.texture = new THREE.CanvasTexture(c);
    this.geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({ map: this.texture, color: '#0c1a14', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX * 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.n = 0;
  }

  begin() { this.n = 0; }

  /** x, z in the space of the person; wide and long are half sizes. */
  put(at, x, z, wide, long) {
    if (this.n >= MAX * 3) return;
    const a = this.mesh.instanceMatrix.array;
    const k = this.n++ * 16;
    const c = Math.cos(at.rotation.y); const s = Math.sin(at.rotation.y);
    a[k] = c * wide; a[k + 1] = 0; a[k + 2] = -s * wide; a[k + 3] = 0;
    a[k + 4] = 0; a[k + 5] = 1; a[k + 6] = 0; a[k + 7] = 0;
    a[k + 8] = s * long; a[k + 9] = 0; a[k + 10] = c * long; a[k + 11] = 0;
    a[k + 12] = at.position.x + x * c + z * s; a[k + 13] = at.position.y + 0.006; a[k + 14] = at.position.z + z * c - x * s; a[k + 15] = 1;
  }

  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; }

  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); this.geometry.dispose(); this.material.dispose(); this.texture.dispose(); }
}

/** layers, material: for a second floor, which shares the paintings of the first and lights people in its own way. */
export function createPeople({ scene, layers = createLayers(), material = createMaterial(layers) }) {
  const shadows = new Shadows();
  const people = new Map();
  let tick = 0;
  scene.add(shadows.mesh);

  return {
    walls: [], // from the floor plan: arms that go up stay out of them

    add(id, { seed, role = 'lead' }) {
      people.get(id)?.dispose();
      const person = new Person(id, createLook(seed, role), material);
      people.set(id, person);
      scene.add(person.root);
      return person;
    },
    get: (id) => people.get(id) || null,
    remove(id) { people.get(id)?.dispose(); people.delete(id); },

    update(dt, time, camera) {
      tick++;
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      shadows.begin();
      let i = 0;
      for (const p of people.values()) {
        i++;
        const { root, frame, rig, mesh } = p;
        const d = Math.hypot(root.position.x - camera.position.x, root.position.z - camera.position.z);
        const light = d > (mesh.geometry === p.far ? FAR - 0.7 : FAR);
        const want = light ? p.far : p.near;
        if (mesh.geometry !== want) mesh.geometry = want;
        // People out of sight only keep time. Far ones move every other frame.
        p.owed += dt;
        ball.center.set(root.position.x, 1, root.position.z);
        ball.radius = 1.6;
        const seen = frustum.intersectsSphere(ball);
        if (p.fresh || (seen && (!light || (tick + i) % 2 === 0))) { p.update(p.owed, time, camera, this.walls); p.owed = 0; }
        if (!seen || !mesh.visible) continue;
        const sits = p.pose.startsWith('sit');
        shadows.put(frame, rig.hips.x, rig.hips.z + (sits ? 0.1 : 0), sits ? 0.42 : 0.36, sits ? 0.46 : 0.34);
        for (const f of rig.feet) {
          const k = lerp(1, 0.45, smooth(0.1, 0.4, f.y));
          shadows.put(frame, f.x, f.z + 0.06, 0.12 * k, 0.21 * k);
        }
      }
      shadows.end();
    },

    dispose() {
      for (const p of people.values()) p.dispose();
      people.clear();
      shadows.dispose();
      material.dispose();
      layers.dispose();
    },
  };
}
