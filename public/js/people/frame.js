// The skeleton: which bones there are, how they hang together, and where they sit in the rest pose.
// Rest pose: standing, arms 28 degrees away from the body, every bone unrotated. The person's left is +x.
import * as THREE from 'three';
import { rad } from './util.js';

const TREE = [
  ['hips', null], ['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck'],
  ['eyeL', 'head'], ['eyeR', 'head'], ['lidL', 'head'], ['lidR', 'head'],
  ['hair', 'head'], ['badge', 'chest'],
];
for (const s of ['L', 'R']) {
  TREE.push(
    [`clav${s}`, 'chest'], [`arm${s}`, `clav${s}`],
    [`shoulder${s}`, `clav${s}`], [`shoulder2${s}`, `clav${s}`], [`shoulder3${s}`, `clav${s}`], // a third, two thirds and all of the way the arm points
    [`pit${s}`, 'chest'], // the cloth under the arm
    [`fore${s}`, `arm${s}`], [`elbow${s}`, `arm${s}`], [`hand${s}`, `fore${s}`], // elbow, hip and knee turn half way, so bent cloth keeps its volume
    [`thumb${s}`, `hand${s}`], [`index${s}`, `hand${s}`], [`index2${s}`, `index${s}`], [`grip${s}`, `hand${s}`], [`grip2${s}`, `grip${s}`],
    [`thigh${s}`, 'hips'], [`hip${s}`, 'hips'], [`shin${s}`, `thigh${s}`], [`knee${s}`, `thigh${s}`],
    [`tail${s}`, 'hips'], // the back of a hem: a leg that goes back takes it along, one that goes forward or sits does not
    [`foot${s}`, `shin${s}`], [`toe${s}`, `foot${s}`],
  );
}
TREE.push(['cup', 'handR'], ['tablet', 'handL']);

export const BONE = Object.fromEntries(TREE.map(([name], i) => [name, i]));
const PARENT = TREE.map(([, parent]) => (parent ? BONE[parent] : -1));

export const ARM_REST = rad(28);

/** Every length of one body, in metres. `b` is look.body. */
export function measure(b) {
  const H = b.height;
  const k = H / 1.75;
  const m = { H, k, bulk: b.bulk, sole: b.sole };
  m.ankleY = 0.068 * k + b.sole;
  m.kneeY = 0.283 * H + b.sole - 0.02;
  m.hipY = 0.528 * H + b.sole - 0.025;
  m.hipX = 0.086 * k * b.hips;
  m.thigh = m.hipY - m.kneeY;
  m.shin = m.kneeY - m.ankleY;
  m.waistY = m.hipY + 0.1 * k;
  m.chestY = m.hipY + 0.24 * k;
  m.shoulderY = 0.813 * H + b.sole * 0.5;
  m.shoulderX = 0.176 * k * b.shoulders;
  m.neckY = m.shoulderY + 0.062 * k;
  m.head = b.head;
  m.chinY = H + b.sole * 0.5 - 0.232 * b.head;
  m.headZ = 0.02; // ears sit a little in front of the spine
  m.upper = 0.166 * H;
  m.fore = 0.148 * H;
  m.hand = 0.92 + (k - 1) * 1.1;
  return m;
}

/** Rest position of every bone in model space. */
function restPose(m) {
  const at = [];
  const put = (name, x, y, z) => { at[BONE[name]] = new THREE.Vector3(x, y, z); };
  put('hips', 0, m.hipY, 0);
  put('spine', 0, m.waistY, 0);
  put('chest', 0, m.chestY, -0.005);
  put('neck', 0, m.neckY, -0.02);
  put('head', 0, m.chinY + 0.045 * m.head, m.headZ - 0.012);
  const eye = eyeCentre(m);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    put(`eye${n}`, s * eye.x, eye.y, eye.z);
    put(`lid${n}`, s * eye.x, eye.y, eye.z);
    const dx = s * Math.sin(ARM_REST);
    const dy = -Math.cos(ARM_REST);
    const along = (d) => [s * m.shoulderX + dx * d, m.shoulderY + dy * d, -0.012];
    put(`clav${n}`, s * 0.025, m.shoulderY + 0.012, 0);
    put(`arm${n}`, ...along(0));
    put(`shoulder${n}`, ...along(0));
    put(`shoulder2${n}`, ...along(0));
    put(`shoulder3${n}`, ...along(0));
    put(`pit${n}`, s * m.shoulderX, m.shoulderY - 0.17 * m.k, -0.012);
    put(`fore${n}`, ...along(m.upper));
    put(`elbow${n}`, ...along(m.upper));
    const wrist = m.upper + m.fore;
    put(`hand${n}`, ...along(wrist));
    const h = m.hand;
    const f = (d, z, lift = 0) => { const p = along(wrist + d * h); return [p[0] + s * Math.cos(ARM_REST) * lift, p[1] + Math.sin(ARM_REST) * lift, p[2] + z * h]; };
    put(`thumb${n}`, ...f(0.024, 0.026, -0.008));
    put(`index${n}`, ...f(0.088, 0.027));
    put(`index2${n}`, ...f(0.126, 0.027));
    put(`grip${n}`, ...f(0.087, -0.01));
    put(`grip2${n}`, ...f(0.127, -0.01));
    put(`thigh${n}`, s * m.hipX, m.hipY, 0);
    put(`hip${n}`, s * m.hipX, m.hipY, 0);
    put(`tail${n}`, s * m.hipX, m.hipY, 0);
    put(`shin${n}`, s * m.hipX, m.kneeY, 0);
    put(`knee${n}`, s * m.hipX, m.kneeY, 0);
    put(`foot${n}`, s * m.hipX, m.ankleY, 0);
    put(`toe${n}`, s * m.hipX, m.sole + 0.012, 0.115);
  }
  put('hair', 0, m.chinY + 0.12, m.headZ - 0.05);
  put('badge', 0, m.chestY + 0.07 * m.k, 0.13);
  at[BONE.cup] = at[BONE.handR].clone();
  at[BONE.tablet] = at[BONE.handL].clone();
  return at;
}

/** Middle of the eyeball in head space, then in model space. */
export const EYE = { x: 0.0312, y: 0.1115, z: 0.0591, r: 0.0165 };
function eyeCentre(m) {
  return { x: EYE.x * m.head, y: m.chinY + EYE.y * m.head, z: m.headZ + EYE.z * m.head };
}

export function createSkeleton(m) {
  const rest = restPose(m);
  const bones = TREE.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  bones.forEach((b, i) => {
    const p = PARENT[i];
    b.position.copy(rest[i]);
    if (p >= 0) { b.position.sub(rest[p]); bones[p].add(b); }
  });
  const inverses = rest.map((p) => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  return { bones, rest, skeleton: new THREE.Skeleton(bones, inverses) };
}
