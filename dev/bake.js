// Dev only, opened by tools/bake-upstairs.mjs. Builds the office upstairs, then works out its light on the graphics chip:
//   1. A thousand rays of sun fall through the opening. Where each one lands becomes a small lamp.
//   2. The real lamps are cut into two thousand spots as well, so that even a line two centimetres thin lights evenly.
//   3. From every point of every still shape 768 rays go out, bounce up to four times, and collect the sky, and at
//      every bounce the light of one sunlit spot and two spots of lamps.
// The result is what surface.js calls `lit`: light received, divided by pi.
//
// All points use the same directions and spots. Single values are then off by a hair, but neighbours are off by the same
// hair, so there is no grain to smooth away.
import * as THREE from 'three';
import { createUpstairs } from '/js/upstairs.js';
import { LIGHT } from '/js/upstairs/sun.js';
import { HALL, SUN, WINDOW, GARDEN, OCULUS } from '/js/upstairs/plan.js';
import { RING } from '/js/upstairs/surface.js';
import { FLOOR_MAP } from '/js/upstairs/hall/floor.js';
import { stillShapes, shapeKey, valueCount, pack, writeLight } from '/js/upstairs/hall/light.js';

const query = new URLSearchParams(location.search);
const RAYS = Number(query.get('rays') || 1024);
const BOUNCES = 4;
const WIDTH = 1024; // of the pictures that hold points, triangles and boxes

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), powerPreference: 'low-power' });
renderer.getContext().getExtension('EXT_color_buffer_float');
const gl = new OffscreenCanvas(8, 8).getContext('webgl2', { powerPreference: 'low-power' }); // the tracer's own, so nothing else draws into it
gl.getExtension('EXT_color_buffer_float');
gl.getExtension('EXT_float_blend');
const pause = () => new Promise((r) => setTimeout(r));

// ---------------------------------------------------------------- what things are made of

/** Mean colour of a picture, and how much of it is there at all when parts are cut out. */
const means = new Map();
function meanOf(texture, cut) {
  const key = `${texture.uuid} ${cut}`;
  if (means.has(key)) return means.get(key);
  const target = new THREE.WebGLRenderTarget(64, 64, { type: THREE.FloatType, depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: texture } }, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
  }));
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.OrthographicCamera());
  const px = new Float32Array(64 * 64 * 4);
  renderer.readRenderTargetPixels(target, 0, 0, 64, 64, px);
  renderer.setRenderTarget(null);
  target.dispose();
  const sum = [0, 0, 0, 0];
  for (let i = 0; i < px.length; i += 4) {
    const there = cut ? (px[i + 3] >= cut ? 1 : 0) : 1;
    for (let k = 0; k < 3; k++) sum[k] += px[i + k] * there;
    sum[3] += there;
  }
  const out = { color: sum.slice(0, 3).map((v) => v / Math.max(1, sum[3])), cover: sum[3] / 4096 };
  means.set(key, out);
  return out;
}

/** A material may say it itself: userData.bake = { color: [r, g, b], glow: 0 }, for water and other special cases. */
function materialOf(m) {
  if (m.userData.bake) return { tint: m.userData.bake.color, glow: m.userData.bake.glow || 0, cover: 1, through: 0, both: false, plain: true };
  if (m.transparent && !m.alphaTest) return null; // glass and light in the air
  if (!m.color) return { tint: [0.12, 0.12, 0.12], glow: 0, cover: 1, through: 0, both: m.side === THREE.DoubleSide, plain: true };
  const map = m.map ? meanOf(m.map, m.alphaTest) : { color: [1, 1, 1], cover: 1 };
  return {
    tint: m.color.toArray().map((v, i) => v * map.color[i]), cover: map.cover,
    glow: m.isMeshBasicMaterial ? 1 : 0, through: Number(m.defines?.THROUGH || 0), both: m.side === THREE.DoubleSide,
  };
}

// ---------------------------------------------------------------- triangles

