// The roof: thin walnut ribs that leave the ring around the opening straight and fan out to the round wall, like the
// gills under a mushroom. Where they have drifted apart, a short gill grows out of the skin between each two, so the roof
// stays as dense at the wall as at the ring. The ring stands off centre, so every rib is a slightly different curve.
import * as THREE from 'three';
import { HALL, OCULUS, SUN, roofAt, smooth } from '../plan.js';
import { RING } from '../surface.js';
import { finish, merge } from '../../world/geo.js';
import { sheet, sweep } from './shapes.js';

export const RIBS = 136;
const HALF = 0.021; // half the thickness of a rib
const SEG = 17;
const SHORT = { from: 0.22, to: 0.44, seg: 10 }; // where the short ones begin on their way to the wall, each somewhere else

const axis = Math.atan2(OCULUS.x - HALL.x, OCULUS.z - HALL.z); // the line through both middles
const R0 = RING.r + RING.wall - 0.02;
const END = HALL.r + 0.25; // the ribs run on over the top of the wall

/** The middle line of a rib, seen from above. k: 0..1 around the ring. t: 0 at the ring, 1 at the wall. */
function plan(k, t) {
  const a = axis + k * Math.PI * 2;
  const n = [Math.sin(a), Math.cos(a)];
  const p0 = [OCULUS.x + n[0] * R0, OCULUS.z + n[1] * R0];
  const p1 = [HALL.x + n[0] * END, HALL.z + n[1] * END];
  const chord = [p1[0] - p0[0], p1[1] - p0[1]];
  const reach = Math.hypot(...chord);
  const h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2];
  return [0, 1].map((i) => h[0] * p0[i] + h[1] * reach * n[i] + h[2] * p1[i] + h[3] * (chord[i] * 0.75 + reach * n[i] * 0.25));
}

/**
 * One rib or one line of the skin: for each step the point below, the direction across, and the way up through the roof.
 * from: where it begins, 0..1. One that begins later rises out of the skin.
 */
function curve(k, seg = SEG, from = 0) {
  const out = [];
  const at = (t) => { const [x, z] = plan(k, t); return [x, roofAt(x, z), z]; };
  for (let i = 0; i <= seg; i++) {
    const t = from + (1 - from) * (i / seg) ** 1.35; // the roof bends most near the ring
    const p = at(t);
    const a = at(Math.max(0, t - 0.004));
    const b = at(Math.min(1, t + 0.004));
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const flat = Math.hypot(d[0], d[2]);
    const len = Math.hypot(...d);
    const across = [d[2] / flat, 0, -d[0] / flat];
    const lean = Math.min(1, t / 0.2); // upright where it dies into the ring, square to its own curve further out
    const up = [(-d[1] * d[0]) / (flat * len) * lean, 1 + (flat / len - 1) * lean, (-d[1] * d[2]) / (flat * len) * lean];
    const depth = 0.5 - 0.17 * t;
    const shows = from ? 0.02 + 0.98 * smooth(0, 0.36, (t - from) / (1 - from)) : 1; // a short one comes down out of the skin in a slow curve
    for (let q = 0; q < 3; q++) p[q] += up[q] * depth * (1 - shows);
    out.push({ shows, p, across, up, depth, run: i ? out[i - 1].run + Math.hypot(p[0] - out[i - 1].p[0], p[1] - out[i - 1].p[1], p[2] - out[i - 1].p[2]) : 0 });
  }
  return out;
}

const point = ({ p, across, up, depth }, side, high) => [0, 1, 2].map((i) => p[i] + across[i] * side + up[i] * depth * high);

export function ribGeometry() {
  // Around the section: up one side, across the underside with two tiny bevels, up the other side.
  const c = 0.005;
  const section = [[-HALF, 1], [-HALF, 0.45], [-HALF, 0.012], [-HALF + c, 0], [HALF - c, 0], [HALF, 0.012], [HALF, 0.45], [HALF, 1]];
  return {
    long: gills(section, (r) => curve(r / RIBS)),
    short: gills(section.filter(([, high]) => high !== 0.45), (r) => curve((r + 0.5) / RIBS, SHORT.seg, SHORT.from + (SHORT.to - SHORT.from) * ((r * 0.618) % 1)), RIBS),
  };
}

