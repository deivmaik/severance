// Turns a short list of pose numbers into bone rotations. Arms and legs are solved from where the hand
// or the foot should be, so keys get touched and planted feet stay planted.
import * as THREE from 'three';
import { ARM_REST, BONE } from './frame.js';
import { clamp, lerp, smooth } from './util.js';

const BODY = ['hipX', 'hipY', 'hipZ', 'hipP', 'hipT', 'hipR', 'spP', 'spT', 'spR', 'chP', 'chT', 'chR', 'nkP', 'nkT', 'nkR', 'hdP', 'hdT', 'hdR', 'cup', 'tab'];
const SIDE = [
  'clUp', 'clFw', // shoulder up, forward
  'sw', 'ab', 'tw', 'el', 'wr', // free arm: swing, away from the body, twist, elbow, wrist
  'ik', 'hx', 'hy', 'hz', 'ex', 'ey', 'ez', // wrist goal and the way the elbow points, and how much they count
  'fx', 'fy', 'fz', 'nx', 'ny', 'nz', // where the fingers and the palm face
  'hh', 'qx', 'qy', 'qz', // wrist goal measured from the head instead
  'pt', // arm stretched towards the look target
  'ix', 'ix2', 'gr', 'gr2', 'th', // finger bends
  'ax', 'ay', 'az', 'fp', 'fy2', 'tb', 'kx', 'ky', 'kz', // ankle (height above flat), foot pitch and turn, toe bend, knee direction
];
/** Index of every pose number: P for the trunk, L and R for the two sides. */
export const P = Object.freeze(Object.fromEntries(BODY.map((n, i) => [n, i])));
export const L = Object.freeze(Object.fromEntries(SIDE.map((n, i) => [n, BODY.length + i])));
export const R = Object.freeze(Object.fromEntries(SIDE.map((n, i) => [n, BODY.length + SIDE.length + i])));
export const POSE_SIZE = BODY.length + SIDE.length * 2;

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const NONE = Q();
const basis = new THREE.Matrix4();
const c1 = V(); const c2 = V(); const c3 = V();

/** The turn that lines up two crossing directions with the axes. */
function facing(a, h, out) {
  c1.copy(a).normalize();
  c2.copy(h).addScaledVector(c1, -h.dot(c1)).normalize();
  c3.crossVectors(c1, c2);
  return out.setFromRotationMatrix(basis.makeBasis(c1, c2, c3));
}

function restFrames(s) {
  const d = new THREE.Vector3(s * Math.sin(ARM_REST), -Math.cos(ARM_REST), 0);
  const hinge = V().crossVectors(d, Z);
  const palm = new THREE.Vector3(-s * Math.cos(ARM_REST), -Math.sin(ARM_REST), 0);
  return { s, d, hinge, arm: facing(d, hinge, Q()).invert(), hand: facing(d, palm, Q()).invert(), curl: new THREE.Vector3(0, 0, -s) };
}
const SIDES = [
  { ...restFrames(1), n: 'L', at: L },
  { ...restFrames(-1), n: 'R', at: R },
].map((o) => ({ ...o, b: Object.fromEntries(['clav', 'arm', 'shoulder', 'shoulder2', 'shoulder3', 'pit', 'fore', 'elbow', 'hand', 'thumb', 'index', 'index2', 'grip', 'grip2', 'thigh', 'hip', 'tail', 'shin', 'knee', 'foot', 'toe', 'eye', 'lid'].map((k) => [k, BONE[k + o.n]])) }));
const PULL = 0.055;
/** The bones that are turned, not solved, from one pose to the next. */
const ARM_BONES = SIDES.flatMap(({ b }) => ['clav', 'arm', 'fore', 'hand', 'index', 'index2', 'grip', 'grip2', 'thumb'].map((k) => b[k]));
const LEG = facing(new THREE.Vector3(0, -1, 0), X, Q()).invert();

const e = new THREE.Euler(0, 0, 0, 'YXZ');
const turn = (p, t, r, out) => out.setFromEuler(e.set(p, t, r));

const qHips = Q(); const qSpine = Q(); const qChest = Q(); const qNeck = Q(); const qHead = Q();
const qClav = Q(); const qUp = Q(); const qLow = Q(); const qEnd = Q(); const qA = Q(); const qB = Q();
const pHips = V(); const pChest = V(); const pNeck = V(); const pHead = V(); const pRoot = V(); const pMid = V();
const goal = V(); const pole = V(); const dir = V(); const side = V(); const hinge = V(); const v1 = V(); const v2 = V();

