// Shapes the furniture is drawn with, beyond the small kit in world/geo.js: skins given by a formula, circles of the
// room that straight things are bent onto, rough stone, and the soft dark that lies where something stands.
import * as THREE from 'three';
import { deform, roundedRect, plate } from '../../world/geo.js';
import { noise } from '../../people/util.js';

export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

export function build(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * A skin from fn(u, v) -> [x, y, z] with u and v in 0..1. Its front looks along dv x du. nu, nv: number of cells, or the list
 * of values itself. uv(u, v) in metres; left out, it is measured along the skin.
 */
export function sheet(fn, nu, nv, { flip = false, uv = null } = {}) {
  const us = Array.isArray(nu) ? nu : range(nu + 1, (i) => i / nu);
  const vs = Array.isArray(nv) ? nv : range(nv + 1, (i) => i / nv);
  const pos = []; const nor = []; const tex = []; const idx = [];
  const s = flip ? -1 : 1;
  const normal = (u, v, e = 1e-3) => {
    const a = fn(u + e, v); const b = fn(u - e, v);
    const c = fn(u, v + e); const d = fn(u, v - e);
    const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    const n = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]];
    const l = Math.hypot(...n);
    // Where a skin closes to a point there is no direction of its own: ask a little further in.
    return l > 1e-12 ? n.map((k) => (k / l) * s) : e > 0.1 ? [0, 1, 0] : normal(mix(u, 0.5, 0.004), mix(v, 0.5, 0.02), e * 2);
  };
  const run = new Float32Array(us.length); // distance walked along v, per column
  vs.forEach((v, j) => {
    let along = 0;
    us.forEach((u, i) => {
      const p = fn(u, v);
      const k = (j * us.length + i) * 3;
      if (i) along += Math.hypot(p[0] - pos[k - 3], p[1] - pos[k - 2], p[2] - pos[k - 1]);
      if (j) { const q = k - us.length * 3; run[i] += Math.hypot(p[0] - pos[q], p[1] - pos[q + 1], p[2] - pos[q + 2]); }
      pos.push(...p);
      nor.push(...normal(u, v));
      tex.push(...(uv ? uv(u, v) : [along, run[i]]));
      if (i && j) {
        const [o, r, t, w] = [k / 3 - us.length - 1, k / 3 - us.length, k / 3, k / 3 - 1];
        if (flip) idx.push(o, r, t, o, t, w); else idx.push(o, t, r, o, w, t);
      }
    });
  });
  return build(pos, nor, tex, idx);
}

/** A bent round bar through points, with closed round ends. */
export function pipe(points, r, { steps = 24, sides = 8, tension = 0.5 } = {}) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension);
  const g = new THREE.TubeGeometry(path, steps, r, sides);
  const { position: p, normal: n } = g.attributes;
  // Close the ends by pulling in the first and the last ring behind a copy of them: a cap without extra parts.
  const pos = [...p.array]; const nor = [...n.array]; const uv = [...g.attributes.uv.array]; const idx = [...g.index.array];
  for (const [ring, t, dir] of [[0, 0, -1], [steps, 1, 1]]) {
    const c = path.getPointAt(t); const d = path.getTangentAt(t).multiplyScalar(dir);
    const from = pos.length / 3;
    for (let i = 0; i <= sides; i++) { const k = (ring * (sides + 1) + i) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(d.x, d.y, d.z); uv.push(0, 0); }
    pos.push(c.x + d.x * r * 0.3, c.y + d.y * r * 0.3, c.z + d.z * r * 0.3); nor.push(d.x, d.y, d.z); uv.push(0, 0);
    const mid = pos.length / 3 - 1;
    for (let i = 0; i < sides; i++) idx.push(...(dir > 0 ? [from + i, from + i + 1, mid] : [from + i + 1, from + i, mid]));
  }
  const length = path.getLength();
  for (let i = 0; i < p.count; i++) { const u = uv[i * 2]; uv[i * 2] = u * length; uv[i * 2 + 1] *= r * 6.28; }
  g.dispose();
  return build(pos, nor, uv, idx);
}

