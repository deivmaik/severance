// A small modelling kit for towers. Everything lands in one mesh; what a wall is made of travels in its vertices.
import * as THREE from 'three';

const TAU = Math.PI * 2;

/** What a surface is: read by facade.js as look.w. */
export const KIND = { wall: 0, leaf: 1, metal: 2, water: 3 };

/** A point on a rounded outline. n = 2 is an ellipse, higher is closer to a rectangle. */
function outline(a, b, n, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const r = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
  return [a * r * c, b * r * s];
}

export class Mass {
  pos = []; nor = []; uv = []; tint = []; look = []; shade = []; idx = [];

  get count() { return this.pos.length / 3; }

  /** light: open sky around this spot (0..1), or [sun that reaches it, open sky]. */
  vertex(p, n, u, v, { tint = [0.82, 0.8, 0.76], look = [0, 0, 0, KIND.wall] } = {}, light = 1) {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(u, v);
    this.tint.push(...tint);
    this.look.push(...look);
    this.shade.push(...(Array.isArray(light) ? light : [1, light]));
    return this.count - 1;
  }

  /**
   * A grid of points: at(i, j) -> [x, y, z], i around (0..cols), j along (0..rows). Seen from outside, i runs to the left
   * when j runs up. Normals come from the neighbours. uv(i, j, p) -> [u, v]. style may be a function
   * of (i, j, p), open(p, i, j) gives the light (see vertex).
   */
  grid(cols, rows, at, uv, style, { closed = true, open } = {}) {
    const start = this.count;
    const points = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) points.push(at(i, j));
    const get = (i, j) => points[j * (cols + 1) + i];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const l = get(closed && i === 0 ? cols - 1 : Math.max(0, i - 1), j);
        const r = get(closed && i === cols ? 1 : Math.min(cols, i + 1), j);
        const d = get(i, Math.max(0, j - 1));
        const t = get(i, Math.min(rows, j + 1));
        const a = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
        const b = [t[0] - d[0], t[1] - d[1], t[2] - d[2]];
        const n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
        const len = Math.hypot(...n) || 1;
        const p = get(i, j);
        this.vertex(p, [n[0] / len, n[1] / len, n[2] / len], ...uv(i, j, p), typeof style === 'function' ? style(i, j, p) : style, open ? open(p, i, j) : 1);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = start + j * (cols + 1) + i;
        const up = k + cols + 1;
        this.idx.push(k, up, k + 1, k + 1, up, up + 1);
      }
    }
    return start;
  }

  /**
   * A tower body. at(t) -> { y, x, z, a, b, n, turn }: middle, half sizes, roundness and turn at that height (t 0..1).
   * bay = metres between two fins, floor = metres per storey. lean(px, pz, y) may move the last ring, for a slanted top.
   */
  loft({ at, rows, cols = 24, bay = 3, floor = 4.2, style, top = true, roof, lean, open }) {
    const rings = [];
    for (let j = 0; j <= rows; j++) rings.push({ n: 2.6, turn: 0, x: 0, z: 0, ...at(j / rows) });
    const wide = rings.reduce((m, r) => Math.max(m, r.a + r.b), 0) * Math.PI * 1.08;
    const bays = Math.max(4, Math.round(wide / bay));
    const point = (i, j) => {
      const r = rings[j];
      const [x, z] = outline(r.a, r.b, r.n, (i / cols) * TAU);
      const c = Math.cos(r.turn);
      const s = Math.sin(r.turn);
      const px = r.x + x * c - z * s;
      const pz = r.z + x * s + z * c;
      return [px, r.y + (lean ? lean(px - r.x, pz - r.z, j / rows) : 0), pz];
    };
    const start = this.grid(cols, rows, point, (i, j, p) => [(i / cols) * bays, p[1] / floor], style, { open });
    if (top) this.lid(start + rows * (cols + 1), cols, roof || style);
    return this;
  }

  /** Close a ring of points with a flat face that looks up (or down). */
  lid(ring, cols, style, down = false) {
    const p = (k) => this.pos.slice(k * 3, k * 3 + 3);
    const a = p(ring);
    const b = p(ring + Math.floor(cols / 3));
    const c = p(ring + Math.floor((cols * 2) / 3));
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
    const len = Math.hypot(...n) * (down ? -1 : 1) || 1;
    n = n.map((k) => k / len);
    const solid = { ...style, look: [0, 0, 0, style?.look?.[3] ?? KIND.wall] };
    const start = this.count;
    const mid = [0, 0, 0];
    for (let i = 0; i < cols; i++) {
      const q = p(ring + i);
      q.forEach((k, axis) => { mid[axis] += k / cols; });
      this.vertex(q, n, 0, 0, solid);
    }
    this.vertex(mid, n, 0, 0, solid);
    for (let i = 0; i < cols; i++) {
      const j = (i + 1) % cols;
      if (down) this.idx.push(start + i, start + j, start + cols);
      else this.idx.push(start + j, start + i, start + cols);
    }
  }

  /** A floor plate: edge, top and underside. */
  plate({ x, z, y, a, b, n = 2, turn = 0, thick = 0.8, cols = 40, style, roof, under }) {
    const ring = (h) => (t) => ({ y: y + (t - 1) * h, x, z, a, b, n, turn });
    const start = this.count;
    this.loft({ at: ring(thick), rows: 1, cols, style, roof });
    if (under) this.lid(start, cols, under, true);
    return this;
  }

  /** A bar of round or flat section through a list of points. size(t) -> [across, up]. */
  beam(line, size, { cols = 10, style, up = [0, 1, 0], n = 2.6 } = {}) {
    const curve = line.map((p) => new THREE.Vector3(...p));
    const rows = curve.length - 1;
    const frames = curve.map((p, k) => {
      const ahead = curve[Math.min(rows, k + 1)].clone().sub(curve[Math.max(0, k - 1)]).normalize();
      const side = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(...up)).normalize();
      return { p, side, over: new THREE.Vector3().crossVectors(side, ahead).normalize() };
    });
    const start = this.grid(cols, rows, (i, j) => {
      const { p, side, over } = frames[j];
      const [w, h] = size(j / rows);
      const [x, y] = outline(w, h, n, (i / cols) * TAU);
      return [p.x + side.x * x + over.x * y, p.y + side.y * x + over.y * y, p.z + side.z * x + over.z * y];
    }, () => [0, 0], style);
    return start;
  }

  /** The crown of a tree or a bush: a lumpy ball. small: with fewer faces. */
  crown(x, y, z, r, seed, tint, squash = 0.8, small = false) {
    const { points: g, faces } = small ? LUMP_SMALL : LUMP;
    const start = this.count;
    const turn = seed * 2.4;
    for (let i = 0; i < g.count; i++) {
      const nx = g.getX(i);
      const ny = g.getY(i);
      const nz = g.getZ(i);
      const lump = 1 + 0.17 * Math.sin(nx * 5 + seed * 7) * Math.cos(nz * 4.3 + seed * 3) + 0.1 * Math.sin(ny * 7 + seed * 5 + nx * 3);
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      this.vertex([x + (nx * c - nz * s) * r * lump, y + ny * r * squash * lump, z + (nx * s + nz * c) * r * lump], [nx * c - nz * s, ny, nx * s + nz * c], seed, 1, { tint, look: [0, 0, 0, KIND.leaf] }, [0.35 + 0.65 * Math.min(1, ny * 0.6 + 0.75), 0.35 + 0.65 * (ny * 0.5 + 0.5)]);
    }
    for (const k of faces) this.idx.push(start + k);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    const put = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('uv', this.uv, 2);
    put('tint', this.tint, 3);
    put('look', this.look, 4);
    put('shade', this.shade, 2);
    g.setIndex(this.idx);
    return g;
  }
}

/** A ball of triangles whose corners are shared. */
function lump(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const faces = [];
  const seen = new Map();
  const out = [];
  for (let i = 0; i < g.attributes.position.count; i++) {
    const p = [0, 1, 2].map((k) => g.attributes.position.array[i * 3 + k]);
    const key = p.map((k) => k.toFixed(3)).join();
    if (!seen.has(key)) { seen.set(key, out.length / 3); out.push(...p); }
    faces.push(seen.get(key));
  }
  g.dispose();
  return { points: new THREE.Float32BufferAttribute(out, 3), faces };
}
const LUMP = lump(1);
const LUMP_SMALL = lump(0);
