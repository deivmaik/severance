// Walnut, travertine, leather, boucle, woven wool, beaten and brushed bronze, painted once by the graphics chip. Every pattern is
// two small programs: tone() gives the colour (alpha is polish: 0.5 leaves the roughness alone, less shines more), relief()
// the height in millimetres, from which the normal map follows. All of them repeat without a seam.
import * as THREE from 'three';

/** Size of one repeat in metres, along and across the grain. */
export const TILE = { walnut: [1.7, 0.62], stone: [1.1, 1.1], split: [0.8, 0.8], hide: [0.19, 0.19], boucle: [0.21, 0.21], wool: [0.24, 0.24], beaten: [0.46, 0.46], plain: [0.3, 0.3] };

const kit = /* glsl */`
  varying vec2 vUv;
  uniform vec2 metres;
  uniform float pixels;
  vec3 ink(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
  vec3 rnd(ivec2 c, ivec2 per, int seed) {
    uvec3 q = uvec3(uvec2(((c % per) + per) % per), uint(seed)) * 1664525u + 1013904223u;
    q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
    q ^= q >> 16u;
    q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y;
    return vec3(q) / 4294967295.0;
  }
  /** Smooth noise in about -1..1 that repeats after per cells. */
  float noise(vec2 p, vec2 per, int seed) {
    p *= per;
    ivec2 i = ivec2(floor(p)); ivec2 n = ivec2(per);
    vec2 f = fract(p);
    vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define corner(o) dot(vec2(cos(rnd(i + o, n, seed).x * 6.2832), sin(rnd(i + o, n, seed).x * 6.2832)), f - vec2(o))
    return 1.45 * mix(mix(corner(ivec2(0, 0)), corner(ivec2(1, 0)), w.x), mix(corner(ivec2(0, 1)), corner(ivec2(1, 1)), w.x), w.y);
    #undef corner
  }
  /** Distance to the nearest and second nearest pebble. */
  vec3 pebbles(vec2 p, vec2 per, int seed) {
    p *= per;
    ivec2 i = ivec2(floor(p));
    vec3 best = vec3(9.0, 9.0, 0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec3 r = rnd(i + ivec2(x, y), ivec2(per), seed);
      float d = length(vec2(i + ivec2(x, y)) + 0.12 + 0.76 * r.xy - p);
      if (d < best.x) best = vec3(d, best.x, r.z); else if (d < best.y) best.y = d;
    }
    return best;
  }`;

