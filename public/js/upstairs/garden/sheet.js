// Collects many small shapes (leaves, blades, twigs, rings of bark) into one mesh. Colours are linear, not sRGB.
import * as THREE from 'three';

export class Sheet {
  pos = []; nor = []; col = []; uv = []; surf = []; sway = []; idx = [];

  get count() { return this.pos.length / 3; }

  /** One corner. sway: how many metres the wind may move it. Returns its number. */
  point(x, y, z, nx, ny, nz, r, g, b, u, v, rough = 0.8, sway = 0) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(r, g, b);
    this.uv.push(u, v);
    this.surf.push(rough, 0);
    this.sway.push(sway);
    return this.pos.length / 3 - 1;
  }

  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

  build() {
    const g = new THREE.BufferGeometry();
    const put = (name, list, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('color', this.col, 3);
    put('uv', this.uv, 2);
    put('surf', this.surf, 2);
    put('sway', this.sway, 1);
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    return g;
  }
}

/** A colour as three linear numbers. */
export const linear = (hex) => new THREE.Color(hex).toArray();
