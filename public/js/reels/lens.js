// What every fake video can use: shapes, a camera, light. The videos are small 3D scenes made of soft shapes that melt into
// each other, which is what the real ones look like too. One pixel is one ray; nothing here is a photo or a film of anybody.
//
// A clip writes `vec2 map(vec3 p)` (distance to the nearest thing, and a number for which thing) and `vec3 film(vec2 p, float t)`
// (the color of a pixel: p.x -0.5625..0.5625, p.y -1..1 from bottom to top, t in seconds, 0..seconds and then again).
export const LENS = /* glsl */`
precision highp float;
#define PI 3.14159265
float T; // the time, for map()
vec2 map(vec3 p);

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

// Shapes: the distance from p, negative inside.
float sphere(vec3 p, float r) { return length(p) - r; }
float ellipsoid(vec3 p, vec3 r) { float k = length(p / r), l = length(p / (r * r)); return k * (k - 1.0) / max(l, 1e-4); }
float capsule(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
/** A capsule that is ra thick at a and rb at b. */
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(ra, rb, h); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float cylinder(vec3 p, float r, float h, float round_) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h) + round_; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - round_; }
float torus(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }
/** Melts two things together (k: how far), and cuts b out of a softly. */
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float carve(float a, float b, float k) { return -melt(-a, b, k); }
vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
/** Melts b into a, and keeps the number of whichever is nearer. */
vec2 meltIn(vec2 a, vec2 b, float k) { return vec2(melt(a.x, b.x, k), a.x < b.x ? a.y : b.y); }

/** The direction of the ray through p. zoom: 1 is wide, 3 is a long lens. */
vec3 ray(vec2 p, vec3 eye, vec3 at, float zoom) { vec3 f = normalize(at - eye), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f); return normalize(p.x * r + p.y * u + zoom * f); }
/** x: how far to the first thing (or -1), y: its number. */
vec2 march(vec3 o, vec3 d, float far) {
  float t = 0.02;
  for (int i = 0; i < 80; i++) { vec2 h = map(o + d * t); if (h.x < 0.0008 * (1.0 + t)) return vec2(t, h.y); t += h.x * 0.9; if (t > far) break; }
  return vec2(-1.0);
}
vec3 normalAt(vec3 p) { vec2 e = vec2(0.0012, -0.0012); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
/** 1 in the light, 0 in the shadow. soft: 4 is very soft, 30 is sharp. */
float shadow(vec3 p, vec3 l, float soft, float far) { float s = 1.0, t = 0.03; for (int i = 0; i < 20; i++) { float h = map(p + l * t).x; s = min(s, soft * h / t); t += clamp(h, 0.025, 0.25); if (s < 0.01 || t > far) break; } s = clamp(s, 0.0, 1.0); return s * s * (3.0 - 2.0 * s); }
/** 1 in the open, less in corners. */
float open_(vec3 p, vec3 n) { float o = 0.0, k = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i); o += (h - map(p + n * h).x) * k; k *= 0.7; } return clamp(1.0 - 2.2 * o, 0.0, 1.0); }
/** The glossy look all of them have. gloss 0..1. key, fill: colors of the main light and of the sky. */
vec3 shade(vec3 color, vec3 n, vec3 d, vec3 l, float lit, float ao, float gloss, vec3 key, vec3 fill) {
  float diff = max(dot(n, l), 0.0) * lit;
  float wrap = max(dot(n, l) * 0.5 + 0.5, 0.0); // light that goes a little way into everything, as in skin and wax
  float spec = pow(max(dot(n, normalize(l - d)), 0.0), mix(12.0, 160.0, gloss)) * mix(0.12, 1.6, gloss) * lit;
  float rim = pow(1.0 - max(dot(n, -d), 0.0), 3.5);
  vec3 c = color * (key * (diff * 0.85 + wrap * wrap * 0.22) + fill * (0.5 + 0.5 * n.y) * ao);
  return c + key * spec + fill * rim * ao * (0.22 + 0.4 * gloss);
}
`;

export const VERTEX = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** The end of every clip: a cheap phone, too much color, dark corners, a file that was saved forty times. */
export const FRAGMENT = (glsl) => `${LENS}
varying vec2 at;
uniform float time, seed;
${/\bvec2\s+map\s*\(/.test(glsl) ? '' : 'vec2 map(vec3 p) { return vec2(1.0); }'}
${glsl}
void main() {
  T = time;
  vec2 p = (at * 2.0 - 1.0) * vec2(0.5625, 1.0);
  vec3 c = clamp(film(p, time), 0.0, 4.0);
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(g), c, 1.18);
  c *= 1.0 - 0.28 * dot(p * vec2(1.2, 0.72), p * vec2(1.2, 0.72));
  c += (hash(at * 913.0 + seed) - 0.5) * 0.03;
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(2.1)), 1.0); // film() is written by eye, the picture is kept in linear light
}`;