const PATTERNS = {
  // Plain-sawn heartwood: wide flames down the middle of a board, tight lines beside them, pores as fine dark dashes.
  walnut: { size: 1024, glsl: /* glsl */`
    float figure(vec2 p) {
      return p.y * 21.0 + noise(p, vec2(1.0, 2.0), 1) * 3.8 + noise(p, vec2(2.0, 5.0), 2) * 1.1 + noise(p, vec2(6.0, 14.0), 3) * 0.28;
    }
    float ring(float f, out float power) {
      ivec2 id = ivec2(int(floor(f)), 0);
      power = 0.2 + 0.6 * rnd(id, ivec2(21, 1), 9).x;
      float r = fract(f);
      return smoothstep(0.2, 0.94, r) * smoothstep(1.0, 0.95, r) * power;
    }
    float pore(vec2 p) {
      vec2 g = p * vec2(230.0, 620.0);
      g.x += rnd(ivec2(0, int(floor(g.y))), ivec2(1, 620), 5).x * 230.0;
      vec3 r = rnd(ivec2(floor(g)), ivec2(230, 620), 6);
      vec2 f = fract(g);
      float open = step(0.7, r.x) * smoothstep(0.0, 0.18, f.x) * smoothstep(0.35 + 0.6 * r.y, 0.2 + 0.6 * r.y, f.x);
      return open * smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.65, f.y) * (0.5 + 0.5 * r.z);
    }
    vec4 tone(vec2 p) {
      float f = figure(p); float power;
      float late = ring(f, power);
      float fibre = 0.6 * noise(p, vec2(11.0, 380.0), 11) + 0.55 * noise(p, vec2(26.0, 190.0), 12);
      float along = noise(vec2(p.x, f / 21.0), vec2(5.0, 21.0 * 7.0), 13);
      float cloud = noise(p, vec2(2.0, 3.0), 14);
      float shimmer = noise(p + vec2(noise(p, vec2(4.0, 6.0), 15) * 0.02, 0.0), vec2(26.0, 5.0), 16);
      float k = 0.6 + 0.2 * cloud - 0.42 * late + 0.1 * fibre + 0.09 * along + 0.05 * shimmer;
      vec3 c = mix(ink(64.0, 43.0, 30.0), ink(115.0, 81.0, 56.0), smoothstep(0.0, 0.62, k));
      c = mix(c, ink(150.0, 111.0, 80.0), smoothstep(0.58, 1.08, k));
      c = mix(c, c * vec3(0.95, 1.0, 1.06), 0.5 + 0.5 * noise(p, vec2(2.0, 4.0), 17));
      float o = pore(p);
      return vec4(c * (1.0 - 0.42 * o), 0.46 + 0.3 * o - 0.05 * shimmer + 0.05 * late);
    }
    float relief(vec2 p) { float power; return -0.07 * pore(p) - 0.02 * ring(figure(p), power) + 0.012 * noise(p, vec2(11.0, 380.0), 11); }` },

  // Cut across the layers: long quiet bands, small filled holes strung along them.
  stone: { size: 1024, glsl: /* glsl */`
    vec2 bed(vec2 p) { return p + vec2(0.0, 0.014 * noise(p, vec2(2.0, 3.0), 1) + 0.0045 * noise(p, vec2(7.0, 11.0), 2)); }
    float hole(vec2 p) {
      vec2 q = bed(p);
      float where = smoothstep(0.05, 0.55, noise(q, vec2(1.0, 15.0), 3) + 0.35 * noise(q, vec2(5.0, 9.0), 4));
      float n = noise(q, vec2(34.0, 120.0), 5) + 0.45 * noise(q, vec2(88.0, 230.0), 6);
      return smoothstep(0.62, 0.8, n) * where;
    }
    vec4 tone(vec2 p) {
      vec2 q = bed(p);
      float wide = noise(q, vec2(1.0, 6.0), 7) + 0.5 * noise(q, vec2(1.0, 17.0), 8);
      float thin = noise(q, vec2(2.0, 52.0), 9) + 0.6 * noise(q, vec2(4.0, 140.0), 10);
      float cloud = noise(p, vec2(9.0, 14.0), 11) + 0.6 * noise(p, vec2(31.0, 44.0), 12);
      float grain = noise(p, vec2(190.0, 230.0), 13);
      float k = 0.52 + 0.3 * wide + 0.14 * thin + 0.07 * cloud + 0.05 * grain;
      vec3 c = mix(ink(184.0, 168.0, 145.0), ink(213.0, 201.0, 181.0), smoothstep(0.05, 0.6, k));
      c = mix(c, ink(230.0, 221.0, 206.0), smoothstep(0.6, 1.15, k));
      float o = hole(p);
      return vec4(mix(c, ink(142.0, 122.0, 98.0), 0.7 * o), 0.5 + 0.2 * o - 0.06 * wide);
    }
    float relief(vec2 p) { return -0.35 * hole(p) + 0.03 * noise(p, vec2(150.0, 170.0), 14) + 0.012 * noise(p, vec2(330.0, 360.0), 15); }` },

  // The same stone, split instead of sawn: soft hollows where it broke, the layers standing out as low ledges, open pores.
  split: { size: 1024, glsl: /* glsl */`
    float relief(vec2 p) {
      vec2 q = p + 0.018 * vec2(noise(p, vec2(3.0, 4.0), 1), noise(p, vec2(4.0, 3.0), 2)) + 0.005 * vec2(noise(p, vec2(15.0), 3), noise(p, vec2(17.0), 4));
      float broken = 4.2 * noise(q, vec2(5.0, 8.0), 5) + 2.4 * noise(q, vec2(12.0, 21.0), 6) + 1.1 * noise(q, vec2(31.0, 47.0), 7);
      // A layer breaks off with a sharp upper edge and runs out softly below it.
      float bed = q.y * 13.0 + 0.55 * noise(q, vec2(3.0, 5.0), 8);
      float ledge = fract(bed); ledge = ledge * smoothstep(1.0, 0.93, ledge) * (0.4 + 0.6 * smoothstep(-0.3, 0.5, noise(q, vec2(6.0, 13.0), 9)));
      float pit = smoothstep(0.5, 0.85, noise(q, vec2(44.0, 100.0), 10) + 0.4 * noise(q, vec2(90.0, 170.0), 11));
      float crumb = noise(p, vec2(110.0, 130.0), 12) * 0.4 + noise(p, vec2(260.0, 280.0), 13) * 0.2;
      return broken + 1.7 * ledge + crumb - 1.5 * pit;
    }
    vec4 tone(vec2 p) {
      float h = relief(p);
      float hollow = 0.25 * (relief(p + vec2(0.012, 0.0)) + relief(p - vec2(0.012, 0.0)) + relief(p + vec2(0.0, 0.012)) + relief(p - vec2(0.0, 0.012))) - h;
      float band = noise(p, vec2(1.0, 7.0), 14) + 0.5 * noise(p, vec2(2.0, 19.0), 15) + 0.3 * noise(p, vec2(30.0, 40.0), 16);
      vec3 c = mix(ink(186.0, 175.0, 158.0), ink(216.0, 208.0, 195.0), smoothstep(-0.9, 0.9, band));
      return vec4(c * clamp(1.0 - 0.16 * hollow, 0.62, 1.04), 0.5);
    }` },

  // Full-grain leather: small pebbles of uneven size with fine creases between them.
  hide: { size: 1024, glsl: /* glsl */`
    vec2 pull(vec2 p) { return p + 0.004 * vec2(noise(p, vec2(9.0), 1), noise(p, vec2(9.0), 2)); }
    float grain(vec2 p) {
      vec2 q = pull(p);
      vec3 a = pebbles(q, vec2(82.0, 96.0), 3);
      vec3 b = pebbles(q, vec2(150.0, 170.0), 4);
      return smoothstep(0.0, 0.34, a.y - a.x) * 0.72 + smoothstep(0.0, 0.4, b.y - b.x) * 0.28;
    }
    vec4 tone(vec2 p) {
      float g = grain(p);
      float cloud = 0.3 * noise(p, vec2(5.0), 5) + 0.6 * noise(p, vec2(14.0), 6);
      vec3 c = mix(ink(112.0, 68.0, 38.0), ink(182.0, 121.0, 74.0), 0.25 + 0.6 * g + 0.13 * cloud);
      return vec4(c, 0.62 - 0.17 * g + 0.05 * cloud);
    }
    float relief(vec2 p) { return 0.1 * grain(p) + 0.09 * noise(p, vec2(13.0, 11.0), 7); }` },

  // Loops of thick wool yarn, thrown over each other in small tufts. Nothing of the ground shows between them.
  boucle: { size: 1024, glsl: /* glsl */`
    vec3 loops(vec2 p) { // height of the yarn, its own shade, height of the tuft below it
      float tuft = 0.5 + 0.55 * noise(p, vec2(11.0), 23) + 0.4 * noise(p, vec2(21.0), 24);
      vec2 best = vec2(0.12 * noise(p, vec2(90.0), 25) + 0.46, 0.5);
      p += 0.006 * vec2(noise(p, vec2(12.0), 21), noise(p, vec2(12.0), 22));
      for (int layer = 0; layer < 3; layer++) {
        vec2 n = vec2(layer == 0 ? 33.0 : layer == 1 ? 29.0 : 25.0);
        vec2 g = p * n;
        ivec2 i = ivec2(floor(g));
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec3 r = rnd(i + ivec2(x, y), ivec2(n), 3 + layer);
          vec3 s = rnd(i + ivec2(x, y), ivec2(n), 13 + layer);
          vec2 d = g - vec2(i + ivec2(x, y)) - r.xy;
          float turn = r.z * 6.2832;
          d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
          d.y *= 1.0 + 0.7 * s.x;
          float ring = abs(length(d) - 0.36 - 0.14 * s.y);
          float yarn = sqrt(max(0.0, 1.0 - ring * ring / 0.05));
          float twist = 0.06 * sin(atan(d.y, d.x) * 13.0 + ring * 24.0);
          float h = yarn * (0.6 + twist) + (yarn > 0.0 ? 0.3 * d.x + 0.25 * s.z : 0.0);
          if (h > best.x) best = vec2(h, s.z);
        }
      }
      return vec3(best, tuft);
    }
    vec4 tone(vec2 p) {
      vec3 h = loops(p);
      vec3 c = mix(ink(204.0, 195.0, 180.0), ink(234.0, 227.0, 214.0), smoothstep(0.4, 0.95, h.x + 0.12 * h.z));
      return vec4(c * (0.98 + 0.03 * h.y), 0.5);
    }
    float relief(vec2 p) { vec3 h = loops(p); return 2.4 * h.x + 1.9 * h.z; }` },

  // Hand-woven wool: rows of slanted stitches that lean left and right in turn, in yarn that is never quite one gray.
  wool: { size: 1024, glsl: /* glsl */`
    const vec2 COUNT = vec2(20.0, 32.0);
    vec4 stitch(vec2 p) {
      p += vec2(0.0035, 0.0022) * vec2(noise(p, vec2(7.0, 5.0), 1), noise(p, vec2(6.0, 9.0), 2));
      float row = floor(p.y * COUNT.y);
      float lean = mod(row, 2.0) * 2.0 - 1.0;
      float fy = fract(p.y * COUNT.y);
      float x = p.x * COUNT.x + lean * (fy - 0.5) * 0.85;
      float fx = fract(x);
      float h = sqrt(max(0.0, 1.0 - pow(abs(fx - 0.5) * 2.0, 2.4))) * sqrt(max(0.0, 1.0 - pow(abs(fy - 0.5) * 2.0, 2.8)));
      vec3 r = rnd(ivec2(int(floor(x)), int(row)), ivec2(COUNT), 3);
      return vec4(h, r.x, fx, r.y);
    }
    vec4 tone(vec2 p) {
      vec4 s = stitch(p);
      float strand = noise(vec2(p.x + p.y * 0.4, p.y), vec2(170.0, 60.0), 4);
      float cloud = noise(p, vec2(2.0, 6.0), 5);
      vec3 c = mix(ink(158.0, 149.0, 136.0), ink(206.0, 197.0, 182.0), clamp(0.5 + 0.26 * (s.y - 0.5) + 0.2 * strand + 0.05 * cloud, 0.0, 1.0));
      return vec4(c * mix(0.58, 1.0, smoothstep(0.0, 0.7, s.x)), 0.5);
    }
    float relief(vec2 p) { vec4 s = stitch(p); return 1.9 * s.x + 0.14 * noise(vec2(p.x + p.y * 0.4, p.y), vec2(170.0, 60.0), 4) + 0.2 * s.w; }` },

  // Bronze beaten by hand: every blow of the hammer leaves a shallow hollow, and they meet in soft edges.
  beaten: { size: 512, glsl: /* glsl */`
    vec4 tone(vec2 p) {
      vec3 a = pebbles(p, vec2(9.0), 1);
      float cloud = noise(p, vec2(3.0), 2) + 0.5 * noise(p, vec2(9.0), 3);
      return vec4(vec3(0.93, 0.915, 0.9) * (0.94 + 0.05 * a.z + 0.05 * cloud), 0.5 - 0.12 * cloud);
    }
    float relief(vec2 p) {
      p += 0.006 * vec2(noise(p, vec2(8.0), 4), noise(p, vec2(8.0), 5));
      float a = pebbles(p, vec2(9.0), 1).x;
      return 1.7 * a * a + 0.03 * noise(p, vec2(120.0), 6);
    }` },

  // Brushed along u. The very first pixels are plain, for everything that is not brushed.
  plain: { size: 512, glsl: /* glsl */`
    vec4 tone(vec2 p) {
      float s = 0.6 * noise(p, vec2(3.0, 210.0), 1) + 0.5 * noise(p, vec2(7.0, 120.0), 2) + 0.3 * noise(p, vec2(2.0, 24.0), 3);
      float on = step(3.0 / pixels, max(p.x, p.y));
      return vec4(vec3(mix(1.0, clamp(0.94 + 0.08 * s, 0.0, 1.0), on)), 0.5 + 0.2 * s * on);
    }` },
};
/** uv of the plain pixels. */
export const BLANK = 1.5 / 512;

