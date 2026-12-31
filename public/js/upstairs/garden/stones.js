// Stones that look as if they had always been here: each one split along a few planes by frost, rounded by water, half
// sunk in the moss, with moss climbing up its shady side. And the thin dark rim that holds the pool.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { merge } from '../../world/geo.js';
import { STONES, POOL, groundAt, poolRim } from './site.js';
import { seeded, noise, lerp, clamp, smooth } from './noise.js';
import { linear, Sheet } from './sheet.js';

const ROCK = linear('#77736b'); const WARM = linear('#857661'); const DARK = linear('#3d3a36');

function ball(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return mergeVertices(g, 1e-4);
}

function boulder(s, base) {
  const rand = seeded(s.seed * 977);
  // Where frost split it: directions and how far from the middle. Tops are flatter than flanks.
  const cuts = [[lerp(-0.22, 0.22, rand()), 1, lerp(-0.22, 0.22, rand()), lerp(0.5, 0.62, rand())]];
  for (let i = 0; i < 9; i++) {
    const a = ((i + rand() * 0.9) / 9) * Math.PI * 2;
    cuts.push([Math.cos(a), i % 3 ? lerp(-0.05, 0.25, rand()) : lerp(0.45, 0.9, rand()), Math.sin(a), lerp(0.6, 0.84, rand())]);
  }
  for (const c of cuts) { const l = Math.hypot(c[0], c[1], c[2]); c[0] /= l; c[1] /= l; c[2] /= l; }
  const g = base.clone();
  const p = g.attributes.position;
  const count = p.count;
  const cy = Math.cos(s.ry); const sy = Math.sin(s.ry);
  const floor = s.low ?? groundAt(s.x, s.z);
  const lift = floor + s.h * (0.5 - s.sink);
  for (let i = 0; i < count; i++) {
    let x = p.getX(i); let y = p.getY(i); let z = p.getZ(i);
    for (const [a, b, c, far] of cuts) {
      const over = a * x + b * y + c * z - far;
      if (over > -0.06) { const k = over > 0.06 ? over : ((over + 0.06) ** 2) / 0.24; x -= a * k; y -= b * k; z -= c * k; }
    }
    // Slow swells, and thin beds: the stone was once laid down in layers.
    const n = 0.07 * noise(x * 1.5 + s.seed, y * 1.5, z * 1.5) + 0.03 * noise(x * 4 + s.seed, y * 4, z * 4) + 0.022 * noise(x * 1.2, y * 11 + x * 1.5 + s.seed, z * 1.2);
    const k = 1 + n;
    x *= k * s.w * 0.68; y *= k * s.h * 0.8; z *= k * s.d * 0.68;
    const taper = 1 - 0.22 * Math.max(0, y / s.h);
    x = x * taper + y * s.lean; z *= taper;
    p.setXYZ(i, s.x + x * cy + z * sy, lift + y, s.z - x * sy + z * cy);
  }
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  const col = new Float32Array(count * 3); const surf = new Float32Array(count * 2); const uv = new Float32Array(count * 2);
  const wet = s.low !== undefined || s.x > 1.5 && s.x < 4;
  for (let i = 0; i < count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    const above = y - (s.low === undefined ? groundAt(x, z) : POOL.y);
    const warm = clamp(0.5 + noise(x * 1.5, y * 3, z * 1.5 + s.seed));
    const damp = wet ? smooth(0.09, 0.0, y - POOL.y) : 0; // a dark line where the water has been
    const shade = (0.5 + 0.5 * smooth(-0.02, 0.22, above)) * (0.72 + 0.28 * smooth(-0.7, 0.2, nor.getY(i)));
    for (let c = 0; c < 3; c++) col[i * 3 + c] = lerp(lerp(ROCK[c], WARM[c], warm * 0.6), DARK[c], damp * 0.8) * shade;
    surf[i * 2] = lerp(0.82, 0.42, damp);
    // How much moss: from the ground up, more on the flat and on the side away from the sun.
    const climbs = 0.05 + 0.3 * Math.max(0, noise(x * 2.4, z * 2.4, s.seed) + 0.25) + (nor.getZ(i) < 0 ? 0.1 : 0);
    uv[i * 2] = s.low !== undefined ? 0 : clamp(smooth(climbs, -0.02, above) + 0.6 * smooth(0.6, 0.95, nor.getY(i)) * smooth(0.0, 0.5, noise(x * 1.8 + 3, z * 1.8, s.seed)));
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(surf, 2));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // What lies deep in the ground is never seen.
  const idx = g.index.array; const keep = [];
  const bottom = Math.min(floor, wet ? POOL.y : floor) - 0.14;
  for (let i = 0; i < idx.length; i += 3) if (Math.max(p.getY(idx[i]), p.getY(idx[i + 1]), p.getY(idx[i + 2])) > bottom) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(keep);
  return g;
}

/** A thin edge of dark stone, 16 mm wide, that stands a few millimetres out of the moss and goes down into the water. */
function rim() {
  const s = new Sheet();
  const n = 120;
  const [r, g, b] = linear('#5a5148');
  // Across the band: how far out, height, and which way it looks (outwards, up).
  const top = POOL.rim;
  const profile = [[-0.004, POOL.y - 0.06, -1, 0], [-0.004, top - 0.002, -1, 0], [-0.002, top, -0.3, 1], [0.012, top, 0.3, 1], [0.014, top - 0.002, 1, 0], [0.014, top - 0.06, 1, 0]];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [ox, oz] = poolRim(a, 1); const [ix, iz] = poolRim(a, 0);
    const l = Math.hypot(ox - ix, oz - iz);
    for (const [out, up, no, nu] of profile) {
      const [x, z] = poolRim(a, out);
      s.point(x, up, z, ((ox - ix) / l) * no, nu, ((oz - iz) / l) * no, r, g, b, 0, 0, 0.45);
    }
    if (i) for (let k = 0; k < profile.length - 1; k++) { const m = (i - 1) * profile.length + k; s.quad(m, m + profile.length, m + profile.length + 1, m + 1); }
  }
  const out = s.build();
  out.deleteAttribute('sway');
  return out;
}

export function stoneGeometry() {
  const large = ball(10); const small = ball(7);
  const parts = STONES.map((s) => boulder(s, s.w > 0.85 ? large : small));
  parts.push(rim());
  large.dispose();
  small.dispose();
  return merge(parts);
}