function collect(up) {
  const triangles = []; // Float32Array chunks of 12: corner and colour, edge and glow, edge and kind
  const p = new THREE.Vector3();
  const corner = [0, 1, 2].map(() => new THREE.Vector3());
  const matrix = new THREE.Matrix4();
  up.scene.updateMatrixWorld(true);
  const skip = new Set();
  up.view?.group.traverse((o) => skip.add(o)); // the sky and the city are not part of the room
  up.scene.traverse((o) => {
    if (!o.isMesh || !o.visible || skip.has(o)) return;
    const instance = o.isInstancedMesh ? o.count : 1;
    if (!o.userData.still || o.userData.aside) return; // aside: gets light, throws no shadow
    const materials = (Array.isArray(o.material) ? o.material : [o.material]).map(materialOf);
    const { position, color, surf } = o.geometry.attributes;
    const { index } = o.geometry;
    const groups = o.geometry.groups.length && Array.isArray(o.material) ? o.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    for (const g of groups) {
      const m = materials[g.materialIndex];
      if (!m) continue;
      const total = index ? index.count : position.count;
      const end = Math.min(total, g.start + g.count);
      const chunk = new Float32Array(((end - g.start) / 3) * instance * 12);
      let k = 0;
      for (let c = 0; c < instance; c++) {
        matrix.copy(o.matrixWorld);
        const tint = [...m.tint];
        if (o.isInstancedMesh) {
          o.getMatrixAt(c, matrix);
          matrix.premultiply(o.matrixWorld);
          if (o.instanceColor) for (let i = 0; i < 3; i++) tint[i] *= o.instanceColor.array[c * 3 + i];
        }
        const mirrored = matrix.determinant() < 0;
        for (let i = g.start; i < end; i += 3) {
          const rgb = [0, 0, 0];
          let metal = 0;
          for (let j = 0; j < 3; j++) {
            const v = index ? index.getX(i + j) : i + j;
            corner[mirrored ? 2 - j : j].copy(p.fromBufferAttribute(position, v).applyMatrix4(matrix));
            for (let q = 0; q < 3; q++) rgb[q] += (color && !m.plain ? color.array[v * color.itemSize + q] : 1) / 3;
            metal += surf ? surf.getY(v) / 3 : 0;
          }
          const shine = Math.max(...rgb) > 1.3 && !m.plain ? 1 : m.glow; // a colour above 1.3 is a lamp, see surface.js
          for (let q = 0; q < 3; q++) rgb[q] *= tint[q] * (shine ? 1 : 1 - 0.35 * metal);
          const top = Math.max(...rgb, 1e-4);
          const scale = shine ? top : 1;
          const byte = rgb.map((v) => Math.round(Math.min(shine ? 1 : 0.92, v / scale) * 255));
          const [a, b, d] = corner;
          chunk.set([a.x, a.y, a.z, byte[0] + byte[1] * 256 + byte[2] * 65536,
            b.x - a.x, b.y - a.y, b.z - a.z, shine ? Math.min(8, scale) * LIGHT.lamps : 0,
            d.x - a.x, d.y - a.y, d.z - a.z, Math.round(m.cover * 255) + 256 * Math.round(Math.min(1, m.through) * 255) + 65536 * (m.both ? 1 : 0)], k);
          k += 12;
        }
      }
      triangles.push(chunk);
    }
  });
  const all = new Float32Array(triangles.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of triangles) { all.set(c, at); at += c.length; }
  return all;
}

