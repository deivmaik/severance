// Sunlight in the air. The shaft under the opening is worked out exactly for every pixel: where the view enters it, where
// it leaves, and how much of that way the tree leaves in the sun. So it has no surface, no slices and no hard edge, and
// the leaves throw long soft streaks through it. Fine dust drifts in it.
import * as THREE from 'three';
import { OCULUS, PASSAGE, SUN, smooth } from '../plan.js';
import { RING } from '../surface.js';

const DUST = 460;
const slope = [SUN.x / -SUN.y, SUN.z / -SUN.y]; // metres sideways per metre down
const lift = (y) => [OCULUS.x + slope[0] * (RING.y0 - y), OCULUS.z + slope[1] * (RING.y0 - y)]; // the shaft's middle at height y
const f = (v) => v.toFixed(5);

const common = /* glsl */`
  const vec2 SLOPE = vec2(${f(slope[0])}, ${f(slope[1])});
  const vec2 MIDDLE = vec2(${f(OCULUS.x)}, ${f(OCULUS.z)});
  const vec2 UPPER = SLOPE * ${f(RING.y1 - RING.y0)}; // the upper edge of the ring, seen along the sun
  const float R2 = ${f(RING.r * RING.r)};
  /** Slide a point up along the sun's rays to the lower edge of the ring. */
  vec2 slide(vec3 p) { return p.xz - SLOPE * (${f(RING.y0)} - p.y) - MIDDLE; }`;

const shaft = {
  vertexShader: /* glsl */`
    varying vec3 vAt;
    void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    ${common}
    uniform float time, fade;
    uniform int looks;
    uniform vec3 color;
    uniform mat4 sunMatrix;
    uniform highp sampler2DShadow sunMap;
    varying vec3 vAt;
    /** Way through one slanted tube, as near and far distance. */
    vec2 tube(vec2 q, vec2 d) {
      float a = dot(d, d) + 1e-6, b = dot(q, d), k = b * b - a * (dot(q, q) - R2);
      return k < 0.0 ? vec2(1e3, -1e3) : (vec2(-1.0, 1.0) * sqrt(k) - b) / a;
    }
    /** How much light the air at p throws back: it is a little uneven, and clearer near the ground. */
    float haze(vec3 p) {
      float drift = sin(p.x * 1.7 + time * 0.11 + 2.0 * sin(p.y * 0.6 - time * 0.05)) * sin(p.z * 1.9 - time * 0.09 + p.y * 0.8);
      return (0.86 + 0.14 * drift) * mix(0.6, 1.0, smoothstep(0.0, ${f(RING.y0)}, p.y));
    }
    void main() {
      vec3 d = normalize(vAt - cameraPosition);
      vec2 q = slide(cameraPosition), dq = d.xz + SLOPE * d.y;
      vec2 a = tube(q, dq), b = tube(q - UPPER, dq);
      float near = max(max(a.x, b.x), 0.0), far = min(a.y, b.y);
      float up = (${f(RING.y0)} - cameraPosition.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
      if (d.y > 0.0) far = min(far, up);
      else if (cameraPosition.y > ${f(RING.y0)}) near = max(near, up);
      float ground = d.y < -1e-4 ? -cameraPosition.y / d.y : 1e3;
      float mid = 0.5 * (near + min(far, ground));
      // Front half of the shaft on its near side, back half on its far side: what stands inside hides only what is behind it.
      if (gl_FrontFacing) far = ground < far ? ground : mid;
      else { if (ground < far) discard; near = mid; }
      float way = far - near;
      if (way <= 0.0) discard;
      // All that changes evenly along the way is worked out at its two ends only, and the unevenness of the air at three places.
      vec3 p0 = cameraPosition + d * near, p1 = cameraPosition + d * far;
      vec4 s0 = vec4(slide(p0), slide(p0) - UPPER), s1 = vec4(slide(p1), slide(p1) - UPPER);
      vec4 c0 = sunMatrix * vec4(p0, 1.0), c1 = sunMatrix * vec4(p1, 1.0);
      vec3 airs = vec3(haze(p0), haze(0.5 * (p0 + p1)), haze(p1));
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0;
      for (int i = 0; i < looks; i++) {
        float k = (float(i) + jitter) / float(looks);
        vec4 s = mix(s0, s1, k), c = mix(c0, c1, k);
        float rim = 1.0 - max(dot(s.xy, s.xy), dot(s.zw, s.zw)) / R2; // 0 at the edge, 1 in the middle
        float air = k < 0.5 ? mix(airs.x, airs.y, k * 2.0) : mix(airs.y, airs.z, k * 2.0 - 1.0);
        sum += smoothstep(0.0, 0.3, rim) * textureLod(sunMap, c.xyz / c.w, 0.0) * air;
      }
      float towards = max(dot(d, ${`vec3(${f(-SUN.x)}, ${f(-SUN.y)}, ${f(-SUN.z)})`}), 0.0);
      gl_FragColor = vec4(color * sum / float(looks) * way * (0.6 + 1.2 * towards * towards) * fade, 1.0);
    }`,
};

