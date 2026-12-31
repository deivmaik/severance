// Small helpers for the shapes of the hall. Almost everything here is a sheet: a grid of points bent into place.
import * as THREE from 'three';

/**
 * A sheet of (nu + 1) x (nv + 1) points. at(u, v, i, j) -> [x, y, z]. Seen from the side where u runs right and v runs up.
 * uv(u, v, x, y, z) -> [s, t] in metres or tiles, as the map wants it.
 */
export function sheet(nu, nv, at, uv = null) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  const map = new Float32Array((nu + 1) * (nv + 1) * 2);
  const idx = [];
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    const p = at(i / nu, j / nv, i, j);
    pos.set(p, k * 3);
    map.set(uv ? uv(i / nu, j / nv, ...p) : [i / nu, j / nv], k * 2);
    if (i < nu && j < nv) idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(map, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Numbers from a to b, closer together near both ends (or only near a). For edges where light changes fast. */
export function steps(a, b, n, { ends = 'both', power = 1.8 } = {}) {
  const ease = (t) => (ends === 'both' ? (t < 0.5 ? 0.5 * (2 * t) ** power : 1 - 0.5 * (2 - 2 * t) ** power) : t ** power);
  return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * ease(i / n));
}

/** A profile [[r, y], ...] turned around a point from angle a0 to a1 (0 is north, clockwise seen from above). */
export function sweep(cx, cz, profile, a0, a1, n) {
  const parts = [];
  for (let k = 0; k < profile.length - 1; k++) {
    const [[r0, y0], [r1, y1]] = [profile[k], profile[k + 1]];
    parts.push(sheet(n, 1, (u, v) => {
      const a = a0 + (a1 - a0) * u;
      const r = r0 + (r1 - r0) * v;
      const y = typeof y0 === 'function' ? y0(a) + (y1(a) - y0(a)) * v : y0 + (y1 - y0) * v;
      return [cx + Math.sin(a) * r, y, cz - Math.cos(a) * r];
    }));
  }
  return parts;
}