/** Two-bone limb: from `root` to `goal`, middle joint towards `pole`. Leaves qUp, qLow and pMid. */
function limb(root, to, pole_, l1, l2, frame) {
  dir.subVectors(to, root);
  const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.9995);
  dir.normalize();
  side.copy(pole_).addScaledVector(dir, -pole_.dot(dir)).normalize();
  const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const sin = Math.sqrt(1 - cos * cos);
  v1.copy(dir).multiplyScalar(cos).addScaledVector(side, sin);
  pMid.copy(root).addScaledVector(v1, l1);
  v2.copy(root).addScaledVector(dir, d).sub(pMid).normalize();
  hinge.crossVectors(side, dir);
  facing(v1, hinge, qUp).multiply(frame);
  facing(v2, hinge, qLow).multiply(frame);
}

export class Rig {
  constructor(m, bones, rest) {
    this.m = m;
    this.bones = bones;
    const off = (name, from) => rest[BONE[name]].clone().sub(rest[BONE[from]]);
    this.off = { spine: off('spine', 'hips'), chest: off('chest', 'spine'), neck: off('neck', 'chest'), head: off('head', 'neck'), clav: off('clavL', 'chest'), arm: off('armL', 'clavL'), pit: off('pitL', 'chest'), thigh: off('thighL', 'hips') };
    this.headAt = V(); // model space, for labels
    this.feet = [V(), V()];
    this.hips = V();
    this.held = ARM_BONES.map(Q);
    this.free = [{ value: 9 }, { value: 9 }]; this.front = [{ value: 9 }, { value: 9 }]; // metres to the wall beside and in front of each arm
    this.away = [[Q(), Q()], [Q(), Q()]]; // how far each arm is turned away from it
  }

  /** Remembers how the arms are now, to turn on from there. */
  holdArms() { ARM_BONES.forEach((i, n) => this.held[n].copy(this.bones[i].quaternion)); }

  local(i, world, parent) { this.bones[i].quaternion.copy(parent).invert().multiply(world); }
  half(i, from) { this.bones[i].quaternion.copy(NONE).slerp(this.bones[from].quaternion, 0.5); }

  /**
   * o: pose numbers. gaze: { yaw, pitch, eyeYaw, eyePitch, blink, aim }. swing: { badgeP, badgeR, hairP, hairR }
   * arms: pose numbers for the arms; k: how much of the way that is left they cover now. Trunk and legs can blend
   * as numbers, but a hand that turns over would pass through "facing nowhere" and snap, so the bones of the arms
   * turn on from how they were last seen.
   */
  apply(o, gaze, swing, arms, k, dt = 1) {
    const { bones, off, m } = this;
    turn(o[P.hipP], o[P.hipT], o[P.hipR], qHips);
    turn(o[P.spP], o[P.spT], o[P.spR], bones[BONE.spine].quaternion);
    qSpine.copy(qHips).multiply(bones[BONE.spine].quaternion);
    turn(o[P.chP] + gaze.pitch * 0.08, o[P.chT] + gaze.yaw * 0.14, o[P.chR], bones[BONE.chest].quaternion);
    qChest.copy(qSpine).multiply(bones[BONE.chest].quaternion);
    turn(o[P.nkP] + gaze.pitch * 0.36, o[P.nkT] + gaze.yaw * 0.36, o[P.nkR], bones[BONE.neck].quaternion);
    qNeck.copy(qChest).multiply(bones[BONE.neck].quaternion);
    turn(o[P.hdP] + gaze.pitch * 0.56, o[P.hdT] + gaze.yaw * 0.5, o[P.hdR] - gaze.yaw * 0.05, bones[BONE.head].quaternion);
    qHead.copy(qNeck).multiply(bones[BONE.head].quaternion);

    pHips.set(o[P.hipX], o[P.hipY], o[P.hipZ]);
    bones[BONE.hips].position.copy(pHips);
    bones[BONE.hips].quaternion.copy(qHips);
    pChest.copy(off.spine).applyQuaternion(qHips).add(pHips).add(v1.copy(off.chest).applyQuaternion(qSpine));
    pNeck.copy(off.neck).applyQuaternion(qChest).add(pChest);
    pHead.copy(off.head).applyQuaternion(qNeck).add(pNeck);
    this.headAt.set(0, 0.075, 0.01).applyQuaternion(qHead).add(pHead);
    this.hips.copy(pHips);

    turn(swing.badgeP, 0, swing.badgeR, bones[BONE.badge].quaternion);
    turn(swing.hairP, 0, swing.hairR, bones[BONE.hair].quaternion);
    bones[BONE.cup].scale.setScalar(Math.max(0.0001, o[P.cup]));
    bones[BONE.tablet].scale.setScalar(Math.max(0.0001, o[P.tab]));

    for (const S of SIDES) {
      this.arm(arms, S, gaze);
      this.leg(o, S);
      turn(gaze.eyePitch, gaze.eyeYaw, 0, bones[S.b.eye].quaternion);
      bones[S.b.lid].quaternion.setFromAxisAngle(X, gaze.blink * 0.98 + clamp(gaze.eyePitch * 0.7, -0.1, 0.35));
    }
    if (k < 1) { ARM_BONES.forEach((i, n) => bones[i].quaternion.slerp(this.held[n], 1 - k)); this.holdArms(); }
    for (const S of SIDES) { this.keepOut(S, dt); this.shoulder(S); this.half(S.b.elbow, S.b.fore); }
  }

