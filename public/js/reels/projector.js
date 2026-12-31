// Shows a clip as a picture on a texture. Two rolls, so that the next one is ready while this one plays, and both can be seen
// while one pushes the other out. A shader is built in the background, so nothing stops while it is.
import * as THREE from 'three';
import { FRAGMENT, VERTEX } from './lens.js';

export function createProjector({ renderer, w = 360, h = 640 }) {
  const geometry = new THREE.BufferGeometry(); // one triangle that covers the picture
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const films = new Map(); // clip.id -> { scene, material, ready }
  const rolls = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }));

  // The very first time a shader is used the graphics chip needs up to a third of a second for it. So that is done here, on one
  // pixel nobody sees, and not in the middle of a slide.
  const pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace });
  function draw({ scene }, to) {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(to);
    renderer.render(scene, flat);
    renderer.setRenderTarget(before);
  }

  function filmOf(clip) {
    let film = films.get(clip.id);
    if (film) return film;
    const material = new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, seed: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT(clip.glsl), depthTest: false, depthWrite: false, toneMapped: false });
    const quad = new THREE.Mesh(geometry, material);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    film = { scene, material, isReady: false };
    film.ready = renderer.compileAsync(scene, flat).then(() => { draw(film, pixel); film.isReady = true; }, (error) => console.error(clip.id, error));
    films.set(clip.id, film);
    return film;
  }

  return {
    textures: rolls.map((roll) => roll.texture),
    /** Builds the clip in the background. Resolves when it can be shown without a stop. */
    load: (clip) => filmOf(clip).ready,
    isReady: (clip) => !!films.get(clip.id)?.isReady,
    /** One picture of the clip, t seconds after its start, onto roll 0 or 1. The renderer draws to where it drew before. */
    show(clip, t, roll) {
      const film = filmOf(clip);
      const { material } = film;
      material.uniforms.time.value = t % clip.seconds;
      material.uniforms.seed.value = (material.uniforms.seed.value + 0.618034) % 1;
      draw(film, rolls[roll]);
    },
    resize(nw, nh) { for (const roll of rolls) roll.setSize(nw, nh); },
    dispose() { for (const { material } of films.values()) material.dispose(); for (const roll of [...rolls, pixel]) roll.dispose(); geometry.dispose(); },
  };
}
