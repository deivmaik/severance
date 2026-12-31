// What you see through the window: a city that stands in a sea of clouds. Everything here is outside the glass, has
// shaders of its own and takes no light from the hall.
import * as THREE from 'three';
import { HALL } from './plan.js';
import { bakeSky } from './view/bakes.js';
import { DECK, LIGHT, CLOUDS, SKY } from './view/glsl.js';
import { buildCity } from './view/city.js';
import { paintGround } from './view/ground.js';
import { facade } from './view/facade.js';
import { createFlyers, createLamps } from './view/flyers.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function createView({ renderer }) {
  const group = new THREE.Group();
  const baked = bakeSky(renderer, DECK);
  const city = buildCity();
  const shared = {
    time: { value: 40 },
    deck: { value: baked.deck },
    puffs: { value: baked.puffs },
    banks: { value: baked.banks },
    ground: { value: paintGround(city.towers) },
  };

  // The city is only ever seen through the window, so it counts as visible when the window is.
  const window_ = new THREE.Sphere(new THREE.Vector3(HALL.x, 3.3, HALL.z - 7.5), 16);
  const skin = facade(shared);
  /** Some of the city's triangles, as a mesh of their own. */
  const part = (from, count) => {
    const g = new THREE.BufferGeometry();
    g.attributes = city.geometry.attributes;
    g.index = city.geometry.index;
    g.setDrawRange(from, count);
    return new THREE.Mesh(g, skin);
  };
  const meshes = { 'near towers': part(0, city.near), 'far towers': part(city.near, Infinity), 'flying craft': createFlyers(shared), 'roof lamps': createLamps(shared, city.towers) };
  for (const [name, mesh] of Object.entries(meshes)) {
    mesh.name = name;
    mesh.geometry.boundingSphere = window_;
    group.add(mesh);
  }
  meshes['far towers'].userData.small = true; // see mirror.js

  // The background: one triangle that covers the picture, behind everything else.
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const sky = new THREE.Mesh(triangle, new THREE.ShaderMaterial({
    uniforms: shared,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 vRay;
      void main() {
        vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w);
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vRay;
      ${LIGHT} ${CLOUDS} ${SKY}
      void main() {
        vec3 ray = normalize(vRay);
        float noise = dither(gl_FragCoord.xy);
        vec3 c;
        if (ray.y > 0.0) c = heaven(ray);
        else {
          float at;
          vec4 sea = clouds(cameraPosition, ray, 12000.0, noise, at);
          c = mix(air(ray), sea.rgb, through(cameraPosition, ray, at));
        }
        gl_FragColor = vec4(c * (1.0 + (noise - 0.5) * vec3(0.016, 0.016, 0.032)), 1.0);
      }`,
  }));
  sky.name = 'sky and clouds';
  sky.frustumCulled = false;
  sky.renderOrder = 10; // after the room, so that only what shows through the window is worked out
  group.add(sky);

  return {
    group,
    update(dt, time) { if (!calm.matches) shared.time.value = time; },
  };
}