  /** An arm that would reach into the wall beside them turns at the shoulder: round in front, or straight up when there is a wall there too. */
  keepOut({ b, d, s }, dt) {
    const { bones, off, m } = this;
    const i = s > 0 ? 0 : 1;
    const [soon, now] = this.away[i];
    const free = this.free[i].value;
    const front = this.front[i].value;
    if (free > 1 && front > 1 && now.w > 0.99999 && soon.w > 0.99999) return;
    qClav.copy(qChest).multiply(bones[b.clav].quaternion);
    pRoot.copy(off.clav); pRoot.x *= s; pRoot.applyQuaternion(qChest).add(pChest);
    v1.copy(off.arm); v1.x *= s; pRoot.add(v1.applyQuaternion(qClav));
    qEnd.copy(qClav).multiply(bones[b.arm].quaternion);
    qUp.copy(qEnd);
    const beside = Math.max(-0.02, free - 0.07 - s * pRoot.x); // but never over the head
    const before = Math.max(0.06, front - 0.08 - pRoot.z); // and never back, there the shoulder would fold
    for (const far of [0, 1]) { // the elbow, then the wrist with the fingers
      v1.copy(d).applyQuaternion(qUp).multiplyScalar(m.upper);
      if (far) v1.add(v2.copy(d).applyQuaternion(qLow.copy(qUp).multiply(bones[b.fore].quaternion)).multiplyScalar(m.fore));
      const l = v1.length(); const isUp = smooth(-0.2, 0.3, v1.y / l);
      const wide = Math.min(s * v1.x, far ? Math.min(beside, (beside + 0.03) / 1.3) : beside);
      const over = s * v1.x - wide;
      const ahead = Math.sqrt(Math.max(0, l * l - v1.y ** 2 - wide * wide)); // as high as it was; an arm that hangs only hangs closer
      let z = lerp(v1.z, ahead, smooth(-0.95, -0.55, v1.y / l) * clamp(over / 0.12));
      const past = Math.max(0, z - (far ? Math.min(before, (before + 0.03) / 1.3) : before)) * isUp;
      if (over + past <= 0) continue;
      z -= past;
      v2.set(0, v1.y + past * 2, z).setLength(Math.sqrt(Math.max(1e-4, l * l - wide * wide)));
      v2.x = s * wide;
      qUp.premultiply(qA.setFromUnitVectors(v1.normalize(), v2.normalize()));
    }
    const k = 1 - Math.exp(-dt / 0.022); // twice, so it starts and stops softly
    soon.slerp(qUp.multiply(qEnd.invert()), k);
    now.slerp(soon, k);
    qUp.copy(now).multiply(qEnd.invert());
    this.local(b.arm, qUp, qClav);
  }

  /**
   * The bones under the cloth of the shoulder. They follow where the arm points and leave out how it twists. The first
   * two turn about a point deeper in the body, on the side the arm moves away from: like a shoulder blade they lift the
   * cloth that is folded in between arm and neck, where it would be pinched.
   */
  shoulder({ b, d, s }) {
    const { bones, off, m } = this;
    dir.copy(d).applyQuaternion(bones[b.arm].quaternion);
    qA.setFromUnitVectors(d, dir);
    bones[b.shoulder3].quaternion.copy(qA);
    const angle = Math.acos(clamp(dir.dot(d), -1, 1));
    const deep = clamp((dir.y - d.y) * 1.5) * m.k;
    side.copy(dir).addScaledVector(d, -dir.dot(d)).normalize();
    for (const [i, part, depth] of [[b.shoulder, 1 / 3, 0.09 * deep], [b.shoulder2, 2 / 3, 0.05 * deep]]) {
      bones[i].quaternion.copy(NONE).slerp(qA, part);
      const p = bones[i].position.copy(off.arm); p.x *= s;
      p.addScaledVector(side, depth * (Math.cos(angle * part) - 1)).addScaledVector(d, -depth * Math.sin(angle * part));
    }
    // The cloth under the arm is pulled along the way the arm goes, and a little outwards, in a round line to the arm.
    dir.applyQuaternion(bones[b.clav].quaternion).sub(d);
    dir.x += s * 0.3 * dir.y;
    const pit = bones[b.pit].position.copy(off.pit); pit.x *= s;
    pit.addScaledVector(dir, PULL * m.k);
  }

