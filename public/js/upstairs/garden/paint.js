// The close-up look of moss, stone, travertine, bark and water, painted once by the graphics chip into small tiling pictures.
// Each picture holds the slope of the relief in red and green, its height in blue and a tone for the colour in alpha.
import * as THREE from 'three';

const KINDS = { moss: [0, 1024, 5.5], stone: [1, 512, 3], travertine: [2, 1024, 1.6], bark: [3, 512, 5], water: [4, 256, 2.2] };

const fragment = /* glsl */`
  precision highp float;
  uniform int kind;
  uniform float px, relief;
  varying vec2 vUv;
  float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  // Everything repeats after "per" cells, so the picture tiles.
  float soft(vec2 p, vec2 per) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 a = mod(i, per), b = mod(i + 1.0, per);
    return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y);
  }
  float cloud(vec2 p, vec2 per) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * soft(p + float(i) * 7.0, per); p *= 2.0; per *= 2.0; a *= 0.5; }
    return v / 0.97;
  }
  /** Distance to the nearest and second nearest seed, and a number for the nearest. */
  vec3 cells(vec2 p, vec2 per) {
    vec2 i = floor(p), f = fract(p);
    vec3 r = vec3(9.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(x, y), c = mod(i + o, per);
      float d = length(o + h2(c + 17.0) - f);
      if (d < r.x) r = vec3(d, r.x, h1(c + 5.0)); else if (d < r.y) r.y = d;
    }
    return r;
  }
  /** x: height, y: tone. */
  vec2 make(vec2 uv) {
    if (kind == 0) { // cushions of small stars
      vec2 w = uv + 0.014 * (vec2(cloud(uv * 6.0, vec2(6.0)), cloud(uv * 6.0 + 3.0, vec2(6.0))) - 0.5);
      vec3 a = cells(w * 13.0, vec2(13.0)), b = cells(w * 52.0, vec2(52.0)), c = cells(uv * 150.0, vec2(150.0));
      float dome = sqrt(max(0.0, 1.0 - a.x * a.x * 1.1));
      float tuft = sqrt(max(0.0, 1.0 - b.x * b.x * 1.5));
      float star = max(0.0, 1.0 - c.x * 1.25);
      return vec2(0.26 * dome + 0.30 * tuft + 0.44 * star * (0.45 + 0.55 * c.z), 0.2 * b.z + 0.25 * c.z + 0.55 * cloud(uv * 5.0, vec2(5.0)));
    }
    if (kind == 1) { // weathered stone: swells, broken grain, a few fine cracks
      float swell = cloud(uv * 5.0, vec2(5.0)), rough_ = cloud(uv * 23.0, vec2(23.0));
      float crack = 1.0 - smoothstep(0.0, 0.05, abs(cloud(uv * 4.0 + 3.0, vec2(4.0)) - 0.5));
      float grain = soft(uv * 230.0, vec2(230.0));
      return vec2(0.5 * swell + 0.36 * rough_ + 0.1 * grain - 0.12 * crack * smoothstep(0.45, 0.6, swell), 0.6 * cloud(uv * 8.0 + 4.0, vec2(8.0)) + 0.4 * rough_);
    }
    if (kind == 2) { // travertine: clouds and soft layers, with a few open pores in flocks
      vec2 w = uv + 0.03 * (vec2(cloud(uv * 3.0, vec2(3.0)), cloud(uv * 3.0 + 6.0, vec2(3.0))) - 0.5);
      float base = cloud(w * vec2(4.0, 7.0), vec2(4.0, 7.0));
      float bands = cloud(vec2(w.x * 2.0, w.y * 17.0), vec2(2.0, 17.0));
      float fine = cloud(vec2(w.x * 12.0, w.y * 70.0), vec2(12.0, 70.0));
      float flock = smoothstep(0.5, 0.75, cloud(w * vec2(5.0, 16.0) + 9.0, vec2(5.0, 16.0)));
      float pore = smoothstep(0.66, 0.78, 0.62 * soft(w * vec2(46.0, 120.0), vec2(46.0, 120.0)) + 0.38 * soft(w * vec2(120.0, 260.0), vec2(120.0, 260.0))) * flock;
      return vec2(1.0 - 0.6 * pore - 0.05 * fine, 0.46 * base + 0.34 * bands + 0.2 * fine);
    }
    if (kind == 3) { // u runs around the stem, v along it: long shallow furrows
      float w = cloud(uv * vec2(4.0, 3.0), vec2(4.0, 3.0)) - 0.5;
      float a = soft(vec2(uv.x * 14.0 + w * 3.2, uv.y * 3.0), vec2(14.0, 3.0));
      float b = soft(vec2(uv.x * 34.0 + w * 6.0, uv.y * 8.0), vec2(34.0, 8.0));
      float ridge = 1.0 - abs(a * 2.0 - 1.0);
      float fine = cloud(uv * vec2(30.0, 22.0), vec2(30.0, 22.0));
      return vec2(0.5 * smoothstep(0.0, 0.7, ridge) + 0.3 * (1.0 - abs(b * 2.0 - 1.0)) + 0.2 * fine, 0.55 * cloud(uv * vec2(5.0, 4.0) + 2.0, vec2(5.0, 4.0)) + 0.45 * fine);
    }
    // Water: the slope of slow ripples; the tone is the net of light they throw.
    vec2 w = uv + 0.05 * (vec2(cloud(uv * 3.0, vec2(3.0)), cloud(uv * 3.0 + 5.0, vec2(3.0))) - 0.5);
    vec3 c = cells(w * 5.0, vec2(5.0));
    return vec2(0.7 * soft(uv * 4.0, vec2(4.0)) + 0.3 * soft(uv * 9.0 + 2.0, vec2(9.0)), pow(clamp(1.0 - (c.y - c.x) * 1.5, 0.0, 1.0), 5.0));
  }
  void main() {
    vec2 a = make(vUv);
    float dx = make(vUv + vec2(px, 0.0)).x - a.x, dy = make(vUv + vec2(0.0, px)).x - a.x;
    gl_FragColor = vec4(0.5 - vec2(dx, dy) * relief * 0.5 / (px * 60.0), a.x, a.y);
  }`;

export function paintTiles(renderer) {
  const material = new THREE.ShaderMaterial({
    uniforms: { kind: { value: 0 }, px: { value: 0 }, relief: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: fragment, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const camera = new THREE.Camera();
  const before = renderer.getRenderTarget();
  const out = {};
  for (const [name, [kind, size, relief]] of Object.entries(KINDS)) {
    const target = new THREE.WebGLRenderTarget(size, size, {
      depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8,
    });
    material.uniforms.kind.value = kind;
    material.uniforms.px.value = 1 / size;
    material.uniforms.relief.value = relief;
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
    out[name] = target.texture;
  }
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  material.dispose();
  return out;
}