/** Boxes in boxes. Splits where the surface area heuristic says so. Returns the boxes and the triangles in their order. */
function buildTree(tri) {
  const n = tri.length / 12;
  const lo = new Float32Array(n * 3);
  const hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const a = tri[i * 12 + k];
    const b = a + tri[i * 12 + 4 + k];
    const c = a + tri[i * 12 + 8 + k];
    lo[i * 3 + k] = Math.min(a, b, c);
    hi[i * 3 + k] = Math.max(a, b, c);
  }
  const order = Uint32Array.from({ length: n }, (_, i) => i);
  const nodes = [0, 0, 0, 0, 0, 0, 0, 0];
  const BINS = 16;
  const area = (b) => { const x = b[3] - b[0]; const y = b[4] - b[1]; const z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const empty = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const grow = (b, i) => { for (let k = 0; k < 3; k++) { if (lo[i * 3 + k] < b[k]) b[k] = lo[i * 3 + k]; if (hi[i * 3 + k] > b[3 + k]) b[3 + k] = hi[i * 3 + k]; } };
  const join = (a, b) => { for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], b[k]); a[3 + k] = Math.max(a[3 + k], b[3 + k]); } };
  const jobs = [[0, 0, n]];
  while (jobs.length) {
    const [node, from, to] = jobs.pop();
    const box = empty();
    const mid = empty();
    for (let i = from; i < to; i++) {
      const t = order[i];
      grow(box, t);
      for (let k = 0; k < 3; k++) { const c = lo[t * 3 + k] + hi[t * 3 + k]; if (c < mid[k]) mid[k] = c; if (c > mid[3 + k]) mid[3 + k] = c; }
    }
    let best = { cost: (to - from) * area(box), axis: -1 };
    if (to - from > 3) for (let axis = 0; axis < 3; axis++) {
      const size = mid[3 + axis] - mid[axis];
      if (size < 1e-6) continue;
      const bins = Array.from({ length: BINS }, () => ({ n: 0, box: empty() }));
      const scale = (BINS * 0.9999) / size;
      for (let i = from; i < to; i++) { const t = order[i]; const b = bins[((lo[t * 3 + axis] + hi[t * 3 + axis] - mid[axis]) * scale) | 0]; b.n++; grow(b.box, t); }
      const right = [];
      const acc = empty();
      for (let b = BINS - 1, c = 0; b > 0; b--) { join(acc, bins[b].box); c += bins[b].n; right[b] = c ? c * area(acc) : 0; }
      const left = empty();
      for (let b = 1, c = 0; b < BINS; b++) {
        join(left, bins[b - 1].box);
        c += bins[b - 1].n;
        const cost = area(box) * 1.2 + (c ? c * area(left) : 0) + right[b];
        if (c && c < to - from && cost < best.cost) best = { cost, axis, split: b, scale };
      }
    }
    const half = nodes.length / 8;
    if (best.axis < 0) nodes.splice(node * 8, 8, box[0], box[1], box[2], from, box[3], box[4], box[5], to - from);
    else {
      let i = from;
      let j = to - 1;
      while (i <= j) {
        const t = order[i];
        if ((((lo[t * 3 + best.axis] + hi[t * 3 + best.axis] - mid[best.axis]) * best.scale) | 0) < best.split) i++;
        else { order[i] = order[j]; order[j--] = t; }
      }
      nodes.splice(node * 8, 8, box[0], box[1], box[2], half, box[3], box[4], box[5], 0);
      for (let k = 0; k < 16; k++) nodes.push(0);
      jobs.push([half, from, i], [half + 1, i, to]);
    }
  }
  const sorted = new Float32Array(tri.length);
  for (let i = 0; i < n; i++) sorted.set(tri.subarray(order[i] * 12, order[i] * 12 + 12), i * 12);
  return { nodes: new Float32Array(nodes), triangles: sorted };
}

// ---------------------------------------------------------------- points that want light

/** For every value: where, and which way it faces. A zero direction asks for light from all around. */
function pointsOf(up) {
  const shapes = [];
  const where = [];
  const facing = [];
  let floor = null;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (const mesh of stillShapes(up.scene)) {
    if (mesh.userData.floor) {
      const { x, z, side, px } = FLOOR_MAP;
      floor = { px, from: where.length / 4 };
      for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
        const [a, b] = [x + ((i + 0.5) / px) * side, z + ((j + 0.5) / px) * side];
        const wanted = Math.hypot(a - HALL.x, b - HALL.z) < HALL.r + 1 && Math.hypot((a - GARDEN.x) / GARDEN.rx, (b - GARDEN.z) / GARDEN.rz) > 0.99;
        where.push(a, 0.003, b, wanted ? 1 : 0);
        facing.push(0, 1, 0, 0);
      }
      continue;
    }
    const from = where.length / 4;
    const { position, normal } = mesh.geometry.attributes;
    const { index } = mesh.geometry;
    const count = valueCount(mesh);
    if (mesh.isInstancedMesh) {
      mesh.geometry.computeBoundingSphere();
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, matrix);
        p.copy(mesh.geometry.boundingSphere.center).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld);
        where.push(p.x, p.y, p.z, 1);
        facing.push(0, 0, 0, 0);
      }
      shapes.push({ mesh, name: mesh.name, key: shapeKey(mesh), from, count });
      continue;
    }
    // A point on an edge would sit right inside the thing it touches, so each one looks from a step towards its faces.
    const inward = new Float32Array(count * 4);
    const total = index ? index.count : position.count;
    for (let i = 0; i < total; i += 3) {
      const v = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) inward[v[k] * 4 + a] += (position.array[v[(k + 1) % 3] * 3 + a] + position.array[v[(k + 2) % 3] * 3 + a]) / 2;
      for (const k of v) inward[k * 4 + 3]++;
    }
    const both = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).side === THREE.DoubleSide;
    const normals = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(position, i);
      const c = inward[i * 4 + 3];
      if (c) {
        const d = [0, 1, 2].map((a) => inward[i * 4 + a] / c - position.array[i * 3 + a]);
        const len = Math.hypot(...d) || 1;
        const step = Math.min(0.3, 0.035 / len);
        p.x += d[0] * step; p.y += d[1] * step; p.z += d[2] * step;
      }
      p.applyMatrix4(mesh.matrixWorld);
      n.fromBufferAttribute(normal, i).applyMatrix3(normals).normalize();
      where.push(p.x + n.x * 0.003, p.y + n.y * 0.003, p.z + n.z * 0.003, 1);
      if (both) facing.push(0, 0, 0, 0); else facing.push(n.x, n.y, n.z, 0);
    }
    shapes.push({ mesh, name: mesh.name, key: shapeKey(mesh), from, count });
  }
  return { shapes, floor, where, facing };
}