const dust = {
  vertexShader: /* glsl */`
    ${common}
    attribute vec4 seed;
    uniform float time, size;
    varying float vGlow;
    void main() {
      float fall = fract(seed.y - time * (0.004 + 0.006 * seed.w)); // a few centimetres a second
      float y = 0.15 + fall * ${f(RING.y0 - 0.2)};
      float a = seed.x * 6.2831853 + time * 0.012 * (seed.w - 0.5);
      vec2 s = vec2(cos(a), sin(a)) * sqrt(seed.z) * ${f(RING.r * 0.94)} + UPPER * 0.5;
      vec3 p = vec3(s.x, y, s.y);
      p.xz += MIDDLE + SLOPE * (${f(RING.y0)} - y);
      p += 0.22 * vec3(sin(time * 0.13 + seed.w * 40.0), sin(time * 0.17 + seed.x * 40.0), sin(time * 0.11 + seed.z * 40.0));
      vec4 v = viewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * v;
      float px = size * (0.0022 + 0.0022 * seed.w) / max(-v.z, 0.1);
      gl_PointSize = clamp(px, 1.5, 5.0);
      // Flakes turn and flash. Far ones would only flicker, so they fade out; so do those right before the eye.
      float flash = 0.45 + 0.55 * sin(time * (0.5 + seed.w) + seed.x * 60.0);
      vGlow = flash * flash * min(1.0, px * px / 2.25) * smoothstep(0.25, 0.9, -v.z) * smoothstep(0.0, 0.06, fall) * smoothstep(1.0, 0.94, fall);
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 color;
    varying float vGlow;
    void main() { gl_FragColor = vec4(color * vGlow * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }`,
};

export function createBeam({ sun, renderer }) {
  const group = new THREE.Group();
  group.name = 'sunlight in the air';
  const add = (shader, uniforms, extra) => new THREE.ShaderMaterial({ ...shader, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });

  // A slanted tube just around the light, open at the bottom.
  const tube = new THREE.CylinderGeometry(RING.r + 0.03, RING.r + 0.03, RING.y0 - 0.01, 64, 1, true);
  const p = tube.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + (RING.y0 - 0.01) / 2 + 0.005;
    const [x, z] = lift(y);
    p.setXYZ(i, p.getX(i) + x, y, p.getZ(i) + z);
  }
  tube.computeBoundingSphere();
  const sunColor = new THREE.Color(1, 0.82, 0.56);
  const air = { time: { value: 0 }, fade: { value: 1 }, looks: { value: 10 }, color: { value: sunColor.clone().multiplyScalar(0.09) }, sunMatrix: { value: sun.light.shadow.matrix }, sunMap: { value: null } };
  const shaftMesh = new THREE.Mesh(tube, add(shaft, air, { side: THREE.DoubleSide, forceSinglePass: true }));
  shaftMesh.name = 'shaft';
  shaftMesh.renderOrder = 10;

  let s = 4711;
  const random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const motes = new THREE.BufferGeometry();
  motes.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3));
  motes.setAttribute('seed', new THREE.BufferAttribute(Float32Array.from({ length: DUST * 4 }, random), 4));
  motes.boundingSphere = tube.boundingSphere;
  const flakes = { time: air.time, size: { value: 900 }, color: { value: sunColor.clone().multiplyScalar(1.1) } };
  const dustMesh = new THREE.Points(motes, add(dust, flakes));
  dustMesh.name = 'dust';
  dustMesh.renderOrder = 11;
  group.add(shaftMesh, dustMesh);

  const view = new THREE.Vector2();
  function update(time, camera) {
    air.time.value = time;
    air.sunMap.value = sun.light.shadow.map?.depthTexture ?? null;
    shaftMesh.visible = !!air.sunMap.value;
    renderer.getDrawingBufferSize(view);
    flakes.size.value = (view.y / 2) * camera.projectionMatrix.elements[5];
    // Eyes get used to it: standing in the light you see the garden, not the air.
    const { x, y, z } = camera.position;
    const [mx, mz] = lift(Math.min(y, RING.y0));
    const out = Math.hypot(x - mx, z - mz);
    const t = Math.max(0, Math.min(1, (out - RING.r + 0.6) / 2.6));
    // And from the dark of the passage it is blinding.
    air.fade.value = 0.3 + 0.7 * t * t * (3 - 2 * t) + 0.9 * smooth(PASSAGE.to - 1, PASSAGE.to + 2.5, z);
    air.looks.value = Math.round(4 + 4 * Math.min(1, t * 1.5)); // inside it covers the whole picture, and is so faint that half as many looks at the shadow do
  }
  return { group, update };
}
