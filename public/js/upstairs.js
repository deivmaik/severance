// Your office upstairs: one round hall with a garden in it, in a scene of its own. Nothing of the severed floor is drawn
// while you are here, except as pictures on the camera screens.
import * as THREE from 'three';
import { createSun, LOOK } from './upstairs/sun.js';
import { createHall } from './upstairs/hall.js';
import { createView } from './upstairs/view.js';
import { createGarden } from './upstairs/garden.js';
import { createFurniture } from './upstairs/furniture.js';
import { createCameras } from './upstairs/cameras.js';
import { makeTextures } from './upstairs/hall/textures.js';
import { bakeSky } from './upstairs/view/bakes.js';
import { DECK } from './upstairs/view/glsl.js';
import { paintTiles } from './upstairs/garden/paint.js';
import { paintPatterns } from './upstairs/furniture/patterns.js';

const MAKE = { hall: createHall, view: createView, garden: createGarden, furniture: createFurniture, cameras: createCameras };

/** What the graphics chip paints while the parts are made, with shaders that nothing else needs. */
const PAINTERS = [makeTextures, (renderer) => bakeSky(renderer, DECK), paintTiles, paintPatterns];

/** parts: only for the dev pages, to look at some of the parts on their own. */
export function createUpstairs({ renderer, parts = Object.keys(MAKE) }) {
  const up = emptyUpstairs(renderer);
  for (const name of parts) up.make(name);
  return finish(up);
}

/** The same with a pause before every part, because each of them takes a tenth of a second. */
export async function createUpstairsSlowly({ renderer, pause }) {
  const letGo = await buildPaintShaders(renderer);
  await pause();
  const up = emptyUpstairs(renderer);
  for (const name of Object.keys(MAKE)) { await pause(); up.make(name); }
  letGo();
  return finish(up);
}

/**
 * Building one shader takes a tenth of a second or two, and the page would stand still for each of them. So the painters first
 * work with a renderer that draws nothing and only hands their shaders to the graphics driver, which builds them all at once
 * while the page goes on. When they paint for real, everything is there. Returns what frees the shaders again.
 */
async function buildPaintShaders(renderer) {
  const materials = new Set();
  const ready = [];
  const handOver = (view, camera) => view.traverse(({ material }) => {
    if (!material || materials.has(material)) return;
    materials.add(material);
    material.dispose = () => {}; // later: a shader goes with the last material that uses it
    ready.push(renderer.compileAsync(view, camera));
  });
  const paper = new THREE.WebGLRenderTarget(1, 1); // a shader that draws into a picture is not the one that draws on the screen
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(paper);
  for (const paint of PAINTERS) paint({ render: handOver, getRenderTarget: () => null, setRenderTarget() {} });
  renderer.setRenderTarget(before);
  await Promise.all(ready);
  return () => {
    for (const m of materials) { delete m.dispose; m.dispose(); }
    paper.dispose();
  };
}

function finish(up) {
  up.garden?.leaveOutOfWater();
  return up;
}

function emptyUpstairs(renderer) {
  const scene = new THREE.Scene();
  const sun = createSun({ renderer, scene });
  const made = [];
  return {
    scene, sun, look: LOOK,
    make(name) {
      this[name] = MAKE[name]({ renderer, scene, sun });
      scene.add(this[name].group);
      made.push(this[name]);
    },
    update(dt, time, camera) { for (const part of made) part.update?.(dt, time, camera); },
  };
}
