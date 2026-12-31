// The architecture: a low dark passage of walnut, then a round hall under one great roof with an opening for the sun.
// Shapes are in hall/, the light they share in sun.js and hall/light.js.
import * as THREE from 'three';
import { surface } from './surface.js';
import { LIGHT } from './sun.js';
import { makeTextures } from './hall/textures.js';
import { floorMaterial, floorGeometry, floorBronze, passageFloor, passageMaterial } from './hall/floor.js';
import { ribGeometry, skinGeometry, ringGeometry, skyDisc } from './hall/roof.js';
import { wallGeometry, bladeLight, portalGeometry, windowFrame, glassGeometry, glassMaterial } from './hall/wall.js';
import { passageGeometry, floorEdges } from './hall/passage.js';
import { createCar } from './hall/car.js';
import { createBeam } from './hall/beam.js';
import { fetchLight, applyLight, takePicture } from './hall/light.js';
import { merge } from '../world/geo.js';

export function createHall({ renderer, scene, sun }) {
  const group = new THREE.Group();
  group.name = 'hall';
  const maps = makeTextures(renderer);
  const plain = surface();
  const wood = surface({ map: maps.wood });
  const roofWood = surface({ map: maps.wood }); // the same tree, paler: it hangs in its own shade
  roofWood.color.setRGB(1.5, 1.6, 1.68);
  const lime = surface({ map: maps.plaster });
  const stone = surface({ map: maps.stone });

  const add = (name, geometry, material) => {
    const m = new THREE.Mesh(geometry, material);
    m.name = name;
    m.receiveShadow = true; // nothing up here stands in the sun's way, so nothing casts: see sun.js
    m.userData.still = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  };
  add('floor', floorGeometry(), floorMaterial(maps.stone)).userData.floor = true;
  add('passage floor', passageFloor(floorEdges()), passageMaterial(maps.stone));
  add('portal', portalGeometry(), stone);
  const { long, short } = ribGeometry();
  add('ribs', long, roofWood);
  add('short ribs', short, roofWood).userData.small = true; // see mirror.js
  const ring = ringGeometry();
  const { wall, lamps } = wallGeometry();
  add('plaster', merge([wall, ring.lime, skinGeometry()]), lime);
  const passage = passageGeometry();
  add('passage', passage.wood, wood);
  add('bronze', merge([floorBronze(), windowFrame(), ring.edge, passage.dark, bladeLight(), lamps]), plain);
  const glass = new THREE.Mesh(glassGeometry(), glassMaterial());
  glass.name = 'glass';
  const sky = skyDisc(LIGHT.zenith);
  group.add(glass, sky);

  const car = createCar();
  const beam = createBeam({ sun, renderer });
  group.add(car.group, beam.group);

  /** Once all parts stand: hand out the bounced light, then take the picture that shiny things reflect. */
  async function settle() {
    const file = await fetchLight().catch((error) => { console.warn(`Upstairs has only its general light: ${error.message}`); return null; });
    if (file) {
      let dark;
      car.whileShut(() => { dark = applyLight(scene, file); });
      if (dark.length) console.warn(`Changed since the light was baked, run tools/bake-upstairs.mjs: ${dark.join(', ')}`);
    }
    takePicture({ renderer, scene, hide: [beam.group, glass] });
    sky.userData.develop();
  }

  let ready = null;
  return {
    group, setDoors: car.setDoors,
    get ready() { return (ready ??= settle()); }, // the first look at it starts it
    update(dt, time, camera) { this.ready; beam.update(time, camera); },
  };
}
