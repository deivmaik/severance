// Everything that stands in the hall, made for one person and this one round room: desk, chair and screens, the library
// and the lounge in the west, one bench and one dish of bronze in the east. The pieces are drawn in furniture/*. Here they become one mesh per
// corner of the room and material, and the walker learns to go around them.
import * as THREE from 'three';
import { merge } from '../world/geo.js';
import { DESK, SEAT, HALL, solids } from './plan.js';
import { paintPatterns } from './furniture/patterns.js';
import { Pile, cover } from './furniture/pile.js';
import { desk, deskRing, lampLight, STONE, LAMP } from './furniture/desk.js';
import { chair, DESK_CHAIR } from './furniture/chairs.js';
import { screens } from './furniture/screens.js';
import { lounge, bench, sofaRing, benchRing, SOFA, BENCH, LOUNGE_SEAT, TABLE_AT } from './furniture/lounge.js';
import { library, LIBRARY } from './furniture/library.js';
import { dish } from './furniture/dish.js';
import { contact, circle, box, open, under } from './furniture/shapes.js';
import * as things from './furniture/things.js';

export function createFurniture({ renderer }) {
  const group = new THREE.Group();
  const patterns = paintPatterns(renderer);
  const materials = {
    walnut: cover(patterns.walnut), stone: cover(patterns.stone), split: cover(patterns.split), hide: cover(patterns.hide),
    boucle: cover(patterns.boucle, { sheen: 0.7, env: 0.4 }), wool: cover(patterns.wool, { sheen: 0.35, env: 0.4 }), beaten: cover(patterns.beaten), plain: cover(patterns.plain),
  };
  materials.walnut.color.setRGB(0.92, 1.0, 1.07); // the brown of the roof: oiled walnut, not mahogany
  const shade = []; // contact shadows
  const corner = (name, fill, parent = group) => {
    const pile = new Pile();
    fill(pile);
    for (const [material, geometry] of Object.entries(pile.merged())) {
      const m = new THREE.Mesh(geometry, materials[material]);
      m.name = `${name} ${material}`;
      m.receiveShadow = true; // but it throws none: the sun never gets to the furniture
      m.userData.still = true; // the chair too: it only ever turns a little, and takes its light along
      m.userData.aside = name === 'dish'; // so close to the wall that its shadow would fall between the points of the wall: it is drawn by hand
      m.userData.small = ['plain', 'hide', 'wool'].includes(material); // nobody would miss it in the floor's reflection
      parent.add(m);
    }
  };

  let screen;
  corner('desk', (pile) => {
    desk(pile, shade);
    screen = screens(pile, shade);
    onTheDesk(pile, shade);
  });
  const { computer, macbook, ultrawide } = screen;
  computer.receiveShadow = true;
  for (const m of [computer, macbook, ultrawide]) m.userData.still = true;
  group.add(computer, macbook, ultrawide);

  const seat = new THREE.Group();
  corner('chair', (pile) => chair(pile, DESK_CHAIR), seat);
  seat.position.set(SEAT.x, 0, SEAT.z);
  seat.rotation.y = SEAT.ry;
  group.add(seat);
  shade.push(contact(circle(0.17, 28), 0.34, 0.5).translate(SEAT.x, 0, SEAT.z));

  corner('lounge', (pile) => lounge(pile, shade));
  corner('bench', (pile) => bench(pile, shade));
  corner('dish', (pile) => dish(pile, shade));
  let deck;
  corner('library', (pile) => { deck = library(pile, shade); });

  // The record turns at 33 and a third.
  const record = new THREE.Mesh(things.record().merged().plain, materials.plain);
  const spin = new THREE.Group();
  deck.decompose(spin.position, spin.quaternion, spin.scale);
  record.position.set(things.RECORD.x, things.RECORD.y, 0);
  record.receiveShadow = true;
  spin.add(record);
  group.add(spin);

  const dark = new THREE.Mesh(merge(shade.map((g) => { g.deleteAttribute('normal'); return g; })), new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  dark.name = 'contact shadows';
  dark.userData.still = true;
  dark.userData.small = true;
  group.add(dark);

  goAround();
  return {
    group, ultrawide, macbook, chair: seat,
    update(dt) { record.rotation.y -= dt * 3.49; },
  };
}

function onTheDesk(pile, shade) {
  const y = DESK.h;
  const put = (thing, x, z, ry, foot, reach = 0.045) => {
    const m = deskRing.matrix(x, y, z, ry).clone();
    pile.take(thing, (g) => {
      open(g, under).applyMatrix4(m);
      const { position: p, normal: n, glow } = g.attributes;
      for (let i = 0; i < p.count; i++) glow.array[i] = lampLight(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
      return g;
    });
    if (foot) shade.push(contact(foot, reach, 0.85, 0.0009).applyMatrix4(m));
  };
  const [lx, ly, lz] = LAMP.disc;
  // The arc is drawn from the lamp's foot, in the desk's bent space.
  const from = deskRing.at(LAMP.x, 0, LAMP.z); const to = deskRing.at(lx, 0, lz);
  const flat = Math.hypot(to[0] - from[0], to[2] - from[2]);
  pile.take(things.lamp([flat, ly - y, 0]), (g) => g.rotateY(Math.atan2(-(to[2] - from[2]), to[0] - from[0])).translate(from[0], y, from[2]));
  shade.push(contact(circle(0.049, 24, from[0], from[2]), 0.045, 0.8, y + 0.0009));
  put(things.notebook(), 0.74, 0.16, -0.16, box(0.144, 0.206, 0.006));
  put(things.pen().lift(0.0151), 0.72, 0.17, 1.2);
  put(things.cup(), 0.93, 0.0, 0.4, circle(0.022, 20), 0.035);
  put(things.namePlate(), 1.12, 0.36, -0.1, box(0.122, 0.022, 0.003).map((p) => ({ ...p, z: p.z - 0.003 })), 0.02);
  put(things.headphones(), -1.69, -0.16, 0.5, circle(0.061, 26));
  put(things.pebble(), -1.69, 0.2, 0.7, circle(0.03, 20).map((p) => ({ ...p, x: p.x * 1.3 })), 0.03);
}

/** The walker keeps clear of everything that stands on the floor. */
export function goAround() {
  const along = (ring, w, d) => {
    const n = Math.ceil(w / (d * 0.55));
    for (let i = 0; i <= n; i++) { const [x, , z] = ring.at(-w / 2 + d / 2 + ((w - d) * i) / n, 0, 0); solids.push({ x, z, r: d / 2 }); }
  };
  along(sofaRing, SOFA.w, SOFA.d);
  along(benchRing, BENCH.w, BENCH.d);
  solids.push({ x: SEAT.x, z: SEAT.z, r: 0.3 }, { x: LOUNGE_SEAT.x - 0.09, z: LOUNGE_SEAT.z - 0.14, r: 0.55 }, TABLE_AT);
  for (const [at, depth, r] of [[-1.7, -0.08, 0.3], [-1.7, 0.27, 0.3], [-1.3, 0.1, 0.3], [1.3, 0.2, 0.3], [1.5, 0.2, 0.3]]) { const [x, , z] = deskRing.at(at, 0, depth); solids.push({ x, z, r }); }
  const n = 44;
  const r = LIBRARY.front + 0.5;
  for (let i = 0; i <= n; i++) { const a = LIBRARY.from + ((LIBRARY.to - LIBRARY.from) * i) / n; solids.push({ x: HALL.x + Math.sin(a) * r, z: HALL.z - Math.cos(a) * r, r: 0.53, tall: true }); }
}