// ---------------------------------------------------------------- the tracer

const f = (v) => Number(v).toFixed(6);
const vec = (a) => `vec3(${a.map(f).join(', ')})`;

const common = /* glsl */`#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D tris, boxes;
  const vec3 LEAF = vec3(1.15, 1.2, 0.6); // light turns yellow-green on its way through a leaf
  const vec3 TO_SUN = ${vec([-SUN.x, -SUN.y, -SUN.z])};
  vec4 tri(int i, int k) { i = i * 3 + k; return texelFetch(tris, ivec2(i & ${WIDTH - 1}, i >> 10), 0); }
  vec4 box(int i, int k) { i = i * 2 + k; return texelFetch(boxes, ivec2(i & ${WIDTH - 1}, i >> 10), 0); }
  float enter(int i, vec3 o, vec3 inv, float far, out vec4 a, out vec4 b) {
    a = box(i, 0); b = box(i, 1);
    vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv, lo = min(t0, t1), hi = max(t0, t1);
    float n = max(max(lo.x, lo.y), max(lo.z, 0.0)), x = min(min(hi.x, hi.y), min(hi.z, far));
    return n <= x ? n : 1e9;
  }
  /** The nearest thing along a ray. back: 1 when a one-sided shape was met from behind first. luck decides about holes between leaves. */
  int trace(vec3 o, vec3 d, float far, float luck, bool any, out float t, out vec3 n, out float back) {
    int stack[40]; int top = 0; stack[top++] = 0;
    vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-9);
    int hit = -1; t = far; back = 1e9;
    for (int guard = 0; guard < 4000 && top > 0; guard++) {
      vec4 a, b;
      int node = stack[--top];
      if (enter(node, o, inv, t, a, b) > 1e8) continue;
      int count = int(b.w), first = int(a.w);
      if (count == 0) {
        vec4 c, e;
        float l = enter(first, o, inv, t, c, e), r = enter(first + 1, o, inv, t, c, e);
        if (l < r) { if (r < 1e8) stack[top++] = first + 1; if (l < 1e8) stack[top++] = first; }
        else { if (l < 1e8) stack[top++] = first; if (r < 1e8) stack[top++] = first + 1; }
        continue;
      }
      for (int i = first; i < first + count; i++) {
        vec4 A = tri(i, 0), B = tri(i, 1), C = tri(i, 2);
        vec3 p = cross(d, C.xyz); float det = dot(B.xyz, p);
        if (abs(det) < 1e-12) continue;
        vec3 s = o - A.xyz; float u = dot(s, p) / det;
        if (u < 0.0 || u > 1.0) continue;
        vec3 q = cross(s, B.xyz); float v = dot(d, q) / det;
        if (v < 0.0 || u + v > 1.0) continue;
        float w = dot(C.xyz, q) / det;
        if (w < 1e-4 || w > t) continue;
        int kind = int(C.w);
        if (det < 0.0 && (kind >> 16) == 0) { back = min(back, w); continue; }
        if (float(kind & 255) / 255.0 < fract(luck + float(i) * 0.61803)) continue;
        t = w; hit = i; n = cross(B.xyz, C.xyz) * sign(det);
        if (any) return hit;
      }
    }
    n = normalize(n + 1e-20);
    return hit;
  }
  vec3 around(vec3 n, vec3 d) {
    float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), b = n.x * n.y * a;
    return d.x * vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x) + d.y * vec3(b, s + n.y * n.y * a, -n.y) + d.z * n;
  }
  vec3 dome(vec2 u) { float r = sqrt(u.x), a = 6.2831853 * u.y; return vec3(r * cos(a), r * sin(a), sqrt(max(0.0, 1.0 - u.x))); }
  vec3 ball(vec2 u) { float z = 1.0 - 2.0 * u.x, r = sqrt(max(0.0, 1.0 - z * z)), a = 6.2831853 * u.y; return vec3(r * cos(a), r * sin(a), z); }
  /** Light from outside: through the window, or down through the opening. Anywhere else it is a leak and counts for nothing. */
  vec3 outside(vec3 o, vec3 d) {
    vec2 c = o.xz - vec2(${f(HALL.x)}, ${f(HALL.z)});
    float a = dot(d.xz, d.xz) + 1e-9, b = dot(c, d.xz), t = (-b + sqrt(max(b * b - a * (dot(c, c) - ${f(HALL.r ** 2)}), 0.0))) / a;
    vec3 p = o + d * t;
    vec2 up = o.xz + d.xz * (${f(RING.y1)} - o.y) / d.y - vec2(${f(OCULUS.x)}, ${f(OCULUS.z)});
    if (d.y > 0.0 && dot(up, up) < ${f((RING.r + 0.05) ** 2)}) return ${vec(LIGHT.zenith)};
    if (p.y > 7.2) return vec3(0.0);
    if (p.y < -0.5 || abs(atan(p.x - ${f(HALL.x)}, ${f(HALL.z)} - p.z)) > ${f(WINDOW.half + 0.03)}) return vec3(0.0);
    return d.y < 0.0 ? mix(${vec(LIGHT.sky.low)}, ${vec(LIGHT.sky.down)}, smoothstep(0.0, 0.25, -d.y)) : mix(${vec(LIGHT.sky.low)}, ${vec(LIGHT.sky.high)}, smoothstep(0.0, 0.5, d.y));
  }`;