/** A circle of the room. Things are drawn straight, x along it and +z towards its middle, and then laid onto it. az as in plan.js. */
export function ring(cx, cz, r, az = 0) {
  const at = (x, y, z) => { const a = az + x / r; const d = r - z; return [cx + Math.sin(a) * d, y, cz - Math.cos(a) * d]; };
  const m = new THREE.Matrix4();
  const q = new THREE.Matrix4();
  return {
    at,
    bend: (geo) => deform(geo, at),
    /** Where something small stands, unbent. ry: its own turn, 0 looks to the middle of the circle. */
    matrix: (x, y, z, ry = 0) => m.makeRotationY(ry - az - x / r).premultiply(q.makeTranslation(...at(x, y, z))),
  };
}

/** Walks around a rounded rectangle at even speed: t in 0..1 -> { x, z, nx, nz }. Starts in the middle of the right side. */
export function around(w, d, r) {
  const a = w / 2 - r; const b = d / 2 - r;
  const q = (Math.PI / 2) * r;
  const legs = [
    [b, (s) => [w / 2, s, 1, 0]], [q, (s) => arc(a, b, s, 0)], [2 * a, (s) => [a - s, d / 2, 0, 1]], [q, (s) => arc(-a, b, s, 1)],
    [2 * b, (s) => [-w / 2, b - s, -1, 0]], [q, (s) => arc(-a, -b, s, 2)], [2 * a, (s) => [-a + s, -d / 2, 0, -1]], [q, (s) => arc(a, -b, s, 3)], [b, (s) => [w / 2, s - b, 1, 0]],
  ];
  function arc(x, z, s, k) { const t = (k + s / q) * (Math.PI / 2); return [x + Math.cos(t) * r, z + Math.sin(t) * r, Math.cos(t), Math.sin(t)]; }
  const length = legs.reduce((s, [l]) => s + l, 0);
  const walk = (t) => {
    let s = (((t % 1) + 1) % 1) * length;
    for (const [l, f] of legs) { if (s <= l) { const [x, z, nx, nz] = f(s); return { x, z, nx, nz }; } s -= l; }
    return { x: w / 2, z: 0, nx: 1, nz: 0 };
  };
  walk.span = length;
  walk.points = (n) => range(n, (i) => walk(i / n));
  return walk;
}

/**
 * The split sides of a block or drum: walk = around(...), from y0 to y1. Broad flakes are shape, fine ones are texture.
 * at: where the walk's middle lies along x, run: start of the texture, so that two blocks can carry on in each other.
 * sharp(x, y): 0 at an edge that a saw has made, 1 a finger's breadth away from it.
 */
export function splitSides(walk, y0, y1, depth, { cols = 72, rows = 7, at = 0, run = 0, sharp = (x, y) => smooth(-0.002, 0.03, Math.min(y1 - y, y - y0)) } = {}) {
  return sheet((u, v) => {
    const { x: px, z, nx, nz } = walk(u);
    const x = px + at;
    const y = mix(y0, y1, v);
    const k = depth * (noise(x * 6 + 3, y * 9, z * 6) + 0.5 * noise(x * 15, y * 16 + 5, z * 15) - 0.7) * sharp(x, y);
    return [x + nx * k, y, z + nz * k];
  }, cols, rows, { uv: (u, v) => [run + u * walk.span, mix(y0, y1, v)] });
}

/**
 * A skin over closed outlines: loops(v) -> [[x, y, z], ...], always as many points. The outlines are kept, because every
 * point of the skin asks for its neighbors' too.
 */
export function loft(loops, nv, options) {
  const kept = new Map();
  const at = (v) => { if (!kept.has(v)) kept.set(v, loops(v)); return kept.get(v); };
  const n = at(0).length;
  return sheet((u, v) => {
    const line = at(v);
    const f = (((u % 1) + 1) % 1) * n; const i = Math.floor(f); const k = f - i;
    const a = line[i % n]; const b = line[(i + 1) % n];
    return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  }, n, nv, options);
}

