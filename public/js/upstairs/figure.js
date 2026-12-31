// You, in the light up here. The material is the one everybody wears (people/material.js). Here the sun reaches it only
// through the opening in the roof, and the general light is as strong as it is on the floor where you stand, so you come out
// of the dark passage into the bright hall like everything else. In the sun you throw a shadow.
import * as THREE from 'three';
import { createMaterial } from '../people/material.js';
import { GARDEN, OCULUS, PASSAGE, SUN, ULTRAWIDE, smooth } from './plan.js';
import { sunGate, sunLights } from './surface.js';
import { FLOOR_MAP } from './hall/floor.js';
import { readLight } from './hall/light.js';

const FULL = 0.25; // so much light on the floor makes you as bright as the general light would
const MOST = 1.7; // the floor right at the window is much brighter than anybody there would look
const DARK = new THREE.Color(0.62, 0.5, 0.38); // in the passage
const CAR = new THREE.Color(1.2, 1.12, 1);
const GREEN = new THREE.Color(1.55, 1.46, 1.12); // in the garden the floor ends, and the bright path lights you from below
const SUN_ON_YOU = 0.55; // hair and jeans would burn out in the light that a garden can take

/** Can someone who stands here throw a shadow? The light falls at a slant, so it is a little more than the bright pool. */
export function nearSun(x, z) {
  const down = (OCULUS.y - 0.9) / -SUN.y; // to the height of a belt
  return Math.hypot(x - OCULUS.x - SUN.x * down, z - OCULUS.z - SUN.z * down) < OCULUS.r + 0.8;
}

/** floor: the round floor of the hall, which knows how much light falls where. */
export function createFigure({ layers, sun, floor }) {
  const material = createMaterial(layers);
  const around = CAR.clone();
  const goal = new THREE.Color();
  // The light of the wide screen on your face, in the colour of what plays there.
  const shine = { by: { value: 0 }, from: { value: null }, at: { value: new THREE.Vector3(ULTRAWIDE.x, ULTRAWIDE.y, ULTRAWIDE.z) } };
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (s) => {
    base(s);
    s.uniforms.around = { value: around };
    s.uniforms.shine = shine.from;
    s.uniforms.shineBy = shine.by;
    s.uniforms.shineAt = shine.at;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPlace;
        uniform vec3 around, shineAt;
        uniform sampler2D shine;
        uniform float shineBy;
        ${sunGate}`)
      .replace('#include <lights_fragment_begin>', sunLights.replace('sunGate(vAt)', `${SUN_ON_YOU} * sunGate(vPlace)`))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        irradiance *= around;
        radiance *= around;
        if (shineBy > 0.0) {
          vec3 way = shineAt - vPlace;
          float far2 = dot(way, way);
          vec3 to = normalize((viewMatrix * vec4(way, 0.0)).xyz);
          irradiance += textureLod(shine, vec2(0.5), 9.0).rgb * shineBy * smoothstep(-0.1, 0.5, -way.z / sqrt(far2)) * max(0.0, (dot(normal, to) + 0.2) / 1.2) / (far2 + 0.2);
        }`);
  };
  material.customProgramCacheKey = () => 'figure upstairs';

  let isShown = true;
  const last = { x: 0, z: 0, ry: 0, pose: '' };
  let fresh = 0; // seconds for which the shadow still has to follow you
  let wasNear = false;

  function show(on) { isShown = on; material.colorWrite = material.depthWrite = on; }

  function lightAt(x, z) {
    const light = floor.material.userData.light.value?.image?.data;
    if (!light) return goal.setRGB(1, 1, 1); // nothing is baked
    const at = (v, from) => Math.max(0, Math.min(FLOOR_MAP.px - 1, Math.floor(((v - from) / FLOOR_MAP.side) * FLOOR_MAP.px)));
    readLight(light[at(z, FLOOR_MAP.z) * FLOOR_MAP.px + at(x, FLOOR_MAP.x)], goal);
    goal.multiplyScalar(Math.min(1 / FULL, MOST / Math.max(goal.r, goal.g, goal.b, 1e-3)));
    const inGarden = 1 - smooth(0.9, 1.03, Math.hypot((x - GARDEN.x) / GARDEN.rx, (z - GARDEN.z) / GARDEN.rz));
    return goal.lerp(GREEN, inGarden).lerp(DARK, smooth(PASSAGE.to - 0.6, PASSAGE.to + 1.6, z)).lerp(CAR, smooth(PASSAGE.from - 0.4, PASSAGE.from + 0.4, z));
  }

  return {
    material, show,
    get isShown() { return isShown; },
    /** The wide screen lights you. texture: what it shows. by: how strongly, 0 is not at all. */
    light(texture, by) { shine.from.value = texture; shine.by.value = by; },
    /** Not seen is not gone: through your own eyes you still see your shadow. */
    dress(person) {
      person.mesh.castShadow = true;
      person.setVisible = show;
    },
    update(dt, person) {
      const { position: p, rotation } = person.root;
      around.lerp(lightAt(p.x, p.z), Math.min(1, dt * 5));
      if (p.x !== last.x || p.z !== last.z || rotation.y !== last.ry || person.pose !== last.pose) {
        last.x = p.x; last.z = p.z; last.ry = rotation.y; last.pose = person.pose;
        fresh = 0.6; // the last step takes a moment to come to rest
      }
      const isNear = nearSun(p.x, p.z);
      if ((isNear && fresh > 0) || wasNear !== isNear) sun.refresh();
      wasNear = isNear;
      fresh -= dt;
    },
  };
}