/** Step 1: where the sun lands, which way the light leaves from there, and how much of it. */
const sunSpots = /* glsl */`${common}
  layout(location = 0) out vec4 place;
  layout(location = 1) out vec4 leaves;
  layout(location = 2) out vec4 power;
  void main() {
    vec3 u = fract(0.5 + (floor(gl_FragCoord.x) + 1.0) * vec3(0.8191725134, 0.6710436067, 0.5497004779));
    vec2 disc = sqrt(u.x) * vec2(cos(6.2831853 * u.y), sin(6.2831853 * u.y)) * ${f(RING.r)};
    float t, back; vec3 n;
    vec3 o = vec3(${f(OCULUS.x)} + disc.x, ${f(RING.y1)}, ${f(OCULUS.z)} + disc.y);
    int hit = trace(o, -TO_SUN, 60.0, u.z, false, t, n, back);
    place = leaves = power = vec4(0.0);
    if (hit < 0) return;
    int rgb = int(tri(hit, 0).w), kind = int(tri(hit, 2).w);
    vec3 color = vec3(rgb & 255, (rgb >> 8) & 255, rgb >> 16) / 255.0;
    float through = float((kind >> 8) & 255) / 255.0;
    color *= 1.0 + through;
    if (fract(u.z * 37.0) < through / (1.0 + through)) { n = -n; color *= LEAF; }
    place = vec4(o - TO_SUN * t + n * 0.004, 1.0);
    leaves = vec4(n, 0.0);
    power = vec4(color * ${vec(LIGHT.sun.map((v, i) => v * LIGHT.sunBounce[i] * Math.PI * RING.r ** 2 * -SUN.y))}, 0.0);
  }`;

