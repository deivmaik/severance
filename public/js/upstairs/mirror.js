// The one mirror picture of the room, for everything up here that shines flat on the ground: the black water, and the honed
// stone of the floor. It is taken from below the surface of the water, small, and only renewed while the camera moves: the
// ripples and the grain of the stone hide how small it is. The floor lies a hand above the water, which mirrorAt() evens out.
import * as THREE from 'three';
import { ELEVATOR, HALL } from './plan.js';
import { POOL } from './garden/site.js';

const WIDTH = 768;
const HEIGHT = 480;
const LEVEL = POOL.y;

/** What a material needs to look into the mirror. there: 0 until the first picture is taken. */
export const mirror = { picture: { value: null }, toPicture: { value: new THREE.Matrix4() }, there: { value: 0 } };

const f = (v) => v.toFixed(4);
/**
 * GLSL: what honed stone at p mirrors, with e from the eye to p and n its normal. rgb: the light. a: how far to trust it, 0
 * outside the picture. Stone is not glass: what it mirrors is drawn out towards you, softly.
 */
export const mirrorAt = /* glsl */`
  uniform sampler2D mirrorPicture;
  uniform mat4 toMirror;
  uniform float mirrorThere;
  vec4 mirrorAt(vec3 p, vec3 e, vec3 n, float rough) {
    if (mirrorThere < 0.5) return vec4(0.0);
    vec3 sum = vec3(0.0);
    float trust = 0.0;
    vec2 away = normalize(e.xz + 1e-5);
    float lod = 1.2 + 7.0 * rough;
    for (int i = -2; i <= 2; i++) {
      float k = float(i);
      vec3 m = normalize(n + vec3(away.x, 0.0, away.y) * k * rough * 0.085);
      vec4 q = toMirror * vec4(p + reflect(e, m) * 2.2, 1.0);
      vec2 at = q.xy / q.w;
      vec2 in_ = smoothstep(vec2(0.0), vec2(0.03), at) * smoothstep(vec2(1.0), vec2(0.97), at);
      float w = exp(-0.4 * k * k);
      sum += w * textureLod(mirrorPicture, at, lod).rgb;
      trust += w * in_.x * in_.y * step(0.0, q.w);
    }
    return vec4(sum, trust) / ${f(1 + 2 * Math.exp(-0.4) + 2 * Math.exp(-1.6))};
  }`;

/** hidden: things that are left out of the picture, such as the water itself and what is too small to be missed in it. The list may grow later. */
export function createMirror({ renderer, scene, hidden }) {
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
    samples: 4, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
  });
  mirror.picture.value = target.texture;

  // The camera under the surface.
  const below = new THREE.PerspectiveCamera();
  below.matrixAutoUpdate = false;
  const flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * LEVEL, 0, 0, 1, 0, 0, 0, 0, 1);
  const mirrorX = new THREE.Matrix4().makeScale(1, -1, 1); // keeps the triangles facing the right way
  const half = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LEVEL - 0.002);
  const cut = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const ground = new THREE.Box3(new THREE.Vector3(HALL.x - HALL.r, LEVEL, HALL.z - HALL.r), new THREE.Vector3(HALL.x + HALL.r, 0, ELEVATOR.from));
  const frustum = new THREE.Frustum();
  const both = new THREE.Matrix4();
  const last = new THREE.Matrix4().set(...new Array(16).fill(0));
  const seen = []; // what was visible before
  let rest = 9; // frames since the last picture
  let wait = 0; // seconds until a still camera gets a fresh one

  function take(camera) {
    below.projectionMatrix.copy(camera.projectionMatrix);
    // A little wider than the eye, so that a picture a frame old still reaches the edges.
    below.projectionMatrix.elements[0] *= 0.93;
    below.projectionMatrix.elements[5] *= 0.93;
    below.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(mirrorX);
    below.matrixWorldInverse.copy(below.matrixWorld).invert();
    mirror.toPicture.value.multiplyMatrices(half, below.projectionMatrix).multiply(below.matrixWorldInverse);
    // The near plane becomes the surface of the water: nothing below it gets into the picture.
    cut.copy(surface).applyMatrix4(below.matrixWorldInverse);
    clip.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant);
    const e = below.projectionMatrix.elements;
    corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    below.projectionMatrixInverse.copy(below.projectionMatrix).invert();

    const before = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const due = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate = false; // this picture must not be the one that draws the sun's shadow
    renderer.shadowMap.needsUpdate = false;
    hidden.forEach((o, i) => { seen[i] = o.visible; o.visible = false; });
    mirror.there.value = 0; // nothing in the picture may look into the picture
    renderer.setRenderTarget(target);
    renderer.render(scene, below);
    renderer.setRenderTarget(before);
    mirror.there.value = 1;
    hidden.forEach((o, i) => { o.visible = seen[i]; });
    renderer.shadowMap.autoUpdate = shadows;
    renderer.shadowMap.needsUpdate = due;
  }

  /**
   * Every second frame while the camera moves, now and then while it rests, and never when no ground is in view. True when it
   * took a picture, so that others can leave this frame alone.
   */
  return function update(dt, camera) {
    rest++;
    wait -= dt;
    camera.updateMatrixWorld();
    both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!frustum.setFromProjectionMatrix(both).intersectsBox(ground)) return false;
    const moved = !last.equals(both);
    if (moved ? rest < 2 : wait > 0) return false;
    last.copy(both);
    rest = 0;
    wait = 1.5;
    take(camera);
    return true;
  };
}