/** Returns { walnut: { map, normalMap }, stone, split, hide, boucle, wool, beaten, plain }. */
export function paintPatterns(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const camera = new THREE.Camera();
  const before = renderer.getRenderTarget();
  const out = {};
  const draw = (name, { size, glsl }, normal) => {
    const target = new THREE.WebGLRenderTarget(size, size, {
      colorSpace: normal ? THREE.NoColorSpace : THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
      minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, depthBuffer: false,
    });
    quad.material = new THREE.ShaderMaterial({
      uniforms: { metres: { value: new THREE.Vector2(...TILE[name]) }, pixels: { value: size } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: kit + glsl + (normal ? /* glsl */`
        void main() {
          float e = 1.0 / pixels;
          vec2 g = vec2(relief(vUv + vec2(e, 0.0)) - relief(vUv - vec2(e, 0.0)), relief(vUv + vec2(0.0, e)) - relief(vUv - vec2(0.0, e))) / (2000.0 * e * metres);
          g *= metres / min(metres.x, metres.y); // three.js measures both directions with the longer ruler
          gl_FragColor = vec4(normalize(vec3(-g, 1.0)) * 0.5 + 0.5, 1.0);
        }` : 'void main() { gl_FragColor = tone(vUv); }'),
      depthTest: false, depthWrite: false,
    });
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
    quad.material.dispose();
    return target.texture;
  };
  for (const [name, p] of Object.entries(PATTERNS)) out[name] = { map: draw(name, p), normalMap: p.glsl.includes('float relief') ? draw(name, p, true) : null };
  renderer.setRenderTarget(before);
  quad.geometry.dispose();
  return out;
}