/** Step 3: what one point receives along one ray. */
const tracer = /* glsl */`${common}
  uniform sampler2D where, facing, spotPlace, spotLeaves, spotPower;
  uniform vec4 dice[${BOUNCES + 1}]; // this ray's own random numbers, one set per bounce
  uniform int spot[${BOUNCES + 1}]; // and one sunlit spot per bounce
  out vec4 result;
  /** Light from one sunlit spot, divided by pi. A zero normal takes it from all sides. */
  vec3 fromSpot(vec3 o, vec3 n, bool all_, ivec2 i, float luck, float close) {
    vec4 p = texelFetch(spotPlace, i, 0);
    if (p.w < 0.5) return vec3(0.0);
    vec3 to = p.xyz - o; float d2 = dot(to, to), d = sqrt(d2); to /= d;
    float c = (all_ ? 0.25 : max(0.0, dot(n, to))) * max(0.0, -dot(texelFetch(spotLeaves, i, 0).xyz, to));
    vec3 light = texelFetch(spotPower, i, 0).rgb * c / (9.8696 * max(d2, close)); // very near spots are kept from flaring
    if (max(light.r, max(light.g, light.b)) < 6e-4) return vec3(0.0);
    float t, back; vec3 m;
    if (trace(o, to, d - 0.01, luck, true, t, m, back) >= 0) return vec3(0.0);
    return light;
  }
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    vec4 P = texelFetch(where, at, 0);
    vec3 n = texelFetch(facing, at, 0).xyz;
    result = vec4(0.0);
    if (P.w < 0.5) return;
    bool all_ = dot(n, n) < 0.5;
    vec3 o = P.xyz, d = all_ ? ball(dice[0].xy) : around(n, dome(dice[0].xy)), love = vec3(1.0), sum = vec3(0.0);
    for (int k = 0; k < ${BOUNCES}; k++) {
      float t, back; vec3 m;
      int hit = trace(o, d, 200.0, dice[k].z, false, t, m, back);
      if (k == 0) {
        if (!all_ && back < min(t, 0.6)) return; // this point is buried in something: no answer
        sum += fromSpot(o, n, all_, ivec2(spot[0], 0), dice[0].w, 0.3) + fromSpot(o, n, all_, ivec2(spot[0], 1), dice[0].w, 0.003) + fromSpot(o, n, all_, ivec2(spot[0], 2), dice[0].w, 0.003);
      }
      if (hit < 0) { sum += love * outside(o, d); break; }
      vec4 A = tri(hit, 0), B = tri(hit, 1);
      int rgb = int(A.w), kind = int(tri(hit, 2).w);
      vec3 color = vec3(rgb & 255, (rgb >> 8) & 255, rgb >> 16) / 255.0;
      if (B.w > 0.0) break; // a lamp: its light arrives through its spots
      float through = float((kind >> 8) & 255) / 255.0;
      love *= color * (1.0 + through);
      if (dice[k].w < through / (1.0 + through)) { m = -m; love *= LEAF; }
      o += d * t + m * 0.002;
      sum += love * (fromSpot(o, m, false, ivec2(spot[k + 1], 0), dice[k + 1].z, 1.5) + fromSpot(o, m, false, ivec2(spot[k + 1], 1), dice[k + 1].z, 0.1) + fromSpot(o, m, false, ivec2(spot[k + 1], 2), dice[k + 1].z, 0.1));
      d = around(m, dome(dice[k + 1].xy));
    }
    result = vec4(min(sum, vec3(40.0)), 1.0);
  }`;

function program(source) {
  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }'));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, source));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function picture(data) {
  const h = Math.ceil(data.length / 4 / WIDTH);
  const full = new Float32Array(WIDTH * h * 4);
  full.set(data);
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDTH, h, 0, gl.RGBA, gl.FLOAT, full);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return { t, h };
}

/** Evenly spread numbers in several dimensions (after Martin Roberts), better than chance for this. */
function spread(i, dim) {
  let g = 2;
  for (let k = 0; k < 24; k++) g = (1 + g) ** (1 / (dim.of + 1));
  return (0.5 + (i + 1) * (1 / g) ** (dim.at + 1)) % 1;
}

