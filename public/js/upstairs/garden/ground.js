// The ground: a soft skin of moss over everything that is not water, path or stone.
import * as THREE from 'three';
import { GARDEN, PATH } from '../plan.js';
import { SLAB, JOINTS, along, groundAt, shadeAt, toPool, toPath } from './site.js';
import { noise, clamp, smooth, lerp } from './noise.js';
import { linear } from './sheet.js';

const CELL = 0.088;
export const SHEETS = 5;
export const PILE = 0.017; // metres
const DEEP = linear('#2f3f1c'); const FRESH = linear('#535f27'); const GOLD = linear('#666a30'); const EARTH = linear('#4d3e2a');

/**
 * The squares beside the path come last and are the second group, so the pile of the moss can be drawn from them alone.
 * uv: how tall that pile stands, and how much of the plant with round leaves grows here.
 */
export function mossGeometry() {
  const nx = Math.ceil((GARDEN.rx * 2) / CELL);
  const nz = Math.ceil((GARDEN.rz * 2) / CELL);
  const at = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
  const near = [];
  const pos = []; const col = []; const uv = []; const surf = []; const idx = [];
  const edge = 1.0008; // just under the bronze of the hall, which begins at 1: from outside one looks down into any gap
  const vertex = (i, j) => {
    const k = j * (nx + 1) + i;
    if (at[k] >= 0) return at[k];
    let x = GARDEN.x - GARDEN.rx + i * CELL;
    let z = GARDEN.z - GARDEN.rz + j * CELL;
    const e = Math.hypot((x - GARDEN.x) / GARDEN.rx, (z - GARDEN.z) / GARDEN.rz);
    if (e > edge) { x = GARDEN.x + ((x - GARDEN.x) / e) * edge; z = GARDEN.z + ((z - GARDEN.z) / e) * edge; }
    const y = groundAt(x, z);
    // Old moss is deep green, young moss is bright, dry moss on the crowns of the mounds is golden; earth shows by the path.
    const n = noise(x * 0.8, z * 0.8, 21) + 0.5 * noise(x * 2.3, z * 2.3, 4);
    const dry = smooth(0.05, 0.75, noise(x * 1.3 + 7, z * 1.3, 2) + 1.4 * Math.max(0, y));
    const young = clamp(0.42 + 0.45 * n);
    const bare = 0.55 * smooth(0.35, 0.8, noise(x * 1.9, z * 1.9, 33)) * smooth(1.5, 0.9, toPath(x, z));
    const shade = shadeAt(x, z);
    for (let c = 0; c < 3; c++) col.push(lerp(lerp(lerp(DEEP[c], FRESH[c], young), GOLD[c], dry * 0.45), EARTH[c], bare) * shade);
    pos.push(x, y, z);
    uv.push(smooth(1.9, 1.4, toPath(x, z)), smooth(0.25, 0.6, noise(x * 0.75 + 5, z * 0.75, 40)) * 0.8);
    surf.push(0.95, 0);
    return (at[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = GARDEN.x - GARDEN.rx + (i + 0.5) * CELL;
      const z = GARDEN.z - GARDEN.rz + (j + 0.5) * CELL;
      const ex = (Math.abs(x - GARDEN.x) - CELL / 2) / GARDEN.rx;
      const ez = (Math.abs(z - GARDEN.z) - CELL / 2) / GARDEN.rz;
      if (Math.hypot(Math.max(0, ex), Math.max(0, ez)) > 1) continue; // nothing of this square lies in the garden
      if (toPool(x, z) < -CELL) continue; // under water; the shader cuts the shore exactly
      if (toPath(x, z) < 0.36) continue; // behind the beam that carries the slabs
      const [a, b, c, d] = [vertex(i, j), vertex(i, j + 1), vertex(i + 1, j + 1), vertex(i + 1, j)];
      const two = (i + j) % 2 ? [a, b, d, b, c, d] : [a, b, c, a, c, d];
      (toPath(x, z) > 0.8 && toPath(x, z) < 2 && toPool(x, z) > -0.05 ? near : idx).push(...two);
    }
  }
  // Between the slabs, where they lie on land, moss has filled the joints. At both ends it hangs down to the ground.
  for (const [s, skew] of JOINTS.slice(1, -1)) {
    for (let j = 0; j <= 14; j++) {
      const v = (j / 14) * 2 - 1;
      const [px, pz, nx, nz] = along(s + skew * v);
      const half = v * (PATH.w / 2 - 0.02);
      const first = pos.length / 3;
      for (const side of [-1, 0, 1]) {
        const w = side * (SLAB.gap / 2 - 0.001); // the path runs along (nz, -nx)
        const x = px + nx * half + nz * w; const z = pz + nz * half - nx * w;
        pos.push(x, lerp(-0.03 - 0.006 * side * side + 0.007 * noise(x * 9, z * 9, 8), -0.1, smooth(0.86, 1, Math.abs(v))), z);
        for (let c = 0; c < 3; c++) col.push(lerp(DEEP[c], FRESH[c], 0.5 + 0.4 * noise(x * 3, z * 3, 6)));
        uv.push(0.8, 0);
        surf.push(0.95, 0);
      }
      if (j && toPool(px + nx * half, pz + nz * half) > -0.1) for (const k of [first, first + 1]) near.push(k - 3, k, k + 1, k - 3, k + 1, k - 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 2));
  g.setIndex([...idx, ...near]);
  g.addGroup(0, idx.length, 0);
  g.addGroup(idx.length, near.length, 1);
  g.computeVertexNormals();
  return g;
}

/**
 * Near the path the moss has a real pile: the same ground again, a few times, each sheet a little higher and with less of it
 * left. It uses the points of the ground itself, so it gets the same baked light.
 */
export function mossPile(ground, material) {
  const none = new THREE.MeshBasicMaterial({ visible: false }); // the ground away from the path has no pile
  const m = new THREE.InstancedMesh(ground, [none, material], SHEETS);
  for (let i = 0; i < SHEETS; i++) m.setMatrixAt(i, new THREE.Matrix4());
  m.receiveShadow = true;
  return m;
}
