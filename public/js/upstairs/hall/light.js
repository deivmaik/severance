// The light that bounces around the room. tools/bake-upstairs.mjs traces it once and writes public/assets/upstairs-light.bin;
// here it is handed to the shapes it was made for. A shape that has changed since then is recognised by its points and
// keeps the room's general light, so a stale file never breaks anything. It only looks flatter, and the console says where.
import * as THREE from 'three';
import { PROBE } from '../surface.js';
import { mirror } from '../mirror.js';

const FILE = '/assets/upstairs-light.bin';
const MAGIC = 0x4c494748; // 'LIGH'

/** Everything that never moves and is lit by the room. */
export function stillShapes(root) {
  const out = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.userData.still || !o.geometry.attributes.normal) return;
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    if (material.isMeshStandardMaterial) out.push(o);
  });
  return out;
}

/** What a shape is known by: how many points it has, and a number made of where they are. */
export function shapeKey(mesh) {
  let h = 2166136261;
  const mix = (array, scale) => { for (let i = 0; i < array.length; i++) h = Math.imul(h ^ Math.round(array[i] * scale), 16777619); };
  mix(mesh.geometry.attributes.position.array, 2000);
  mix(mesh.matrixWorld.elements, 2000);
  if (mesh.isInstancedMesh) mix(mesh.instanceMatrix.array.subarray(0, mesh.count * 16), 2000);
  return `${valueCount(mesh)}:${(h >>> 0).toString(36)}`;
}

/** One value per point, or one per copy when the shape is repeated. */
export const valueCount = (mesh) => (mesh.isInstancedMesh ? mesh.count : mesh.geometry.attributes.position.count);

/** Three numbers in four bytes, the way graphics chips store bright pictures (RGB9E5). */
export function pack(r, g, b) {
  const clamp = (v) => (v > 0 ? Math.min(v, 65408) : 0);
  r = clamp(r); g = clamp(g); b = clamp(b);
  const max = Math.max(r, g, b);
  let e = Math.max(-16, Math.floor(Math.log2(max || 1e-9))) + 16;
  let scale = 2 ** (e - 24);
  if (Math.floor(max / scale + 0.5) === 512) { e++; scale *= 2; }
  return ((e << 27) | (Math.floor(b / scale + 0.5) << 18) | (Math.floor(g / scale + 0.5) << 9) | Math.floor(r / scale + 0.5)) >>> 0;
}

function unpack(words, from, count) {
  const out = new Float32Array(count * 4); // the fourth stays 0: "this point has light of its own" (surface.js)
  for (let i = 0; i < count; i++) {
    const v = words[from + i];
    const scale = 2 ** ((v >>> 27) - 24);
    out[i * 4] = (v & 511) * scale;
    out[i * 4 + 1] = ((v >>> 9) & 511) * scale;
    out[i * 4 + 2] = ((v >>> 18) & 511) * scale;
  }
  return out;
}

/** One packed value as a color. */
export function readLight(v, color) {
  const scale = 2 ** ((v >>> 27) - 24);
  return color.setRGB((v & 511) * scale, ((v >>> 9) & 511) * scale, ((v >>> 18) & 511) * scale);
}

/** header: { shapes: [{ name, key, from }], floor: { px, from } }. words: all values, packed. */
export function writeLight(header, words) {
  const text = new TextEncoder().encode(JSON.stringify(header));
  const room = Math.ceil(text.length / 4) * 4;
  const out = new Uint8Array(8 + room + words.byteLength).fill(32, 8, 8 + room);
  new Uint32Array(out.buffer, 0, 2).set([MAGIC, room]);
  out.set(text, 8);
  out.set(new Uint8Array(words.buffer, words.byteOffset, words.byteLength), 8 + room);
  return out;
}

export async function fetchLight() {
  const answer = await fetch(FILE);
  if (!answer.ok) throw new Error(`no baked light (${answer.status})`);
  const buffer = await answer.arrayBuffer();
  const [magic, room] = new Uint32Array(buffer, 0, 2);
  if (magic !== MAGIC) throw new Error('not a light file');
  return { ...JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, room))), words: new Uint32Array(buffer, 8 + room) };
}

/** Give every still shape its light. Returns the names of those that have none. */
export function applyLight(root, light) {
  const known = new Map(light.shapes.map((s) => [s.key, s]));
  const dark = [];
  const used = new Set();
  for (const mesh of stillShapes(root)) {
    if (mesh.userData.floor) {
      const { px, from } = light.floor;
      const t = new THREE.DataTexture(light.words.subarray(from, from + px * px), px, px, THREE.RGBFormat, THREE.UnsignedInt5999Type);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      mesh.material.userData.light.value = t;
      mesh.material.userData.hasLight.value = 1;
      continue;
    }
    const found = known.get(shapeKey(mesh));
    if (!found) { dark.push(mesh.name || mesh.parent?.name || 'a shape without a name'); continue; }
    if (used.has(mesh.geometry)) { // two shapes made of the same points stand in different light
      const own = new THREE.BufferGeometry();
      Object.assign(own.attributes, mesh.geometry.attributes);
      own.index = mesh.geometry.index;
      own.groups = mesh.geometry.groups;
      mesh.geometry = own;
    }
    used.add(mesh.geometry);
    const values = unpack(light.words, found.from, valueCount(mesh));
    mesh.geometry.setAttribute('lit', mesh.isInstancedMesh ? new THREE.InstancedBufferAttribute(values, 4) : new THREE.BufferAttribute(values, 4));
  }
  return dark;
}

/** What shiny things reflect: this very room, seen once from its middle. */
export function takePicture({ renderer, scene, hide = [] }) {
  const seen = hide.map((o) => o.visible);
  hide.forEach((o) => { o.visible = false; });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const before = scene.environment;
  mirror.there.value = 0; // it was taken from another place
  scene.environment = pmrem.fromScene(scene, 0, 0.1, 600, { size: 256, position: new THREE.Vector3(PROBE.x, PROBE.y, PROBE.z) }).texture;
  pmrem.dispose();
  before?.dispose();
  hide.forEach((o, i) => { o.visible = seen[i]; });
}
