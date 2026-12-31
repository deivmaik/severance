// Pictures the graphics chip paints once at the start: round cloud noise in 3D, the tops of the sea of clouds with
// their own shadows, and the far clouds along the horizon. Takes a few milliseconds and saves work in every frame.
import * as THREE from 'three';
import { LIGHT } from './glsl.js';

const NOISE = /* glsl */`
  uvec3 pcg(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
  }
  vec3 dice(ivec3 p, ivec3 period) { return vec3(pcg(uvec3(((p % period) + period) % period))) / 4294967295.0; }
  // 1 in the middle of a round billow, 0 far from all of them. Repeats after \`period\` cells.
  float billow(vec3 p, ivec3 period) {
    ivec3 cell = ivec3(floor(p));
    vec3 f = fract(p);
    float d = 1.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(x, y, z) + dice(cell + ivec3(x, y, z), period) - f;
      d = min(d, dot(o, o));
    }
    return 1.0 - d;
  }
  // The same as half a ball: steep at the foot, with sharp creases where two meet.
  float dome(vec3 p, ivec3 period) { return sqrt(max(0.0, 1.0 - (1.0 - billow(p, period)) * 1.7)); }
  float smoothNoise(vec3 p, ivec3 period) {
    ivec3 c = ivec3(floor(p));
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float v[8];
    for (int i = 0; i < 8; i++) {
      ivec3 o = ivec3(i & 1, (i >> 1) & 1, i >> 2);
      v[i] = dot(dice(c + o, period) * 2.0 - 1.0, f - vec3(o));
    }
    return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z);
  }`;

const PUFFS = /* glsl */`
  uniform float layer;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec3 p = vec3(vUv, layer);
    float fine = billow(p * 5.0, ivec3(5)) * 0.56 + billow(p * 10.0 + 3.1, ivec3(10)) * 0.29 + billow(p * 20.0 + 7.7, ivec3(20)) * 0.15;
    float large = billow(p * 3.0 + 1.3, ivec3(3)) * 0.6 + billow(p * 7.0 + 5.0, ivec3(7)) * 0.4;
    float wisp = 0.5 + smoothNoise(p * 4.0, ivec3(4)) * 0.6 + smoothNoise(p * 9.0, ivec3(9)) * 0.35 + smoothNoise(p * 18.0, ivec3(18)) * 0.2;
    gl_FragColor = vec4(smoothstep(0.25, 0.92, fine), smoothstep(0.1, 0.95, large), clamp(wisp, 0.0, 1.0), 1.0);
  }`;

const HEIGHT = /* glsl */`
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 bend = vec2(smoothNoise(vec3(vUv * 5.0, 0.3), ivec3(5)), smoothNoise(vec3(vUv * 5.0, 2.7), ivec3(5))) * 0.05;
    vec2 p = vUv + bend;
    // Large slow swells carry heaps of round heads; between them the sea is lower and calmer.
    float swell = clamp(0.5 + smoothNoise(vec3(vUv * 3.0, 0.5), ivec3(3)) * 0.8 + smoothNoise(vec3(vUv * 7.0, 4.5), ivec3(7)) * 0.5, 0.0, 1.0);
    float heads = dome(vec3(p * 8.0, 0.5), ivec3(8)) * 0.46 + dome(vec3(p * 18.0, 1.5), ivec3(18)) * 0.3 + dome(vec3(p * 39.0, 2.5), ivec3(39)) * 0.24;
    float h = swell * 0.42 + heads * mix(0.16, 0.6, smoothstep(0.2, 0.8, swell));
    gl_FragColor = vec4(clamp(h, 0.0, 1.0), 0.0, 0.0, 1.0);
  }`;

const SHADE = /* glsl */`
  uniform sampler2D height;
  uniform float span; // how many metres of width one metre of height is worth: tile / (high - low)
  varying vec2 vUv;
  ${LIGHT}
  void main() {
    float h = textureLod(height, vUv, 0.0).r;
    vec2 toSun = normalize(LOW_SUN.xz);
    float climb = LOW_SUN.y / length(LOW_SUN.xz);
    float sun = 1.0;
    for (int i = 1; i <= 40; i++) {
      float away = float(i) * 0.0014;
      float over = textureLod(height, vUv + toSun * away, 0.0).r - (h + away * span * climb);
      sun = min(sun, 1.0 - over * 60.0 / (4.0 + float(i) * 0.35));
    }
    float open = 0.0;
    for (int k = 0; k < 12; k++) {
      float a = float(k) * 0.5236;
      float horizon = 0.0;
      for (int i = 1; i <= 7; i++) {
        float away = float(i * i) * 0.0009;
        horizon = max(horizon, (textureLod(height, vUv + vec2(cos(a), sin(a)) * away, 0.0).r - h) / (away * span));
      }
      open += 1.0 - horizon / sqrt(1.0 + horizon * horizon);
    }
    // The side that leans towards the sun is brighter.
    float e = 3.0 / 1024.0;
    vec2 slope = vec2(textureLod(height, vUv + vec2(e, 0.0), 0.0).r - textureLod(height, vUv - vec2(e, 0.0), 0.0).r,
      textureLod(height, vUv + vec2(0.0, e), 0.0).r - textureLod(height, vUv - vec2(0.0, e), 0.0).r) / (2.0 * e * span);
    float lean = max(dot(normalize(vec3(-slope.x, 1.0, -slope.y)), LOW_SUN), 0.0);
    gl_FragColor = vec4(h, smoothstep(0.0, 1.0, sun) * min(0.25 + lean * 1.05, 1.0), clamp(open / 12.0, 0.0, 1.0), 1.0);
  }`;

