// Collects shapes by what they are made of, so that a whole corner of the room becomes one mesh per material.
import * as THREE from 'three';
import { finish, mapUv, merge } from '../../world/geo.js';
import { surface } from '../surface.js';
import { TILE, BLANK } from './patterns.js';
import { open } from './shapes.js';

/** Finishes used all over the furniture. The first word says which material carries them. */
const LOOKS = {
  walnut: ['walnut', { color: '#ffffff', rough: 0.44 }],
  stone: ['stone', { color: '#ffffff', rough: 0.42 }],
  split: ['split', { color: '#ffffff', rough: 0.86 }],
  hide: ['hide', { color: '#ffffff', rough: 0.52 }],
  boucle: ['boucle', { color: '#ffffff', rough: 0.95 }],
  wool: ['wool', { color: '#ffffff', rough: 0.96 }],
  bronze: ['plain', { color: '#ac875d', rough: 0.27, metal: 1 }],
  bronzeDark: ['plain', { color: '#6a5139', rough: 0.4, metal: 1 }],
  shadow: ['plain', { color: '#17120d', rough: 0.9 }],
  black: ['plain', { color: '#141312', rough: 0.36 }],
};

/** Shade of a shining lamp. A vertex colour above 1 glows by itself; the baker (dev/bake.js) counts it as a light only from
 * 1.3 on, and ours are thinner than its rays, so what they throw on things nearby is worked out here instead: `glow`. */
export const LAMP_ON = 1.28;

/** What light a hidden strip or a lamp throws on the things right below it. */
const LAMP = 'vec3(1.0, 0.79, 0.56)';

/** surface() with two additions: polish from the pattern, and the light of the small lamps in the furniture (`glow`). */
export function cover(pattern, options) {
  const m = surface({ ...pattern, ...options });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('float roughnessFactor = vSurf.x;', 'float roughnessFactor = vSurf.x * (0.5 + diffuseColor.a);')
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vGlow * ${LAMP};\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `furniture${base}`;
  return m;
}

/** uv in metres from the side a face looks to. along: the axis the grain runs in. shift: another spot of the same board. */
export function boardUv(geo, along = 'x', shift = 0) {
  const g = 'xyz'.indexOf(along);
  const [a, b] = [0, 1, 2].filter((k) => k !== g);
  const p = [0, 0, 0];
  const n = [0, 0, 0];
  return mapUv(geo, (x, y, z, nx, ny, nz) => {
    p[0] = x; p[1] = y; p[2] = z;
    n[0] = Math.abs(nx); n[1] = Math.abs(ny); n[2] = Math.abs(nz);
    return [p[g] + shift * 1.37, (n[g] > n[a] && n[g] > n[b] ? p[a] + p[b] : n[a] > n[b] ? p[b] : p[a]) + shift * 0.23];
  });
}

export class Pile {
  parts = {};

  /** look: a name in LOOKS, or [material, finish]. extra: changes to that finish. glow(x, y, z, nx, ny, nz): lamp light. */
  add(geo, look, { glow, ...extra } = {}) {
    const [material, f] = Array.isArray(look) ? look : LOOKS[look];
    const how = { ...f, ...extra };
    finish(open(geo), how);
    geo.deleteAttribute('uv1');
    const { position: p, normal: n, uv } = geo.attributes;
    const [tu, tv] = TILE[material];
    const flat = material === 'plain' && !how.metal;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, flat ? BLANK : uv.getX(i) / tu, flat ? BLANK : uv.getY(i) / tv);
    const light = new Float32Array(p.count);
    if (glow) for (let i = 0; i < p.count; i++) light[i] = glow(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    geo.setAttribute('glow', new THREE.BufferAttribute(light, 1));
    (this.parts[material] ??= []).push(geo);
    return geo;
  }

  /** Take over everything from another pile, moved by fn(geometry). */
  take(other, fn = (g) => g) {
    for (const [material, list] of Object.entries(other.parts)) (this.parts[material] ??= []).push(...list.map(fn));
    return this;
  }

  lift(y) { for (const list of Object.values(this.parts)) for (const g of list) g.translate(0, y, 0); return this; }

  /** One geometry per material. */
  merged() { return Object.fromEntries(Object.entries(this.parts).map(([material, list]) => [material, merge(list)])); }
}
