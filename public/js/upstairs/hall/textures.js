// Stone, wood and plaster, painted by the graphics chip in a few milliseconds: noise that tiles, bent and stretched until
// it looks grown. Nothing is downloaded.
import * as THREE from 'three';

const noise = /* glsl */`
  precision highp float;
  varying vec2 vUv;
  uvec2 stir(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
  vec2 dice(vec2 c, vec2 per, float seed) { c = mod(c, per); return vec2(stir(uvec2(c) + uvec2(seed * 977.0 + 13.0, seed * 131.0 + 7.0))) / 4294967295.0; }
  /** Smooth noise, -1..1, that repeats every per cells. */
  float wave(vec2 uv, vec2 per, float seed) {
    vec2 p = uv * per, i = floor(p), k = fract(p), u = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
    #define G(o) dot(normalize(dice(i + o, per, seed) * 2.0 - 1.0 + 1e-4), k - o)
    return 1.5 * mix(mix(G(vec2(0)), G(vec2(1, 0)), u.x), mix(G(vec2(0, 1)), G(vec2(1)), u.x), u.y);
  }
  float layers(vec2 uv, vec2 per, float seed, int n) {
    float s = 0.0, a = 0.55;
    for (int i = 0; i < n; i++) { s += a * wave(uv, per, seed + float(i)); per *= 2.0; a *= 0.5; }
    return s;
  }
  vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }`;

/** Honed travertine: quiet, pale, faintly layered along u. Alpha: 1 where it is polished, less in the pores. One tile is 2.2 m. */
const travertine = /* glsl */`${noise}
  void main() {
    vec2 uv = vUv;
    uv.y += 0.045 * layers(vUv, vec2(3, 3), 1.0, 4);
    float cloud = layers(uv, vec2(3, 7), 11.0, 6);
    float bands = layers(uv, vec2(2, 26), 21.0, 5);
    float fine = layers(uv, vec2(9, 150), 31.0, 3);
    float grain = wave(vUv, vec2(700, 900), 33.0);
    float k = 0.56 + 0.34 * cloud + 0.24 * bands + 0.12 * fine;
    vec3 c = mix(srgb(196., 181., 158.), srgb(221., 209., 189.), smoothstep(0.1, 0.62, k));
    c = mix(c, srgb(233., 224., 208.), smoothstep(0.55, 1.05, k));
    c *= 1.0 + 0.025 * grain;
    // A breath of iron in some layers.
    float iron = smoothstep(0.1, 0.6, layers(uv, vec2(1, 12), 51.0, 4)) * smoothstep(0.0, 0.6, 0.3 + layers(vUv, vec2(3, 4), 61.0, 3));
    c = mix(c, c * vec3(1.02, 0.93, 0.8), 0.5 * iron);
    // Pores: small, ragged, in loose rows along the layers. Most were filled before the stone was honed.
    float rows = smoothstep(0.0, 0.5, layers(uv, vec2(4, 24), 71.0, 3) + 0.08);
    float hole = wave(uv, vec2(90, 210), 81.0) * 0.6 + wave(uv, vec2(190, 380), 82.0) * 0.45 + wave(uv, vec2(24, 60), 84.0) * 0.4;
    float open = smoothstep(0.46, 0.66, hole * (0.55 + 0.6 * rows));
    float filled = smoothstep(0.24, 0.5, hole * (0.5 + 0.7 * rows)) * (1.0 - open);
    c *= 1.0 - 0.5 * open - 0.07 * filled;
    gl_FragColor = vec4(c, 1.0 - 0.8 * open - 0.12 * filled);
  }`;

/** Oiled walnut, sawn so that the grain runs straight along u. One tile is 2.4 m long and 0.8 m wide. */
const walnut = /* glsl */`${noise}
  void main() {
    float drift = layers(vUv, vec2(1, 2), 3.0, 3);
    vec2 uv = vUv + vec2(0.0, 0.02 * drift);
    float q = uv.y * 26.0 + 1.1 * layers(vUv, vec2(1, 5), 5.0, 2) + 0.12 * layers(vUv, vec2(5, 30), 7.0, 2);
    float r = fract(q);
    float ring = smoothstep(0.0, 0.8, r) * (1.0 - smoothstep(0.9, 1.0, r)); // a year darkens slowly and ends sharply
    float year = dice(vec2(floor(q), 1.0), vec2(26.0, 7.0), 9.0).x;
    float fibre = layers(uv, vec2(4, 300), 13.0, 2);
    float hair = layers(uv, vec2(14, 420), 14.0, 1);
    float cloud = layers(vUv, vec2(2, 4), 17.0, 3);
    float k = 0.5 - 0.17 * ring * (0.35 + year) + 0.2 * fibre + 0.12 * hair + 0.16 * cloud + 0.12 * (year - 0.5);
    vec3 c = mix(srgb(78., 54., 40.), srgb(121., 88., 65.), smoothstep(0.1, 0.55, k));
    c = mix(c, srgb(150., 113., 84.), smoothstep(0.5, 0.95, k));
    float pore = smoothstep(0.36, 0.62, wave(uv, vec2(46, 500), 19.0)) * (0.4 + 0.6 * ring);
    c *= 1.0 - 0.3 * pore;
    gl_FragColor = vec4(c, 1.0 - 0.5 * pore);
  }`;

/** Lime plaster, laid on by hand and polished: slow clouds, faint strokes. One tile is 3 m. */
const plaster = /* glsl */`${noise}
  void main() {
    vec2 bend = vUv + 0.03 * vec2(wave(vUv, vec2(3), 3.0), wave(vUv, vec2(3), 4.0));
    float cloud = layers(bend, vec2(3), 7.0, 5);
    float stroke = layers(bend * mat2(0.0, 1.0, 1.0, 0.0), vec2(9, 26), 17.0, 3);
    float grit = wave(vUv, vec2(420), 23.0);
    float k = 1.0 + 0.035 * cloud + 0.035 * stroke + 0.012 * grit;
    gl_FragColor = vec4(vec3(0.93, 0.925, 0.915) * k, 1.0);
  }`;

function paint(renderer, w, h, fragmentShader) {
  const target = new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, anisotropy: 8,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({ fragmentShader, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.OrthographicCamera());
  renderer.setRenderTarget(before);
  geometry.dispose();
  material.dispose();
  return target.texture;
}

export const makeTextures = (renderer) => ({
  stone: paint(renderer, 2048, 2048, travertine),
  wood: paint(renderer, 2048, 1024, walnut),
  plaster: paint(renderer, 1024, 1024, plaster),
});