/** Leaves out the sides nobody can see, and triangles without a surface. Each of hidden(x, y, z) is true for the points of one such side. */
export function open(geo, ...hidden) {
  const p = geo.attributes.position; const i = geo.index.array;
  const on = (side, k) => side(p.getX(k), p.getY(k), p.getZ(k));
  const same = (a, b) => Math.abs(p.getX(a) - p.getX(b)) + Math.abs(p.getY(a) - p.getY(b)) + Math.abs(p.getZ(a) - p.getZ(b)) < 1e-7;
  const left = [];
  for (let t = 0; t < i.length; t += 3) {
    const [a, b, c] = [i[t], i[t + 1], i[t + 2]];
    if (same(a, b) || same(b, c) || same(c, a) || hidden.some((side) => on(side, a) && on(side, b) && on(side, c))) continue;
    left.push(a, b, c);
  }
  geo.setIndex(left);
  return geo;
}

/** Outline of a rounded rectangle with points every `step` metres on its long sides, so that it can be bent. Corners as in roundedRect(). */
export function longRect(w, h, r, step, seg = 6) {
  const list = roundedRect(w, h, r, seg);
  return list.flatMap((p, i) => {
    const q = list[(i + 1) % list.length];
    const n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / step));
    return range(n, (k) => ({ ...p, x: mix(p.x, q.x, k / n), y: mix(p.y, q.y, k / n) }));
  });
}

/** An upholstered slab lying flat, its outline seen from above (the outline's y is z). uv in metres, without a jump around the side. */
export function upholstery(outline, t, bevel, { seg = 4, rings = 6 } = {}) {
  const line = [...outline, { ...outline[0] }];
  const g = plate(line, t, bevel, { seg, rings });
  const { position: p, normal: q, uv } = g.attributes;
  // Over the round edge the cloth is as long as the arc, not as high as it.
  const over = (i) => Math.sign(q.getY(i)) * (t / 2 - bevel + bevel * Math.asin(Math.min(1, Math.abs(q.getY(i)))));
  let s = 0;
  const run = line.map((q, i) => { if (i) s += Math.hypot(q.x - line[i - 1].x, q.y - line[i - 1].y); return s; });
  for (let i = 0; i < p.count; i++) if (i < g.userData.rim) uv.setXY(i, run[i % line.length], Math.abs(q.getY(i)) > 1e-3 ? -over(i) : -p.getY(i)); else uv.setXY(i, p.getX(i), p.getZ(i));
  return g;
}

/**
 * The dark that lies where something stands. outline: points { x, z, nx, nz } around its foot, spread: how far it reaches.
 * inside: how far it goes under the thing, in spreads; less for something thin. One see-through mesh carries all of them,
 * the strength sits in the colour's fourth number.
 */
export function contact(outline, spread, strength = 0.5, y = 0.0016, inside = 0.5) {
  const pos = []; const col = []; const idx = [];
  const n = outline.length;
  const rings = [[-inside, 1], [0, 0.92], [0.3, 0.34], [1, 0]];
  for (const [out, k] of rings) for (const p of outline) { pos.push(p.x + p.nx * out * spread, y, p.z + p.nz * out * spread); col.push(0.03, 0.019, 0.012, k * strength); }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i; const b = r * n + ((i + 1) % n); idx.push(a, b + n, b, a, a + n, b + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
export const circle = (r, n = 24, x = 0, z = 0) => range(n, (i) => { const a = (i / n) * Math.PI * 2; return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) }; });
/** For open(): the side a thing stands on. */
export const under = (x, y) => Math.abs(y) < 1e-4;
export const box = (w, d, r = 0.02) => roundedRect(w, d, r, 2).map((p) => ({ x: p.x, z: p.y, nx: p.nx, nz: p.ny }));