const BANKS = /* glsl */`
  uniform sampler3D puffs;
  varying vec2 vUv;
  ${LIGHT}
  ${NOISE}
  // A slow line of hills around the horizon: how high the far clouds stand. Low in the north, where the screens hang.
  float crest(float turn, float r) {
    float n = 0.5 + smoothNoise(vec3(turn * 5.0, r * 2.0, 0.5), ivec3(5, 64, 8)) * 1.0 + smoothNoise(vec3(turn * 13.0, r * 5.0, 3.5), ivec3(13, 64, 8)) * 0.55;
    float quiet = 1.0 - 0.55 * exp(-pow((turn - 0.52) / 0.1, 2.0));
    return clamp(n, 0.0, 1.2) * quiet;
  }
  float density(vec3 q, float tall) { // q: turn, height in km, distance in km. tall: how high the cloud stands here
    float up = (q.y + 0.06) / tall;
    if (up > 1.3) return 0.0;
    vec3 n = vec3(q.x * 9.0, q.y * 0.36, q.z * 0.36);
    float shape = textureLod(puffs, n, 0.0).g * 0.62 + textureLod(puffs, n * 3.0, 0.0).r * 0.26 + textureLod(puffs, n * 9.0, 0.0).r * 0.12;
    return shape - mix(0.18, 0.86, up);
  }
  void main() {
    float turn = vUv.x;
    float y = vUv.y * vUv.y;
    float slope = y / sqrt(1.0 - y * y);
    // Thin high clouds: combed out by the wind.
    float reach = 1.0 / (y + 0.14);
    vec3 w = vec3(turn * 3.0 + reach * 0.21, reach * 0.55, 0.37);
    vec3 bent = w + vec3(0.0, textureLod(puffs, w * vec3(1.0, 0.7, 1.0) + 0.3, 0.0).b * 0.22, 0.0);
    float veil = textureLod(puffs, bent, 0.0).b * 0.6 + textureLod(puffs, bent * vec3(3.0, 4.0, 1.0), 0.0).b * 0.28 + textureLod(puffs, bent * vec3(7.0, 13.0, 1.0), 0.0).b * 0.12;
    float where = textureLod(puffs, vec3(turn * 2.0, reach * 0.16, 0.8), 0.0).b;
    float thin = smoothstep(0.47, 0.85, veil) * smoothstep(0.42, 0.66, where) * smoothstep(0.06, 0.25, y) * 0.55;
    vec4 c = vec4(vec3(0.86, 0.87, 0.88) * thin, thin);
    // Heaps of cloud 4 to 9 km away.
    vec4 heap = vec4(0.0);
    float clear = 1.0;
    if (slope < 0.3) for (int i = 0; i < 72; i++) {
      float r = 4.2 + float(i) * 0.075;
      vec3 q = vec3(turn, slope * r, r);
      float tall = max(crest(turn, r * 0.12) * 0.95 - 0.12, 0.02);
      float d = density(q, tall);
      if (d <= 0.0) continue;
      float block = 0.0;
      for (int k = 1; k <= 5; k++) {
        float s = float(k) * 0.045;
        block += max(density(q + vec3(LOW_SUN.x * s * 0.045, LOW_SUN.y * s, -LOW_SUN.z * s), tall), 0.0) * 0.045;
      }
      float sun = exp(-block * 34.0);
      float up = clamp((q.y + 0.06) / tall, 0.0, 1.0);
      vec3 lit = SUNLIGHT * sun * 1.02 + mix(vec3(0.25, 0.30, 0.38), vec3(0.42, 0.48, 0.58), up);
      float hide = 1.0 - exp(-d * 9.0);
      // The air in front of them is thick at the bottom. It lets the bare sky show instead, which has the same colour.
      float haze = exp(-r * 0.11 - exp(-max(q.y, 0.0) / 0.13) * 2.6);
      heap += clear * hide * haze * vec4(lit, 1.0);
      clear *= 1.0 - hide;
      if (clear < 0.01) break;
    }
    heap *= smoothstep(0.0, 0.012, y); // the lowest bit is all air
    gl_FragColor = heap + c * (1.0 - heap.a);
  }`;

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function bakeSky(renderer, deck) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  scene.add(quad);
  const before = renderer.getRenderTarget();
  const paint = (target, fragmentShader, uniforms = {}, { layers = 1, mips = false } = {}) => {
    quad.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    for (let i = 0; i < layers; i++) {
      if (uniforms.layer) uniforms.layer.value = (i + 0.5) / layers;
      target.texture.generateMipmaps = mips && i === layers - 1; // once, when all of it is there
      renderer.setRenderTarget(target, i);
      renderer.render(scene, camera);
    }
    quad.material.dispose();
    return target.texture;
  };
  const picture = (w, h, { minFilter = THREE.LinearFilter, wrapT = THREE.RepeatWrapping } = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT, minFilter });

  const puffs = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  for (const wrap of ['wrapS', 'wrapT', 'wrapR']) puffs.texture[wrap] = THREE.RepeatWrapping;
  paint(puffs, PUFFS, { layer: { value: 0 } }, { layers: 64, mips: true });

  const height = picture(1024, 1024);
  paint(height, HEIGHT);
  const tops = picture(1024, 1024, { minFilter: THREE.LinearMipmapLinearFilter });
  paint(tops, SHADE, { height: { value: height.texture }, span: { value: deck.tile / (deck.high - deck.low) } }, { mips: true });
  height.dispose();

  const banks = picture(2048, 512, { wrapT: THREE.ClampToEdgeWrapping });
  paint(banks, BANKS, { puffs: { value: puffs.texture } });

  renderer.setRenderTarget(before);
  geometry.dispose();
  return { puffs: puffs.texture, deck: tops.texture, banks: banks.texture };
}
