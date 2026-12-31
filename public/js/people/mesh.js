// Collects every part of one person into a single skinned geometry.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

/** One vertex being described by a part. Reused, so a part sets everything it cares about. */
function blank() {
  return { x: 0, y: 0, z: 0, u: 0, v: 0, col: [1, 1, 1], shade: 1, layer: 0, rough: 0.85, skin: 0, fold: 0, free: 0, bone: [0, 0, 0, 0], w: [1, 0, 0, 0] };
}

export class Body {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.si = []; this.sw = []; this.idx = []; this.free = [];
    this.v = blank();
  }

  get triangles() { return this.idx.length / 3; }

  /**
   * A sheet of rows x cols cells. vert(i, j, v) fills in one corner.
   * With rows going up and cols going round from front to the person's left, faces look outwards; `flip` turns them.
   * closed: the last column sits on the first, so their normals are shared.
   * skip(i, j): leave this cell out because nobody can see it.
   */
  grid({ rows, cols, vert, flip = false, closed = false, skip = null, seam = null }) {
    const base = this.pos.length / 3;
    const n = cols + 1;
    const { v } = this;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        v.shade = 1; v.skin = 0; v.fold = 0; v.free = 0; v.u = 0; v.v = 0;
        vert(i, j, v);
        this.pos.push(v.x, v.y, v.z);
        this.uv.push(v.u, v.v);
        this.col.push(v.col[0] * v.shade, v.col[1] * v.shade, v.col[2] * v.shade);
        this.mat.push(v.layer, v.rough, v.skin, v.fold);
        this.si.push(v.bone[0], v.bone[1], v.bone[2], v.bone[3]);
        const s = v.w[0] + v.w[1] + v.w[2] + v.w[3] || 1;
        this.sw.push(v.w[0] / s, v.w[1] / s, v.w[2] / s, v.w[3] / s);
        this.nor.push(0, 0, 0);
        this.free.push(v.free);
      }
    }
    const from = this.idx.length;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        if (skip?.(i, j)) continue;
        const a = base + i * n + j;
        const b = a + 1;
        const c = b + n;
        const d = a + n;
        if (flip) this.idx.push(a, c, b, a, d, c);
        else this.idx.push(a, b, c, a, c, d);
      }
    }
    this.normals(base, from);
    if (closed) for (let i = 0; i <= rows; i++) this.share([base + i * n, base + i * n + cols]);
    for (const i of [0, rows]) { // a row pulled into one point is a pole
      const a = (base + i * n) * 3;
      const b = (base + i * n + (cols >> 1)) * 3;
      if (Math.hypot(this.pos[a] - this.pos[b], this.pos[a + 1] - this.pos[b + 1], this.pos[a + 2] - this.pos[b + 2]) < 1e-5) {
        this.share(Array.from({ length: n }, (_, j) => base + i * n + j));
      }
    }
    if (seam) for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) if (seam(i, j)) this.flattenX(base + i * n + j);
    return base;
  }

  normals(base, from) {
    const { pos, nor, idx } = this;
    for (let t = from; t < idx.length; t += 3) {
      const a = idx[t] * 3; const b = idx[t + 1] * 3; const c = idx[t + 2] * 3;
      const ux = pos[b] - pos[a]; const uy = pos[b + 1] - pos[a + 1]; const uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a]; const vy = pos[c + 1] - pos[a + 1]; const vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
      for (const k of [a, b, c]) { nor[k] += nx; nor[k + 1] += ny; nor[k + 2] += nz; }
    }
    for (let k = base * 3; k < nor.length; k += 3) this.unit(k);
  }

  unit(k) {
    const { nor } = this;
    const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]);
    if (l > 1e-12) { nor[k] /= l; nor[k + 1] /= l; nor[k + 2] /= l; } else nor[k + 1] = 1;
  }

  share(list) {
    const s = [0, 0, 0];
    for (const i of list) for (let k = 0; k < 3; k++) s[k] += this.nor[i * 3 + k];
    for (const i of list) { for (let k = 0; k < 3; k++) this.nor[i * 3 + k] = s[k]; this.unit(i * 3); }
  }

  /** Turns the normal of vertex i towards n; k: how much. */
  normal(i, n, k) {
    const { nor } = this;
    nor[i * 3] = lerp(nor[i * 3], n.x, k); nor[i * 3 + 1] = lerp(nor[i * 3 + 1], n.y, k); nor[i * 3 + 2] = lerp(nor[i * 3 + 2], n.z, k);
    this.unit(i * 3);
  }

  /** Moves vertex i along its own normal. */
  push(i, far) { for (let k = i * 3; k < i * 3 + 3; k++) this.pos[k] += this.nor[k] * far; }

  /** For halves that meet on the middle line of the body. */
  flattenX(i) { this.nor[i * 3] = 0; this.unit(i * 3); }

  /** Moves and turns everything added since `base`. */
  transform(base, matrix) {
    const p = new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = base; i < this.pos.length / 3; i++) {
      p.fromArray(this.pos, i * 3).applyMatrix4(matrix).toArray(this.pos, i * 3);
      p.fromArray(this.nor, i * 3).applyMatrix3(nm).normalize().toArray(this.nor, i * 3);
    }
  }

  /**
   * Soft shadow baked into the colours: each proxy ball darkens what faces it.
   * proxies: [x, y, z, radius, strength]. A vertex with `free` keeps that much of its light: the inside of a sleeve
   * is dark against the ribs, but not when the arm is up.
   */
  occlude(proxies) {
    const { pos, nor, col } = this;
    for (let i = 0; i < pos.length; i += 3) {
      let ao = 1;
      for (const [x, y, z, r, k] of proxies) {
        const dx = x - pos[i]; const dy = y - pos[i + 1]; const dz = z - pos[i + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r * r * 1.02) continue; // part of the ball itself
        const d = Math.sqrt(d2);
        const facing = clamp((dx * nor[i] + dy * nor[i + 1] + dz * nor[i + 2]) / d * 0.75 + 0.25);
        ao *= 1 - k * facing * Math.min(1, (r * r) / d2);
      }
      ao = lerp(ao, 1, this.free[i / 3]);
      col[i] *= ao; col[i + 1] *= ao; col[i + 2] *= ao;
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    const f = (name, list, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
    f('position', this.pos, 3);
    f('normal', this.nor, 3);
    f('uv', this.uv, 2);
    f('color', this.col, 3);
    f('aMat', this.mat, 4);
    f('skinWeight', this.sw, 4);
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    return g;
  }
}

/** Weights: pairs of bone and share. */
export function bind(v, b0, w0, b1 = 0, w1 = 0, b2 = 0, w2 = 0, b3 = 0, w3 = 0) {
  v.bone[0] = b0; v.bone[1] = b1; v.bone[2] = b2; v.bone[3] = b3;
  v.w[0] = w0; v.w[1] = w1; v.w[2] = w2; v.w[3] = w3;
}

const linear = new THREE.Color();
/** '#rrggbb' as linear [r, g, b]. */
export const rgb = (hex) => { linear.set(hex); return [linear.r, linear.g, linear.b]; };
export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const dim = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