/** Step 2: spots spread over everything that shines, the small lamps getting more than their share. */
function lampSpots(tri) {
  const lamps = [];
  let total = 0;
  for (let i = 0; i < tri.length; i += 12) if (tri[i + 7] > 0) {
    const n = [tri[i + 5] * tri[i + 10] - tri[i + 6] * tri[i + 9], tri[i + 6] * tri[i + 8] - tri[i + 4] * tri[i + 10], tri[i + 4] * tri[i + 9] - tri[i + 5] * tri[i + 8]];
    const twice = Math.hypot(...n);
    if (twice < 1e-9) continue;
    const share = Math.sqrt(twice * tri[i + 7]);
    lamps.push({ i, area: twice / 2, n: n.map((v) => v / twice), share, upTo: (total += share) });
  }
  const rows = [0, 1, 2].map(() => new Float32Array(WIDTH * 8));
  for (let k = 0, l = 0; lamps.length && k < WIDTH * 2; k++) {
    const want = ((k + 0.5) / (WIDTH * 2)) * total;
    const s = (k >> 1) + (k % 2) * WIDTH; // neighbours go into different rows, so both rows cover everything
    while (lamps[l].upTo < want) l++;
    const { i, area, n, share } = lamps[l];
    let [u, v] = [spread(k, { at: 0, of: 2 }), spread(k, { at: 1, of: 2 })];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    rows[0].set([0, 1, 2].map((c) => tri[i + c] + tri[i + 4 + c] * u + tri[i + 8 + c] * v + n[c] * 0.002).concat(1), s * 4);
    rows[1].set([...n, 0], s * 4);
    const rgb = tri[i + 3];
    rows[2].set([rgb & 255, (rgb >> 8) & 255, rgb >> 16].map((c) => ((c / 255) * tri[i + 7] * Math.PI * area * total * 0.5) / share).concat(0), s * 4); // half: every point asks two of them
  }
  return rows;
}

async function trace(points, tree) {
  const total = points.where.length / 4;
  gl.bindVertexArray(gl.createVertexArray());
  gl.disable(gl.DEPTH_TEST);
  const use = (p, inputs) => { gl.useProgram(p); Object.entries(inputs).forEach(([name, { t }], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(gl.getUniformLocation(p, name), i); }); gl.activeTexture(gl.TEXTURE0 + 15); };
  const room = { tris: picture(tree.triangles), boxes: picture(tree.nodes) };

  const spots = lampSpots(tree.triangles).map((row) => { const all = new Float32Array(WIDTH * 12); all.set(row, WIDTH * 4); return picture(all); }); // first row: the sun
  use(program(sunSpots), room);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  spots.forEach(({ t }, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  gl.drawBuffers([0, 1, 2].map((i) => gl.COLOR_ATTACHMENT0 + i));
  gl.viewport(0, 0, WIDTH, 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  const p = program(tracer);
  const where = picture(points.where);
  use(p, { ...room, where, facing: picture(points.facing), spotPlace: spots[0], spotLeaves: spots[1], spotPower: spots[2] });
  const sum = picture(new Float32Array(WIDTH * where.h * 4));
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sum.t, 0);
  gl.viewport(0, 0, WIDTH, where.h);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.enable(gl.SCISSOR_TEST);
  const dice = gl.getUniformLocation(p, 'dice');
  const spot = gl.getUniformLocation(p, 'spot');
  const values = new Float32Array((BOUNCES + 1) * 4);
  const one = new Float32Array(4);
  const ROWS = 96; // small bites, so that the screen of whoever works on this machine stays smooth
  for (let i = 0; i < RAYS; i++) {
    for (let b = 0; b <= BOUNCES; b++) for (let k = 0; k < 4; k++) values[b * 4 + k] = b ? spread(i, { at: b * 4 + k, of: (BOUNCES + 1) * 4 }) : spread(i, { at: k, of: 2 + (k > 1 ? 2 : 0) });
    gl.uniform4fv(dice, values);
    gl.uniform1iv(spot, Array.from({ length: BOUNCES + 1 }, (_, b) => (b ? i * [1, 389, 577, 211, 811][b] + b * 97 : Math.floor((i * WIDTH) / RAYS)) % WIDTH)); // every spot has its turn, or an even choice of them
    for (let y = 0; y < where.h; y += ROWS) { gl.scissor(0, y, WIDTH, ROWS); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (i % 2) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, one); await pause(); }
    if (gl.getError()) throw new Error(`the graphics chip gave up at ray ${i}`);
  }
  const out = new Float32Array(WIDTH * where.h * 4);
  gl.readPixels(0, 0, WIDTH, where.h, gl.RGBA, gl.FLOAT, out);
  return out.subarray(0, total * 4);
}

// ---------------------------------------------------------------- tidy up

/** Points without an answer take it from their neighbours. links(i) lists those. */
function fill(light, from, count, links) {
  let missing = [];
  for (let i = 0; i < count; i++) {
    const k = (from + i) * 4;
    const n = light[k + 3];
    if (n > RAYS * 0.35) { for (let c = 0; c < 3; c++) light[k + c] /= n; light[k + 3] = 1; } else { light[k] = light[k + 1] = light[k + 2] = light[k + 3] = 0; missing.push(i); }
  }
  for (let round = 0; missing.length && round < 40; round++) {
    const next = [];
    const found = [];
    for (const i of missing) {
      const s = [0, 0, 0, 0];
      for (const j of links(i)) { const k = (from + j) * 4; if (light[k + 3]) { for (let c = 0; c < 3; c++) s[c] += light[k + c]; s[3]++; } }
      if (s[3]) found.push([i, s.map((v) => v / s[3])]); else next.push(i);
    }
    if (!found.length) break;
    for (const [i, v] of found) light.set(v, (from + i) * 4);
    missing = next;
  }
}

/** Neighbours along edges, and points that lie on the same spot and face the same way. */
function meshLinks(mesh) {
  const { position, normal } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  const near = Array.from({ length: position.count }, () => []);
  if (index) for (let i = 0; i < index.count; i += 3) for (let k = 0; k < 3; k++) near[index.getX(i + k)].push(index.getX(i + ((k + 1) % 3)), index.getX(i + ((k + 2) % 3)));
  const spots = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1000)).join() + [normal.getX(i), normal.getY(i), normal.getZ(i)].map((v) => Math.round(v * 3)).join();
    if (!spots.has(key)) spots.set(key, []);
    spots.get(key).push(i);
  }
  return { near, twins: [...spots.values()].filter((s) => s.length > 1) };
}

