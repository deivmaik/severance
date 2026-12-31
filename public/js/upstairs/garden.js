// The garden inside: an old maple in the sunlight, moss, stones, still black water and a path of slabs across it.
// This file only puts it together. The drawing of the garden, with all its measures, is garden/site.js.
import * as THREE from 'three';
import { paintTiles } from './garden/paint.js';
import { drawLeaves } from './garden/leafart.js';
import { growTree } from './garden/tree.js';
import { mossGeometry, mossPile } from './garden/ground.js';
import { stoneGeometry } from './garden/stones.js';
import { masonryGeometry } from './garden/masonry.js';
import { plant } from './garden/plants.js';
import { Sheet } from './garden/sheet.js';
import { createWater } from './garden/water.js';
import { createMirror } from './mirror.js';
import { createFallingLeaf } from './garden/falling.js';
import { barkMaterial, leafMaterial, mossMaterial, rockMaterial, travertineMaterial } from './garden/materials.js';
import { air } from './garden/weave.js';
import { GARDEN } from './plan.js';

const PILE_FROM = [3.5, 8]; // metres to the path: closer than this moss has its whole pile, further away it has none

export function createGarden({ renderer, scene }) {
  const group = new THREE.Group();
  const tiles = paintTiles(renderer);
  const leaf = leafMaterial(drawLeaves());
  const still = (name, geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = `garden ${name}`;
    m.castShadow = m.receiveShadow = true;
    m.userData.still = true;
    group.add(m);
    return m;
  };
  const tree = growTree();
  const low = new Sheet();
  plant(low);
  const moss = still('moss', mossGeometry(), mossMaterial(tiles));
  moss.castShadow = false; // there is nothing under it
  const pile = mossPile(moss.geometry, mossMaterial(tiles, true));
  group.add(pile);
  still('stones', stoneGeometry(), rockMaterial(tiles));
  still('slabs and bench', masonryGeometry(), travertineMaterial(tiles));
  still('tree', tree.wood, barkMaterial(tiles));
  still('crown', tree.leaves, leaf);
  still('ferns and grass', low.build(), leaf).userData.small = true;
  const water = createWater({ tiles });
  const falling = createFallingLeaf(leaf);
  group.add(water, falling.mesh);
  const hidden = [moss, pile, water];
  const mirror = createMirror({ renderer, scene, hidden });

  const sheets = pile.count;
  /** What stands in the moss is seen from close by, so the pile is thinner from afar and gone at the other end of the hall. */
  function thin({ x, z }) {
    const d = Math.hypot(x - GARDEN.x, Math.max(0, Math.abs(z - GARDEN.z) - GARDEN.rz));
    const k = (PILE_FROM[1] - d) / (PILE_FROM[1] - PILE_FROM[0]);
    pile.count = Math.ceil(sheets * Math.max(0, Math.min(1, k)));
    pile.visible = pile.count > 0;
  }

  let isMirroring = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function update(dt, time, camera) {
    if (!calm.matches) { air.time.value += dt; falling.update(dt); }
    thin(camera.position);
    isMirroring = mirror(dt, camera);
  }
  return {
    group, update,
    /** The water and the floor took their picture in this frame. */
    get isMirroring() { return isMirroring; },
    /** Call it once everything stands. Only large pieces are mirrored in water and stone: small ones (userData.small) nobody would miss. */
    leaveOutOfWater() { scene.traverse((m) => { if (m.userData.small) hidden.push(m); }); },
  };
}