  arm(o, S, gaze) {
    const { bones, off, m } = this;
    const { at, s, b } = S;
    turn(0, -s * o[at.clFw], s * o[at.clUp], bones[b.clav].quaternion);
    qClav.copy(qChest).multiply(bones[b.clav].quaternion);
    pRoot.copy(off.clav); pRoot.x *= s;
    pRoot.applyQuaternion(qChest).add(pChest);
    v1.copy(off.arm); v1.x *= s;
    pRoot.add(v1.applyQuaternion(qClav));

    // Free arm first: swing it from the shoulder, bend it at the elbow, and see where the wrist ends up.
    qA.setFromAxisAngle(X, -o[at.sw]);
    qA.multiply(qB.setFromAxisAngle(Z, s * (o[at.ab] - ARM_REST)));
    qA.multiply(qB.setFromAxisAngle(S.d, -s * o[at.tw]));
    qUp.copy(qClav).multiply(qA);
    qLow.copy(qUp).multiply(qB.setFromAxisAngle(S.hinge, o[at.el]));
    goal.copy(S.d).applyQuaternion(qUp).multiplyScalar(m.upper).add(v1.copy(S.d).applyQuaternion(qLow).multiplyScalar(m.fore)).add(pRoot);
    pole.set(0, 0, -1).applyQuaternion(qUp);
    qEnd.copy(qLow).multiply(qB.setFromAxisAngle(S.hinge, o[at.wr]));

    const w = o[at.ik];
    if (w > 0.001) {
      v1.set(o[at.hx], o[at.hy], o[at.hz]);
      if (o[at.hh] > 0.001) v1.lerp(v2.set(o[at.qx], o[at.qy], o[at.qz]).applyQuaternion(qHead).add(pHead), o[at.hh]);
      if (o[at.pt] > 0.001) v1.lerp(v2.subVectors(gaze.aim, pRoot).normalize().multiplyScalar((m.upper + m.fore) * 0.965).add(pRoot), o[at.pt]);
      goal.lerp(v1, w);
      pole.lerp(v1.set(o[at.ex], o[at.ey], o[at.ez]).normalize(), w);
      v1.set(o[at.fx], o[at.fy], o[at.fz]);
      v2.set(o[at.nx], o[at.ny], o[at.nz]);
      if (o[at.pt] > 0.001) v1.lerp(dir.subVectors(gaze.aim, pRoot).normalize(), o[at.pt]);
      facing(v1, v2, qA).multiply(S.hand);
      if (o[at.hh] > 0.001) qA.slerp(qB.copy(qHead).multiply(qA), o[at.hh]); // on the head, turn with the head
      qEnd.slerp(qA, w);
    }
    limb(pRoot, goal, pole, m.upper, m.fore, S.arm);
    this.local(b.arm, qUp, qClav);
    this.local(b.fore, qLow, qUp);
    this.local(b.hand, qEnd, qLow);
    bones[b.index].quaternion.setFromAxisAngle(S.curl, o[at.ix]);
    bones[b.index2].quaternion.setFromAxisAngle(S.curl, o[at.ix2]);
    bones[b.grip].quaternion.setFromAxisAngle(S.curl, o[at.gr]);
    bones[b.grip2].quaternion.setFromAxisAngle(S.curl, o[at.gr2]);
    bones[b.thumb].quaternion.setFromAxisAngle(S.d, -s * o[at.th]);
  }

  leg(o, S) {
    const { bones, off, m } = this;
    const { at, s, b } = S;
    pRoot.copy(off.thigh); pRoot.x *= s;
    pRoot.applyQuaternion(qHips).add(pHips);
    goal.set(o[at.ax], m.ankleY + o[at.ay], o[at.az]);
    pole.set(o[at.kx], o[at.ky], o[at.kz]);
    limb(pRoot, goal, pole, m.thigh, m.shin, LEG);
    this.local(b.thigh, qUp, qHips);
    this.half(b.hip, b.thigh);
    dir.set(0, -1, 0).applyQuaternion(bones[b.thigh].quaternion);
    const back = Math.atan2(-dir.z, -dir.y);
    bones[b.tail].quaternion.setFromAxisAngle(X, (back + Math.hypot(back, 0.1)) / 2); // no kink when the leg passes the hips
    this.local(b.shin, qLow, qUp);
    this.half(b.knee, b.shin);
    turn(o[at.fp], s * o[at.fy2], 0, qEnd);
    this.local(b.foot, qEnd, qLow);
    bones[b.toe].quaternion.setFromAxisAngle(X, o[at.tb]);
    this.feet[s > 0 ? 0 : 1].copy(goal);
  }
}