/** A round of ribs: the same section swept along line(r) for each of them. seed: so that two rounds are not cut from the same boards. */
function gills(section, line, seed = 0) {
  const under = (section.length - 2) / 2; // the face that looks down, with a bevel on either side
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const col = [];
  for (let i = 0; i < RIBS; i++) {
    const r = i + seed;
    const steps = line(i);
    const shift = [(r * 0.618) % 1, (r * 0.381) % 1];
    const tint = 0.84 + 0.3 * ((r * 0.7548) % 1);
    for (let f = 0; f < section.length - 1; f++) {
      const [a, b] = [section[f], section[f + 1]];
      const start = pos.length / 3;
      steps.forEach((s, j) => {
        for (const [side, high] of [a, b]) {
          const y = high * s.shows; // the side of a short one is as tall as what shows of it
          pos.push(...point(s, side, y));
          // Flat faces, but the bevels share the light of their neighbours.
          const nx = f < under - 1 ? -1 : f > under + 1 ? 1 : f === under ? 0 : Math.sign(side) * 0.7;
          const ny = Math.abs(f - under) > 1 ? 0 : f === under ? -1 : -0.7;
          nor.push(...[0, 1, 2].map((k) => s.across[k] * nx + s.up[k] * ny));
          uv.push(s.run / 2.4 + shift[0], (f < under ? -y * s.depth : f > under ? 0.3 + y * s.depth : side) / 0.8 + shift[1]);
          col.push(tint, tint * (1.0 + 0.03 * Math.sin(r * 2.1)), tint * (1.0 + 0.06 * Math.sin(r * 2.1)));
        }
        if (j === steps.length - 1) return;
        const k = start + j * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  finish(g, { rough: 0.5 });
  g.attributes.color.array.set(col);
  return g;
}

/** The skin the ribs hang from, and a fascia that closes the gap above the wall. */
export function skinGeometry() {
  const n = RIBS;
  const lines = Array.from({ length: n + 1 }, (_, i) => curve(((i % n) + 0.25) / n, 14)); // between two ribs, where light gets to
  const skin = sheet(n, 16, (u, v, i, j) => {
    const line = lines[i];
    if (j <= 14) return point(line[j], 0, 0.97);
    const [x, y, z] = point(line[14], 0, 0.97);
    const k = j === 15 ? (HALL.r + 0.5) / HALL.r : (HALL.r + 1.2) / HALL.r;
    return [HALL.x + (x - HALL.x) * k, y, HALL.z + (z - HALL.z) * k];
  }, (u, v, x, y, z) => [x / 3, z / 3]);
  return finish(skin, { color: '#a08a70', rough: 0.85 });
}

/** One thick, pure tube. The sun enters through it and sets its inside alight. */
export function ringGeometry() {
  const { r, wall, y0, y1 } = RING;
  const lime = { color: '#bfa47f', rough: 0.7 };
  const edge = { color: '#a97f52', rough: 0.32, metal: 1 };
  const inside = Array.from({ length: 9 }, (_, i) => [r, y0 + 0.012 + ((y1 + 0.008 - y0) * i) / 8]);
  const outside = [[r + wall, y1], [r + wall, y0 + 0.5], [r + wall, y0 + 0.2], [r + wall, y0 + 0.012]];
  const parts = [...sweep(OCULUS.x, OCULUS.z, inside, 0, Math.PI * 2, 128), ...sweep(OCULUS.x, OCULUS.z, outside, 0, Math.PI * 2, 128)].map((g) => finish(g, lime));
  const rimLine = [[r + wall, y0 + 0.012], [r + wall - 0.004, y0], [r + wall * 0.5, y0], [r + 0.004, y0], [r, y0 + 0.012]];
  return { lime: merge(parts), edge: merge(sweep(OCULUS.x, OCULUS.z, rimLine, 0, Math.PI * 2, 128).map((g) => finish(g, edge))) };
}

/**
 * What you see when you look up through it: a round piece of deep blue, going over into white where the sun must be. For the
 * reflections in stone and bronze (hall/light.js) it first shines as bright as it really is; develop() then gives it the
 * colours an eye sees in it.
 */
export function skyDisc(color) {
  const g = new THREE.CircleGeometry(RING.r + 0.6, 64).rotateX(Math.PI / 2).translate(OCULUS.x, RING.y1 + 0.03, OCULUS.z);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) }));
  m.name = 'sky in the opening';
  m.userData.develop = () => {
    m.material.dispose();
    m.material = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vAt;
        void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vAt;
        void main() {
          vec3 d = normalize(vAt - cameraPosition);
          float s = max(dot(d, vec3(${[-SUN.x, -SUN.y, -SUN.z].map((v) => v.toFixed(5)).join(', ')})), 0.0);
          vec3 c = mix(vec3(0.13, 0.36, 0.86), vec3(0.3, 0.66, 1.25), smoothstep(0.3, 0.9, s));
          c += vec3(1.0, 0.93, 0.8) * (1.1 * pow(s, 14.0) + 3.5 * pow(s, 80.0));
          float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          gl_FragColor = vec4(c * (1.0 + (noise - 0.5) * 0.02), 1.0);
        }`,
    });
  };
  return m;
}
