// Small modelling kit. Everything in the office is built from these few shapes, so every visible
// edge gets a real bevel and catches light the way a manufactured thing does.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const color = new THREE.Color();

/** Outline of a rectangle. Radius and smoothness may differ per corner: top right, top left, bottom left, bottom right. */
export function roundedRect(w, h, r, seg = 4) {
  const four = (v) => (Array.isArray(v) ? v : [v, v, v, v]);
  const [tr, tl, bl, br] = four(r);
  const steps = four(seg);
  const points = [];
  const corner = (k, cx, cy, rad) => {
    const from = k * (Math.PI / 2);
    const n = rad > 0.001 ? steps[k] : 1;
    for (let i = 0; i <= n; i++) {
      const a = from + (i / n) * (Math.PI / 2);
      points.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad, nx: Math.cos(a), ny: Math.sin(a) });
    }
  };
  corner(0, w / 2 - tr, h / 2 - tr, tr);
  corner(1, -w / 2 + tl, h / 2 - tl, tl);
  corner(2, -w / 2 + bl, -h / 2 + bl, bl);
  corner(3, w / 2 - br, -h / 2 + br, br);
  return points;
}

/**
 * A flat plate with a bevelled rim, lying in the xy plane with its thickness along z.
 * `rings` adds vertices inside the two faces, needed when the plate will be bent.
 * uv holds the xy position in metres.
 */
export function slab(outline, thickness, bevel = 0.003, { seg = 2, rings = 1 } = {}) {
  const pos = [];
  const nor = [];
  const idx = [];
  const n = outline.length;
  const half = thickness / 2 - bevel;
  const rows = [];
  for (const side of [-1, 1]) for (let j = 0; j <= seg; j++) rows.push([(side < 0 ? j - seg : j) * (Math.PI / 2 / Math.max(1, seg)), side]);
  for (const [a, side] of rows) {
    for (const p of outline) {
      const inset = bevel * (1 - Math.cos(a));
      pos.push(p.x - p.nx * inset, p.y - p.ny * inset, side * half + Math.sin(a) * bevel);
      nor.push(p.nx * Math.cos(a), p.ny * Math.cos(a), Math.sin(a));
    }
  }
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      idx.push(a, b, b + n, a, b + n, a + n);
    }
  }
  for (const side of [-1, 1]) {
    const face = [];
    for (let r = 0; r < rings; r++) {
      const k = 1 - r / rings;
      face.push(pos.length / 3);
      for (const p of outline) {
        pos.push((p.x - p.nx * bevel) * k, (p.y - p.ny * bevel) * k, side * (half + bevel));
        nor.push(0, 0, side);
      }
    }
    const centre = pos.length / 3;
    pos.push(0, 0, side * (half + bevel));
    nor.push(0, 0, side);
    const tri = (a, b, c) => (side > 0 ? idx.push(a, b, c) : idx.push(a, c, b));
    for (let r = 0; r < rings; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (r === rings - 1) tri(face[r] + i, face[r] + j, centre);
        else { tri(face[r] + i, face[r] + j, face[r + 1] + j); tri(face[r] + i, face[r + 1] + j, face[r + 1] + i); }
      }
    }
  }
  const g = build(pos, nor, idx);
  g.userData.rim = rows.length * n; // the first vertices are the edge, the rest the two faces
  return g;
}

/** A plate lying flat: x across, z deep, thickness along y. The outline's y becomes z. */
export const plate = (outline, thickness, bevel, opt) => slab(outline, thickness, bevel, opt).rotateX(Math.PI / 2);

/** A box with rounded edges. seg = steps per edge, mid = extra cuts along each face for bending. */
export function softBox(w, h, d, r = 0.004, { seg = 1, mid = [1, 1, 1] } = {}) {
  const half = [w / 2, h / 2, d / 2];
  const rad = Math.min(r, ...half);
  const cuts = half.map((s, axis) => {
    const flat = s - rad;
    const list = [];
    if (rad) for (let i = seg; i > 0; i--) list.push(-(flat + rad * Math.tan((i / seg) * (Math.PI / 4))));
    for (let i = 0; i <= mid[axis]; i++) list.push(-flat + (2 * flat * i) / mid[axis]);
    if (rad) for (let i = 1; i <= seg; i++) list.push(flat + rad * Math.tan((i / seg) * (Math.PI / 4)));
    return list;
  });
  const pos = [];
  const nor = [];
  const idx = [];
  const p = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const side of [-1, 1]) {
      const start = pos.length / 3;
      for (const cv of cuts[v]) {
        for (const cu of cuts[u]) {
          p[axis] = side * half[axis]; p[u] = cu; p[v] = cv;
          const inner = p.map((c, k) => Math.max(rad - half[k], Math.min(half[k] - rad, c)));
          const dir = p.map((c, k) => c - inner[k]);
          if (!rad) dir[axis] = side;
          const len = Math.hypot(...dir) || 1;
          for (let k = 0; k < 3; k++) { pos.push(inner[k] + (dir[k] / len) * rad); nor.push(dir[k] / len); }
        }
      }
      const cols = cuts[u].length;
      for (let j = 0; j < cuts[v].length - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = start + j * cols + i;
          if (side > 0) idx.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
          else idx.push(a, a + cols + 1, a + 1, a, a + cols, a + cols + 1);
        }
      }
    }
  }
  return build(pos, nor, idx);
}

