// One shape, many places, one draw call. Copies are stored room by room, and only the rooms in view are sent
// to the GPU, so eight rooms cost the same as the one or two you can actually see.
import * as THREE from 'three';
import { FAR, NEAR } from './visibility.js';

export class RoomBatch {
  /**
   * places: [{ room: index, matrix: Matrix4, color?: Color }]
   * when:   'near' for small things that are left out of distant rooms, 'far' for their simple stand-ins
   * extra:  names and sizes of additional per-copy values, e.g. { tint: 4 }, filled through set()
   */
  constructor(geometry, material, places, { extra = {}, order = 0, when = 'always' } = {}) {
    this.from = when === 'near' ? NEAR : FAR;
    this.to = when === 'far' ? FAR : NEAR;
    this.items = places.map((p) => ({ room: p.room, matrix: p.matrix.elements.slice(), color: p.color ? [p.color.r, p.color.g, p.color.b] : null, on: true }));
    this.mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, places.length));
    this.mesh.frustumCulled = false; // rooms are culled by their doors instead
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = order;
    this.mesh.count = 0;
    if (places.some((p) => p.color)) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, places.length) * 3).fill(1), 3);
    this.extra = Object.entries(extra).map(([name, size]) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, places.length) * size), size);
      this.mesh.geometry.setAttribute(name, attribute);
      return { name, attribute };
    });
    this.dirty = true;
  }

  /** Change one copy. Nothing is uploaded until pack(). */
  set(i, { matrix, color, on, ...extra }) {
    const item = this.items[i];
    if (matrix) for (let k = 0; k < 16; k++) item.matrix[k] = matrix.elements[k];
    if (color) { item.color[0] = color.r; item.color[1] = color.g; item.color[2] = color.b; }
    if (on !== undefined) item.on = on;
    for (const { name } of this.extra) if (extra[name]) item[name] = extra[name];
    this.dirty = true;
  }

  /** Send the copies in visible rooms. levels: one of 0, FAR or NEAR per room. */
  pack(levels) {
    const { mesh } = this;
    const matrices = mesh.instanceMatrix;
    let n = 0;
    for (const item of this.items) {
      const level = levels[item.room];
      if (!item.on || level < this.from || level > this.to) continue;
      matrices.array.set(item.matrix, n * 16);
      if (mesh.instanceColor) mesh.instanceColor.array.set(item.color, n * 3);
      for (const { name, attribute } of this.extra) if (item[name]) attribute.array.set(item[name], n * attribute.itemSize);
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    matrices.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    for (const { attribute } of this.extra) attribute.needsUpdate = true;
    this.dirty = false;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
