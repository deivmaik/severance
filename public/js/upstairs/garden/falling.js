// Now and then one leaf lets go. It takes its time, turns, lands on moss, stone or water, and is gone before anybody
// thinks of a broom.
import * as THREE from 'three';
import { TREE } from '../plan.js';
import { ART } from './leafart.js';
import { POOL, STONES, groundAt, toPool, toPath, toEdge } from './site.js';
import { seeded, lerp, smooth } from './noise.js';
import { Sheet, linear } from './sheet.js';

const FALL = 9; // seconds in the air
const REST = 34; // and on the ground
const PAUSE = 11; // until the next one

export function createFallingLeaf(material) {
  const s = new Sheet();
  const [u0, v0, u1, v1] = ART.leaf;
  const c = linear('#a8802c');
  const p = (i, j) => s.point(i * 0.034, Math.abs(i) * 0.006 + (j > 0 ? 0.004 : 0), j * 0.034, -i * 0.3, 1, 0, ...c, lerp(u0, u1, (i + 1) / 2), lerp(v0, v1, (j + 1) / 2), 0.7, 0);
  const [a, b, d, e, f, g] = [p(-1, 1), p(0, 1), p(1, 1), p(-1, -1), p(0, -1), p(1, -1)];
  s.quad(a, b, f, e);
  s.quad(b, d, g, f);
  const mesh = new THREE.Mesh(s.build(), material);
  mesh.receiveShadow = true;
  mesh.visible = false;

  // Where it may land: under the crown, in the sun, and not on a stone.
  const rand = seeded(404);
  const spots = [];
  while (spots.length < 24) {
    const x = lerp(-3, 1.4, rand()); const z = lerp(-8, -3.6, rand());
    const d1 = toPath(x, z); const d2 = toPool(x, z);
    if (toEdge(x, z) > -0.3 || (d1 > 0.74 && d1 < 0.96) || Math.abs(d2) < 0.08 || Math.hypot(x - TREE.x, z - TREE.z) < 0.7) continue;
    if (STONES.some((q) => Math.hypot(x - q.x, z - q.z) < q.w * 0.75)) continue;
    spots.push([x, d1 < 0.74 ? 0.003 : d2 < 0 ? POOL.y + 0.003 : groundAt(x, z) + 0.014, z, rand() * 6.3]);
  }

  let clock = -6; // the first one waits until you have looked around
  let turn = 0;
  function update(dt) {
    clock += dt;
    if (clock > FALL + REST + PAUSE) { clock = 0; turn = (turn + 7) % spots.length; }
    const [x, y, z, a] = spots[turn];
    mesh.visible = clock > 0 && clock < FALL + REST;
    if (!mesh.visible) return;
    const t = Math.min(1, clock / FALL);
    const free = 1 - smooth(0.86, 1, t); // it lies down in the last second
    const swing = clock * 2.3 + a;
    mesh.position.set(x + (Math.sin(swing) * 0.16 + (1 - t) * 0.35) * free, y + (1 - t) * 3.4 + Math.abs(Math.cos(swing)) * 0.05 * free, z + (Math.cos(swing * 0.7) * 0.14 + (1 - t) * 0.5) * free);
    mesh.rotation.set(Math.sin(swing) * 0.9 * free, a + clock * 0.9 * free, Math.cos(swing) * 0.7 * free);
    mesh.scale.setScalar(smooth(0, 0.05, t) * smooth(FALL + REST, FALL + REST - 2.5, clock));
  }
  return { mesh, update };
}