/** A straight round bar between two points. */
export function rod(a, b, r1, r2 = r1, sides = 8) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r2, r1, from.distanceTo(to), sides, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return g.applyQuaternion(q).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** Something turned on a lathe from [radius, height] pairs. */
export const turned = (profile, sides = 20) => new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides);

/** Bend or taper a shape with fn(x, y, z) -> [x, y, z]. Normals follow through the local Jacobian. */
export function deform(geo, fn) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const e = 1e-4;
  const diff = (a, b) => [(a[0] - b[0]) / e, (a[1] - b[1]) / e, (a[2] - b[2]) / e];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const o = fn(x, y, z);
    const dx = diff(fn(x + e, y, z), o);
    const dy = diff(fn(x, y + e, z), o);
    const dz = diff(fn(x, y, z + e), o);
    const cx = cross(dy, dz);
    const cy = cross(dz, dx);
    const cz = cross(dx, dy);
    const n = [0, 1, 2].map((k) => cx[k] * nor.getX(i) + cy[k] * nor.getY(i) + cz[k] * nor.getZ(i));
    const len = Math.hypot(...n) || 1;
    pos.setXYZ(i, ...o);
    nor.setXYZ(i, n[0] / len, n[1] / len, n[2] / len);
  }
  return geo;
}

/**
 * Give a shape its finish. Colour, roughness and metalness live in vertex attributes, so a whole desk
 * with its drawers, handles and trim is one mesh. shade(x, y, z, ny) multiplies the colour: painted-in shadow.
 * bounce: how much green light the carpet throws back onto the lowest part of a pale surface.
 */
export function finish(geo, { color: hex = '#ffffff', rough = 0.6, metal = 0, shade, bounce = 0, uv1 = null } = {}) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  const surf = new Float32Array(n * 2);
  const bake = new Float32Array(n * 2);
  const { position: p, normal: nor } = geo.attributes;
  color.set(hex);
  for (let i = 0; i < n; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i), nor.getY(i)) : 1;
    const green = bounce * Math.exp(-Math.max(0, p.getY(i)) / 0.28);
    col.set([color.r * k * (1 - green), color.g * k * (1 - green * 0.25), color.b * k * (1 - green * 0.7)], i * 3);
    surf.set([rough, metal], i * 2);
    if (uv1) bake.set(uv1, i * 2);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('surf', new THREE.BufferAttribute(surf, 2));
  geo.setAttribute('uv1', new THREE.BufferAttribute(bake, 2));
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geo;
}

/** Rewrite uv (or uv1) from position, normal and index. fn returns [u, v], or null to keep what is there. */
export function mapUv(geo, fn, name = 'uv') {
  const { position: p, normal: n } = geo.attributes;
  const uv = geo.attributes[name];
  for (let i = 0; i < p.count; i++) {
    const r = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), i);
    if (r) uv.setXY(i, r[0], r[1]);
  }
  return geo;
}

export function merge(list) {
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return out;
}

/** Collects flat, lightmapped quads: walls, ceilings, skirting. Colours may be above 1 for things that glow. */
export class QuadList {
  pos = []; nor = []; col = []; uv = []; uv1 = []; idx = [];

  /**
   * corners: four [x, y, z] counter-clockwise as seen from the visible side.
   * lm: four lightmap uvs, or one shared by all. tint: colour, or four multipliers through `fade`.
   */
  add(corners, { rgb = [1, 1, 1], lm, fade = null, uv = null }) {
    const [a, b, , d] = corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n);
    const start = this.pos.length / 3;
    corners.forEach((c, i) => {
      const k = fade ? fade[i] : 1;
      this.pos.push(...c);
      this.nor.push(n[0] / len, n[1] / len, n[2] / len);
      this.col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k);
      this.uv.push(...(uv ? uv[i] : [c[0] + c[2], c[1]]));
      this.uv1.push(...(Array.isArray(lm[0]) ? lm[i] : lm));
    });
    this.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  build() {
    const g = build(this.pos, this.nor, this.idx);
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(this.uv1, 2));
    return g;
  }
}

function build(pos, nor, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3]; uv[i * 2 + 1] = pos[i * 3 + 1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A stable number in [0, 1) from a text and a salt: the same seat always gets the same mug. */
export function hash(text, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