async function bake() {
  const t0 = performance.now();
  const up = createUpstairs({ renderer, parts: query.get('parts')?.split(',') });
  const camera = new THREE.PerspectiveCamera();
  for (const part of [up.view, up.garden, up.furniture, up.cameras]) part?.update?.(0.016, 0.016, camera); // not the hall: it would hand out the old light
  await pause();
  const triangles = collect(up);
  const tree = buildTree(triangles);
  const points = pointsOf(up);
  const t1 = performance.now();
  console.log(`${triangles.length / 12} triangles, ${tree.nodes.length / 8} boxes, ${points.where.length / 4} points, ${((t1 - t0) / 1000).toFixed(1)} s to prepare`);
  const light = await trace(points, tree);
  const t2 = performance.now();

  for (const { mesh, from, count } of points.shapes) {
    if (mesh.isInstancedMesh) { fill(light, from, count, () => []); continue; }
    const { near, twins } = meshLinks(mesh);
    fill(light, from, count, (i) => near[i]);
    for (const list of twins) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (const i of list) s += light[(from + i) * 4 + c];
      for (const i of list) light[(from + i) * 4 + c] = s / list.length;
    }
  }
  if (points.floor) { const { px, from } = points.floor; fill(light, from, px * px, (i) => [i - 1, i + 1, i - px, i + px, i - px - 1, i + px + 1].filter((j) => j >= 0 && j < px * px)); }

  const words = new Uint32Array(light.length / 4);
  for (let i = 0; i < words.length; i++) words[i] = pack(light[i * 4], light[i * 4 + 1], light[i * 4 + 2]);
  const file = writeLight({ shapes: points.shapes.map(({ name, key, from }) => ({ name, key, from })), floor: points.floor }, words);
  for (const { name, from, count } of points.shapes) {
    const s = [0, 0, 0];
    for (let i = from; i < from + count; i++) for (let c = 0; c < 3; c++) s[c] += light[i * 4 + c] / count;
    console.log(`  ${(name || 'no name').padEnd(26)} ${String(count).padStart(6)} points, mean light ${s.map((v) => v.toFixed(3)).join(' ')}`);
  }
  console.log(`${RAYS} rays per point in ${((t2 - t1) / 1000).toFixed(1)} s`);
  return file;
}

/** The file as text, in pieces: the tool on the other side fetches them one by one. */
window.baking = bake().then((file) => {
  const parts = [];
  for (let i = 0; i < file.length; i += 1 << 20) parts.push(new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(new Blob([file.subarray(i, i + (1 << 20))])); }));
  return Promise.all(parts);
});
