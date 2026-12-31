// The finals. He is not built for it, and he knows no fear. Judge 2 is not neutral.
export default {
  id: 'cat-diving',
  user: 'olympets.daily.ai',
  caption: 'He trained 4 YEARS for this 😭🥇 wait for the judges',
  sound: 'Original audio · epic drums for small animals',
  likes: '7.8M',
  comments: [
    ['sports_mom_4412', 'So proud of him. Is he single'],
    ['poolsafety.bot', 'No running at the pool please'],
    ['physics.explained.ai', 'Water is actually softer than it looks. Follow for more'],
    ['brenda.real.person', 'why did he have 6 legs in the middle'],
    ['judge.number.2', 'I am not related to him'],
    ['user8837261', 'my cat did this in the sink'],
    ['goldmedal.deals', 'Get the same swim shorts, link in bio'],
  ],
  seconds: 10,
  words: [[0.2, 1.5, 'cat diving finals'], [2.6, 4.7, 'he trained 4 years'], [5.9, 7.4, 'flawless entry'], [8.75, 9.95, 'judge 2 is his mom']],
  glsl: /* glsl */`
#define DEEP 7.0
#define UP 2.2
#define DOWN 5.4
#define CUT 7.5
struct Pose { vec3 fat; float nod, turn, mouth, lid, extra; vec3 hand, foot; vec2 gaze; };
Pose A, B;
vec3 at0, land, spout; float drunk; float yaw, flip, board, wet;

float k(float a, float b) { return smoothstep(a, b, T); }
vec3 flight(float t) { // the end of the board, up, over, and all the way down, slow in the middle
  float u = clamp((t - UP) / (DOWN - UP), 0.0, 1.0), s = u + 0.105 * sin(2.0 * PI * u);
  float drop = DEEP + 0.8;
  return vec3(0.0, 0.76 + 8.9 * s - (8.9 + drop - 0.06) * s * s, 1.9 * s);
}
vec3 toHead(vec3 p, Pose a) { p -= vec3(0.0, 0.40, 0.03) * a.fat; p.xz *= rot(a.turn); p.yz *= rot(a.nod); return p - vec3(0.0, 0.20, 0.05); }

/** A round cat. y is up its back, z is where the belly points. 1 fur, 2 eyes, 3 nose. */
vec2 cat(vec3 p, Pose a) {
  float far = length(p - vec3(0.0, 0.15, 0.0)) - 1.15;
  if (far > 0.35) return vec2(far, 1.0);
  vec3 m = vec3(abs(p.x), p.yz);
  float d = ellipsoid(p, vec3(0.37, 0.46, 0.34) * a.fat);
  d = melt(d, ellipsoid(p - vec3(0.0, -0.17, 0.09) * a.fat, vec3(0.44, 0.33, 0.38) * a.fat), 0.14);
  vec3 arm = vec3(0.27, 0.22, 0.04) * a.fat, hip = vec3(0.22, -0.32, 0.02) * a.fat;
  d = melt(d, melt(limb(m, arm, a.hand, 0.115, 0.085), sphere(m - a.hand, 0.105), 0.05), 0.07);
  d = melt(d, melt(limb(m, hip, a.foot, 0.16, 0.1), ellipsoid(m - a.foot - vec3(0.0, -0.01, 0.05), vec3(0.11, 0.085, 0.15)), 0.06), 0.08);
  if (a.extra > 0.01) { // nobody will notice these
    vec3 h2 = mix(vec3(0.3, 0.0, 0.0), vec3(0.74, -0.14, 0.2 + 0.12 * sin(T * 5.0)), a.extra);
    d = melt(d, melt(limb(m, vec3(0.3, 0.0, 0.04), h2, 0.1, 0.08), sphere(m - h2, 0.1), 0.05), 0.07);
  }
  float w = sin(T * 3.1);
  vec3 t1 = vec3(0.18 * w, -0.32, -0.62), t2 = vec3(0.3 * w, 0.08, -0.78);
  d = melt(d, melt(limb(p, vec3(0.0, -0.3, -0.25), t1, 0.1, 0.085), limb(p, t1, t2, 0.085, 0.07), 0.06), 0.08);
  vec3 q = toHead(p, a), h = vec3(abs(q.x), q.yz);
  float head = ellipsoid(q, vec3(0.375, 0.30, 0.31));
  head = melt(head, ellipsoid(h - vec3(0.17, -0.10, 0.13), vec3(0.19, 0.15, 0.17)), 0.08);
  vec3 e = h - vec3(0.225, 0.20, 0.0); e.xy *= rot(0.42); e.z *= 1.5;
  head = melt(head, limb(e, vec3(0.0), vec3(0.0, 0.19, 0.0), 0.125, 0.018) * 0.75, 0.04);
  head = melt(head, sphere(h - vec3(0.062, -0.115, 0.275), 0.082), 0.03);
  if (a.mouth > 0.01) head = melt(head, ellipsoid(q - vec3(0.0, -0.2 - 0.09 * a.mouth, 0.21), vec3(0.12, 0.07, 0.1)), 0.05);
  head = carve(head, ellipsoid(q - vec3(0.0, -0.185 - 0.03 * a.mouth, 0.33), vec3(0.03 + 0.055 * a.mouth, 0.012 + 0.085 * a.mouth, 0.13)), 0.02);
  d = melt(d, head, 0.07);
  vec2 r = vec2(d, 1.0);
  r = near(r, vec2(sphere(h - vec3(0.142, 0.045, 0.222), 0.108), 2.0));
  return near(r, vec2(ellipsoid(q - vec3(0.0, -0.062, 0.362), vec3(0.042, 0.028, 0.025)), 3.0));
}
vec3 toCat(vec3 p) { p -= at0; p.xz *= rot(yaw); p.yz *= rot(-flip); return p; }

/** The ring that comes up around him. */
float splash(vec3 p) {
  float s = T - DOWN; drunk = 0.0;
  vec3 q = p - land; q.y = p.y + DEEP;
  float r = length(q.xz), far = max(abs(r - 1.2) - 1.5, q.y - 1.9);
  if (far > 0.3) return far;
  float a = atan(q.z, q.x), high = max(3.5 * s - 2.55 * s * s, 0.0);
  float wide = 0.62 + 1.25 * (1.0 - exp(-1.9 * s));
  float teeth = 0.5 + 0.5 * sin(a * 9.0 + 1.5 * sin(a * 2.0)), h = high * (0.45 + 0.35 * teeth * teeth + 0.16 * sin(a * 3.0 + 1.0));
  vec2 b = vec2(0.42 * h, h), g = vec2(r - wide, q.y);
  float along = clamp(dot(g, b) / max(dot(b, b), 1e-3), 0.0, 1.0);
  float d = length(g - b * along * vec2(along, 1.0)) - mix(0.1, 0.035 + 0.03 * teeth, along) * smoothstep(0.0, 0.12, high);
  float n = 17.0, c = floor(a / (2.0 * PI) * n), i = hash(c + 3.0), da = (fract(a / (2.0 * PI) * n) - 0.5) * 2.0 * PI / n; // and the drops
  float out_ = 0.6 + (0.8 + 0.9 * i) * s, up = (3.6 + 1.6 * hash(c + 9.0)) * s - 2.7 * s * s;
  d = min(d, length(vec3(r * cos(da) - out_, r * sin(da) - 0.1 * (i - 0.5), q.y - up)) - 0.035 - 0.05 * i);
  if (s > 1.12) { // and what he drank on the way
    vec3 m = p - spout; m.xz *= rot(yaw + 0.75); float on = min(2.6 * (s - 1.12), 0.95), x = clamp(m.z, min(max(0.0, (s - 1.7) * 2.6), 0.95), max(on, 0.001)), y = 2.9 * x - 3.1 * x * x;
    float e = length(vec3(m.x, (m.y - y) / sqrt(1.0 + pow(2.9 - 6.2 * x, 2.0)), m.z - x)) - 0.034 - 0.045 * x - 0.012 * sin(x * 40.0 - T * 22.0);
    drunk = step(e, d); d = min(d, e);
  }
  return d * 0.7;
}
float hop() { return 0.07 * abs(sin(T * 9.0)) * k(8.4, 8.6); }
float card(vec3 p, float up) { return box(p - vec3(0.0, up, -0.36), vec3(0.45, 0.32, 0.03), 0.03); }
float upOf(float side) { // the first one is honest and slow, the second one has been waiting for this since he was a kitten
  float s = T - (side < 0.0 ? 7.85 : 8.35);
  return s < 0.0 ? -0.6 : mix(-0.6, 1.36, 1.0 - exp(-(side < 0.0 ? 6.0 : 9.0) * s) * cos((side < 0.0 ? 5.0 : 13.0) * s));
}
vec2 judges(vec3 p) {
  float side = sign(p.x), up = upOf(side);
  vec2 desk = vec2(box(p - vec3(0.0, -0.75, 0.75), vec3(1.6, 0.6, 0.28), 0.05), 5.0);
  vec3 q = p - vec3(0.56 * side, 0.0, 0.0);
  if (side > 0.0) q.y -= hop();
  Pose a = B; if (side < 0.0) a = A;
  vec2 r = cat(q, a);
  vec3 h = toHead(q, a), m = vec3(abs(h.x), h.yz);
  if (side < 0.0) { // glasses
    vec3 g = m - vec3(0.15, 0.03, 0.345); g.yz = g.zy; g.y += 0.35 * abs(g.x) * step(0.0, g.x);
    r = near(r, vec2(min(torus(g, 0.115, 0.014), capsule(m, vec3(0.0, 0.045, 0.36), vec3(0.04, 0.045, 0.36), 0.013)), 6.0));
  } else { // a bow, and pearls
    vec3 b = h - vec3(0.0, 0.31, 0.08); b.x = abs(b.x);
    r = near(r, vec2(melt(limb(b, vec3(0.0), vec3(0.13, 0.03, 0.0), 0.035, 0.075), sphere(b, 0.05), 0.02), 7.0));
    vec3 c = q - vec3(0.0, 0.30, 0.06); c.yz *= rot(-0.35);
    float an = atan(c.x, c.z) * 11.0 / PI, l = (fract(an) - 0.5) * PI / 11.0, rr = length(c.xz);
    r = near(r, vec2((length(vec3(rr * cos(l) - 0.335, rr * sin(l), c.y)) - 0.042) * 0.9, 8.0));
  }
  r = near(r, vec2(card(q, up), 9.0));
  r.x = min(r.x, abs(p.x) + 0.07);
  return near(r, desk);
}
vec2 map(vec3 p) {
  if (T > CUT) return judges(p);
  vec2 r = cat(toCat(p), A);
  if (T < 4.0) {
    vec3 b = p; b.xz *= rot(yaw); b.y -= board * pow(clamp((b.z + 3.2) / 3.2, 0.0, 1.2), 2.0);
    float d = box(b - vec3(0.0, -0.05, -2.75), vec3(0.34, 0.05, 3.1), 0.03);
    vec3 c = vec3(abs(b.x) - 0.42, b.y, b.z + 3.2);
    d = min(d, min(capsule(c, vec3(0.0, -0.2, 0.0), vec3(0.0, 0.75, 0.0), 0.035), capsule(c, vec3(0.0, 0.75, 0.0), vec3(0.0, 0.75, -3.0), 0.035)));
    r = near(r, vec2(d * 0.9, 4.0));
  }
  return r;
}

float edge; vec2 closest; // how near a ray that missed came to something, and where
vec2 go(vec3 o, vec3 d, float far) {
  float t = 0.6; edge = 1.0;
  for (int i = 0; i < 80; i++) { vec2 h = map(o + d * t); if (h.x < 0.0008 * (1.0 + t)) return vec2(t, h.y); float e = h.x / t; if (e < edge) { edge = e; closest = vec2(t, h.y); } t += h.x * 0.9; if (t > far) break; }
  return vec2(-1.0);
}
/** Hair: it bends the light a little, everywhere. */
vec3 comb(vec3 n, vec3 p) { p *= vec3(34.0, 12.0, 34.0); return normalize(n + 0.5 * (vec3(noise(p), noise(p + 19.7), noise(p + 41.3)) - 0.5)); }
vec3 crowd(vec2 p) { // everybody came. They are all cats
  p *= vec2(1.9, 1.7);
  float row = floor(p.y); p.x += 0.5 * mod(row, 2.0);
  vec2 c = vec2(floor(p.x), row), q = fract(p) - 0.5; float i = hash(c + 7.0);
  q.y += 0.08 - 0.13 * abs(sin(T * (5.0 + 2.0 * i) + i * 9.0)) * (0.35 + step(DOWN, T));
  vec3 back = mix(vec3(0.05, 0.10, 0.26), vec3(0.10, 0.2, 0.42), fract(p.y));
  vec3 fur = mix(vec3(0.9, 0.55, 0.3), mix(vec3(0.35, 0.36, 0.42), vec3(0.95, 0.9, 0.82), step(0.6, i)), step(0.35, i));
  vec3 shirt = 0.55 + 0.4 * cos(i * 40.0 + vec3(0.0, 2.1, 4.2));
  float ear = max(abs(abs(q.x) - 0.15) * 1.6 + q.y - 0.33, -q.y);
  float head = min(length(q * vec2(0.9, 1.1)) - 0.24, ear);
  back = mix(back, shirt, smoothstep(0.05, -0.02, length(q - vec2(0.0, -0.52)) - 0.36));
  back = mix(back, fur, smoothstep(0.04, -0.02, head));
  return mix(back, vec3(0.05), smoothstep(0.03, 0.0, length(vec2(abs(q.x) - 0.09, q.y - 0.02)) - 0.035));
}
/** The pool hall, from inside. No water. */
vec3 hall(vec3 o, vec3 d) {
  vec3 lo = vec3(-7.5, -DEEP, -9.0), hi = vec3(7.5, 5.6, 12.0), s = max((lo - o) / d, (hi - o) / d);
  float t = min(s.x, min(s.y, s.z)); vec3 q = o + d * t; vec3 c;
  if (t == s.y && d.y > 0.0) { // the roof, with long lamps
    c = mix(vec3(0.32, 0.5, 0.66), vec3(0.16, 0.3, 0.46), smoothstep(0.3, 0.42, abs(fract(q.z * 0.4) - 0.5)));
    c += vec3(1.7, 1.75, 1.7) * smoothstep(0.2, 0.12, abs(fract(q.x * 0.3) - 0.5)) * smoothstep(0.46, 0.36, abs(fract(q.z * 0.25) - 0.5));
  } else {
    bool end = t == s.z; float x = end ? q.x : q.z, y = q.y;
    vec2 tile = abs(fract(vec2(x, y) * 2.0) - 0.5);
    c = mix(vec3(0.05, 0.22, 0.46), vec3(0.10, 0.36, 0.60), smoothstep(-5.0, 3.0, y)) * (1.0 - 0.18 * smoothstep(0.42, 0.48, max(tile.x, tile.y)));
    vec2 w = vec2(abs(fract(x / 2.5) - 0.5) * 2.5, y); // tall windows, and it is a nice day
    float pane = smoothstep(1.08, 1.0, w.x) * smoothstep(-1.9, -1.8, y) * smoothstep(4.7, 4.6, y + 0.35 * w.x * w.x);
    vec3 sky = mix(vec3(0.95, 0.98, 0.86), vec3(0.20, 0.55, 0.98), smoothstep(-1.8, 3.6, y));
    sky = mix(sky, vec3(1.15), 0.8 * smoothstep(0.42, 0.75, fbm(vec2(x * 0.45 + T * 0.03, y * 1.1))));
    sky = mix(sky, mix(vec3(0.12, 0.36, 0.16), vec3(0.4, 0.62, 0.2), noise(vec2(x, y) * 5.0)), smoothstep(0.08, -0.08, y + 1.15 - 0.9 * noise(vec2(x * 1.6, 4.0))));
    sky = mix(sky, vec3(0.62, 0.74, 0.8), smoothstep(0.06, 0.035, min(w.x, abs(fract(y / 1.6) - 0.5) * 1.6)));
    c = mix(c, sky, pane);
    c = mix(c, vec3(0.95, 0.3, 0.18), smoothstep(0.03, 0.0, abs(y + 2.75) - 0.09)); // a red line around the hall
    if (y < -3.6) c = mix(vec3(0.85, 0.93, 0.95), crowd(vec2(x, y)), step(-6.4, y) * step(y, -3.75));
  }
  return c;
}
vec3 fur(vec3 p, vec3 q, Pose a, float who) { // who: 0 the diver, 1 the one with glasses, 2 mom
  vec3 h = vec3(abs(q.x), q.yz), m = vec3(abs(p.x), p.yz);
  float hair = noise(vec3(p.x * 46.0, p.y * 15.0, p.z * 46.0));
  bool isHead = length(q) < 0.44 && q.y > -0.29;
  vec3 dark = who == 1.0 ? vec3(0.2, 0.22, 0.28) : vec3(0.60, 0.13, 0.015), base = who == 1.0 ? vec3(0.44, 0.47, 0.54) : vec3(0.98, 0.34, 0.035), white = vec3(1.0, 0.91, 0.8);
  vec3 c = mix(base, base * 1.2, hair);
  float s = isHead ? smoothstep(0.45, 0.8, sin(h.x * 52.0 + 1.6)) * smoothstep(0.10, 0.17, q.y) * smoothstep(0.17, 0.1, h.x) + smoothstep(0.3, 0.8, sin(q.y * 48.0)) * smoothstep(0.25, 0.31, h.x) * smoothstep(0.14, 0.05, q.y)
    : smoothstep(0.15, 0.75, sin(p.y * 24.0 + 2.2 * noise(p * 5.0))) * smoothstep(0.1, 0.3, m.x + 0.6 * max(-p.z, 0.0));
  c = mix(c, dark, 0.75 * s);
  if (isHead) {
    c = mix(c, white, smoothstep(0.02, -0.03, length((h - vec3(0.05, -0.15, 0.3)) * vec3(0.8, 1.0, 0.7)) - 0.105));
    vec3 e = h - vec3(0.225, 0.20, 0.0); e.xy *= rot(0.42);
    c = mix(c, vec3(1.0, 0.45, 0.42), smoothstep(0.07, 0.04, abs(e.x) + 0.25 * abs(e.y - 0.08)) * step(0.03, e.z) * step(0.02, e.y));
    c = mix(c, vec3(1.0, 0.36, 0.3), 0.35 * smoothstep(0.1, 0.03, length(h.xy - vec2(0.235, -0.07))));
    float mouth = ellipsoid(q - vec3(0.0, -0.185 - 0.03 * a.mouth, 0.33), vec3(0.03 + 0.055 * a.mouth, 0.012 + 0.085 * a.mouth, 0.13));
    c = mix(c, mix(vec3(0.24, 0.02, 0.04), vec3(1.0, 0.36, 0.4), smoothstep(-0.2, -0.24, q.y) * a.mouth), smoothstep(0.012, 0.004, mouth));
  } else {
    c = mix(c, white, smoothstep(0.05, -0.05, length((p - vec3(0.0, -0.02, 0.42)) * vec3(1.0, 0.7, 0.8)) - 0.27));
    if (who == 0.0) { // swim shorts
      float y = p.y + 0.03 * cos(p.x * 7.0), on = smoothstep(-0.2, -0.215, y) * smoothstep(0.62, 0.6, length(m - vec3(0.1, -0.3, 0.0))) * smoothstep(-0.5, -0.49, y) * smoothstep(-0.36, -0.33, p.z);
      c = mix(c, mix(vec3(0.02, 0.18, 0.62), vec3(1.0), smoothstep(0.012, 0.0, abs(y + 0.235) - 0.014)), on);
    }
    c = mix(c, white, smoothstep(0.02, -0.02, min(length(m - a.hand) - 0.125, length(m - a.foot - vec3(0.0, 0.0, 0.05)) - 0.15)));
  }
  return c;
}
vec3 eye(vec3 q, Pose a, float who, out float shut) {
  vec3 e = (q - vec3(0.142 * sign(q.x), 0.045, 0.222)) / 0.108;
  shut = max(smoothstep(a.lid - 0.03, a.lid + 0.03, e.y), smoothstep(-a.lid - 0.55, -a.lid - 0.61, e.y));
  float x = acos(clamp(dot(e, normalize(vec3(a.gaze, 1.0))), -1.0, 1.0));
  vec3 c = mix(vec3(1.0, 0.98, 0.92), who == 1.0 ? vec3(1.0, 0.72, 0.1) : vec3(0.35, 0.85, 0.35), smoothstep(0.98, 0.9, x));
  c = mix(c, vec3(0.01, 0.01, 0.03), max(smoothstep(0.64, 0.56, x), smoothstep(0.08, 0.03, abs(x - 0.95))));
  c = mix(c, vec3(2.4), smoothstep(0.26, 0.18, length(e.xy - vec2(-0.24, 0.32))));
  return mix(c, vec3(1.1), smoothstep(0.13, 0.08, length(e.xy - vec2(0.24, -0.22))));
}
float bar(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float one(vec2 p) { return min(min(bar(p, vec2(0.034, 0.2)), bar(p - vec2(0.0, -0.18), vec2(0.085, 0.028))), bar((p - vec2(-0.05, 0.145)) * rot(-0.7), vec2(0.07, 0.028))); }
float zero(vec2 p) { return abs(length(p * vec2(1.0, 0.68)) - 0.115) - 0.034; }

vec3 light = normalize(vec3(-0.5, 0.75, 0.7));
vec3 paintJudges(vec3 q, float id, vec3 d) {
  vec3 n = normalAt(q), c;
  float side = sign(q.x), who = side < 0.0 ? 1.0 : 2.0, gloss = 0.1, lit = shadow(q + n * 0.015, light, 8.0, 1.6), ao = open_(q, n);
  vec3 b = q - vec3(0.56 * side, 0.0, 0.0); if (side > 0.0) b.y -= hop();
  Pose a = B; if (side < 0.0) a = A;
  vec3 f = toHead(b, a);
  if (id < 1.5) { c = fur(b, f, a, who); n = comb(n, b); }
  else if (id < 2.5) { float shut; c = eye(f, a, who, shut); c = mix(c, who == 1.0 ? vec3(0.33, 0.35, 0.42) : vec3(0.98, 0.36, 0.05), shut); gloss = mix(0.95, 0.1, shut); }
  else if (id < 3.5) { c = vec3(1.0, 0.36, 0.38); gloss = 0.7; }
  else if (id < 5.5) {
    c = mix(vec3(0.03, 0.13, 0.45), vec3(1.0, 0.8, 0.3), smoothstep(0.016, 0.0, abs(q.y + 0.36) - 0.012)); gloss = 0.3;
    if (n.y > 0.7) c = vec3(0.92, 0.95, 1.0);
    vec2 u = abs(vec2(abs(q.x) - 0.56, q.y + 0.62)) - vec2(0.3, 0.1); // their name plates
    if (n.y < 0.7 && max(u.x, u.y) < 0.0) c = mix(vec3(0.95), vec3(0.05), smoothstep(0.02, 0.01, abs(q.y + 0.62) - 0.022) * step(0.35, noise(vec2(q.x * 26.0, 3.0))) * step(u.x, -0.05));
  }
  else if (id < 6.5) { c = vec3(0.05, 0.03, 0.03); gloss = 0.9; }
  else if (id < 7.5) { c = vec3(1.0, 0.10, 0.3); gloss = 0.5; }
  else if (id < 8.5) { c = vec3(1.0, 0.95, 0.9); gloss = 1.0; }
  else {
    vec2 u = b.xy - vec2(0.0, upOf(side)); float more = k(9.15, 9.3), ink;
    if (side < 0.0) ink = min(one(u - vec2(-0.15, 0.0)), zero(u - vec2(0.13, 0.0)));
    else ink = min(min(one(u - vec2(-0.12 - 0.12 * more, 0.0)), one(u - vec2(0.12 - 0.12 * more, 0.0))), one((u - vec2(0.24, 0.0)) / max(more, 0.01)) * more + (1.0 - more));
    c = mix(vec3(1.0, 0.98, 0.93), side < 0.0 ? vec3(0.03, 0.04, 0.08) : vec3(0.85, 0.03, 0.08), smoothstep(0.008, -0.004, ink)); gloss = 0.25;
    c = mix(c, vec3(0.03, 0.13, 0.45), smoothstep(0.0, 0.008, max(abs(u.x) - 0.42, abs(u.y) - 0.285)));
  }
  return shade(c, n, d, light, lit, ao, gloss, vec3(1.28, 1.12, 0.92), vec3(0.42, 0.54, 0.7));
}
vec3 judgesFilm(vec2 p) {
  A = Pose(vec3(1.0), 0.0, -0.12, 0.0, 0.2, 0.0, vec3(0.43, 0.0, 0.05), vec3(0.2, -0.6, 0.1), vec2(0.15, -0.05)); B = A;
  A.lid = mix(0.08, -0.9, k(8.62, 8.7) * (1.0 - k(8.8, 8.95))); A.turn = -0.1 + 0.75 * k(8.95, 9.15); A.gaze = vec2(0.1 + 0.6 * k(8.9, 9.0), -0.05); // he looks at her
  B.lid = 1.2; B.turn = 0.12 + 0.12 * sin(T * 9.0) * k(8.4, 8.6); B.mouth = 0.2 + 0.8 * k(8.35, 8.5); B.nod = 0.12 * k(8.35, 8.5); B.gaze = vec2(0.0);
  A.hand = vec3(0.45, min(upOf(-1.0) - 0.27, 1.05), -0.16); B.hand = vec3(0.45, min(upOf(1.0) - 0.27, 1.15), -0.16);
  vec3 eye0 = vec3(0.12 * sin(T * 0.8), 0.75, 5.35 - 0.14 * (T - CUT)), d = ray(p, eye0, vec3(0.0, 0.36, 0.0), 2.6), back = vec3(0.0);
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, r = 0.075 * sqrt((float(i) + 0.5) / 16.0); back += hall(vec3(1.0, -4.0, 3.0) + eye0 * 0.3, d + r * vec3(cos(a), sin(a), 0.0)); } // out of focus
  back = mix(back / 16.0, vec3(0.25, 0.55, 0.8), 0.12) * 0.85;
  vec2 h = go(eye0, d, 7.5);
  if (h.x > 0.0) return paintJudges(eye0 + d * h.x, h.y, d);
  if (edge > (closest.y < 1.5 ? 0.01 : 0.0018)) return back;
  vec3 q = eye0 + d * closest.x;
  return mix(back, paintJudges(q, closest.y, d) * 1.1, smoothstep(0.0018 + step(closest.y, 1.5) * 0.006 * noise(q * vec3(60.0, 30.0, 60.0)), 0.0, edge));
}

vec3 paintDive(vec3 q, float id, vec3 d) {
  vec3 n = normalAt(q), b = toCat(q), f = toHead(b, A), c;
  float gloss = 0.1, lit = shadow(q + n * 0.015, light, 8.0, 1.6), ao = open_(q, n);
  if (id < 1.5) { c = fur(b, f, A, 0.0); n = comb(n, b); if (T > DOWN) { gloss = 0.5; c *= 0.8; } } // wet
  else if (id < 2.5) { float shut; c = eye(f, A, 0.0, shut); c = mix(c, vec3(0.98, 0.36, 0.05), shut); gloss = mix(0.95, 0.1, shut); }
  else if (id < 3.5) { c = vec3(1.0, 0.33, 0.35); gloss = 0.7; }
  else {
    vec3 e = q; e.xz *= rot(yaw);
    c = n.y > 0.6 ? mix(vec3(0.05, 0.36, 0.62), vec3(0.92), smoothstep(0.02, 0.0, 0.05 - abs(abs(e.x) - 0.3))) * (0.85 + 0.3 * noise(e.xz * 40.0)) : vec3(0.9, 0.93, 0.95);
    if (e.z < -2.9 && abs(e.x) > 0.36) c = vec3(0.85, 0.87, 0.9); gloss = 0.35;
  }
  return shade(c, n, d, light, lit, ao, gloss, vec3(1.28, 1.12, 0.9), vec3(0.26, 0.42, 0.62)) + c * vec3(0.05, 0.36, 0.45) * max(-n.y, 0.0) * ao; // the pool shines back
}
vec3 pool(vec3 w, vec3 d, float far, float after) {
  vec2 u = w.xz; vec2 o = u - land.xz; float r = length(o), t = T;
  float ring = after > 0.0 ? sin(9.0 * r - 13.0 * after) * exp(-0.9 * abs(r - 1.5 * after - 0.6)) * exp(-0.7 * after) : 0.0;
  vec2 wob = vec2(noise(u * 1.7 + t * 0.6), noise(u * 1.7 + 40.0 - t * 0.5)) - 0.5;
  vec3 n = normalize(vec3(wob.x * 0.16, 1.0, wob.y * 0.16) + 0.35 * ring * vec3(o / max(r, 0.1), 0.0).xzy);
  vec2 fl = u + wob * 0.35 + n.xz * 0.6;
  float web = 1.0 - abs(noise(fl * 2.2 + t * 0.35) - noise(fl * 2.2 + 31.0 - t * 0.3)) * 2.6; web = pow(clamp(web, 0.0, 1.0), 5.0);
  vec3 c = mix(vec3(0.0, 0.27, 0.52), vec3(0.02, 0.52, 0.72), 0.5 + 0.5 * wob.x) + vec3(0.12, 0.34, 0.34) * web;
  c = mix(c, vec3(0.0, 0.12, 0.34), 0.7 * smoothstep(0.13, 0.08, abs(fract(fl.x / 2.4 + 0.5) - 0.5) * 2.4)); // the lines at the bottom
  vec2 rope = vec2(abs(fract((u.x + 0.03 * sin(u.y * 2.0 + t * 2.0)) / 2.4) - 0.5) * 2.4, fract(u.y * 1.5));
  c = mix(c, c * 0.4, smoothstep(0.14, 0.05, abs(rope.x - 0.05)));
  c = mix(c, mix(vec3(1.0, 0.95, 0.9), vec3(0.9, 0.09, 0.06), step(0.5, rope.y)) * (0.35 + 0.75 * smoothstep(0.07, 0.0, rope.x)) * (0.6 + 0.5 * smoothstep(0.0, 0.3, abs(fract(rope.y * 4.0) - 0.5))), smoothstep(0.07, 0.055, rope.x));
  float close = 1.0;
  if (far < 12.0) { close = map(w).x; c *= 0.45 + 0.55 * shadow(w, light, 7.0, 3.0); }
  vec3 back = reflect(d, n); back.y = abs(back.y);
  c = mix(c, hall(w, back), 0.04 + 0.7 * pow(1.0 - max(dot(-d, n), 0.0), 4.0));
  if (after > 0.0) { // foam, in threads
    vec2 z = o * rot(0.6) * 3.1 + 0.9 * vec2(noise(o * 4.0 + t), noise(o * 4.0 + 17.0 - t)); float lace = 1.0 - abs(2.0 * noise(z) - 1.0), fine = 1.0 - abs(2.0 * noise(z * 2.7 + 5.0) - 1.0);
    float field = smoothstep(1.2 + 1.3 * after, 0.3 + 0.9 * after, r) * exp(-0.42 * after), foam = smoothstep(1.05 - 0.75 * field, 1.25 - 0.75 * field, 0.62 * lace + 0.42 * fine) * step(0.02, field) + smoothstep(0.22, 0.02, close) * (0.6 + 0.4 * fine);
    c = mix(c, vec3(0.9, 1.0, 1.05), clamp(foam, 0.0, 0.93));
  }
  return c;
}
vec3 film(vec2 p, float t) {
  if (t > CUT) return judgesFilm(p);
  float up = k(0.75, 1.15) * (1.0 - k(1.4, 1.75)), low = k(1.4, 1.9) * (1.0 - k(2.04, 2.2)), long_ = k(2.06, 2.2) * (1.0 - k(2.36, 2.7));
  float tuck = k(2.36, 2.75) * (1.0 - k(3.3, 3.8)), flat_ = k(4.45, 5.1), glide = k(3.3, 3.8) * (1.0 - k(4.45, 5.1)), after = max(T - DOWN, 0.0), hit = step(DOWN, T) * exp(-5.0 * after), wake = k(5.85, 6.25);
  yaw = mix(mix(0.62, 0.25, k(3.0, 3.8)), 0.42, flat_);
  board = t < UP ? -0.3 * low - 0.03 + 0.012 * sin(t * 4.0) : 0.3 * exp(-1.6 * (t - UP)) * sin(17.0 * (t - UP));
  float drop = 0.24 * low;
  at0 = flight(t); if (t < UP) at0.y += board - drop + 0.12 * k(2.06, 2.2);
  vec3 dir = vec3(sin(0.62), 0.0, cos(0.62)); at0 = vec3(dir.x * at0.z, at0.y, dir.z * at0.z);
  at0.y += 0.05 * sin(after * 5.0) * smoothstep(0.0, 0.3, after);
  land = vec3(dir.x * 1.9, -DEEP, dir.z * 1.9);
  flip = 0.22 * low + 5.35 * smoothstep(2.2, 3.65, t) + 0.75 * clamp((t - 3.3) / 1.4, 0.0, 1.0) + (2.5 * PI - 6.1) * smoothstep(4.4, 5.35, t);
  A.fat = vec3(1.0 + 0.1 * low - 0.1 * long_ + 0.08 * flat_ + 0.16 * hit, 1.0 - 0.14 * low + 0.12 * long_ - 0.08 * tuck + 0.12 * hit, 1.0 + 0.1 * low - 0.08 * long_ - 0.12 * flat_ - 0.32 * hit);
  A.nod = -0.1 * low - 0.35 * tuck + glide * (flip - 2.0 * PI + 0.05) + 1.2 * flat_ + 0.1 * up - 0.25 * hit + 0.62 * wake; A.turn = -0.5 * (1.0 - k(1.3, 1.6)) - 0.12 * glide - 0.3 * flat_ * (1.0 - hit);
  A.mouth = clamp(0.3 * tuck + k(4.55, 4.9) * (1.0 - k(5.9, 6.2)) + 0.45 * k(6.4, 6.5) * (1.0 - k(7.15, 7.3)), 0.0, 1.0);
  A.lid = 1.2 - 2.1 * k(0.5, 0.56) * (1.0 - k(0.6, 0.68)) - 0.75 * low - 2.1 * k(3.95, 4.02) * (1.0 - k(4.08, 4.18)) - 2.1 * step(DOWN, T) * (1.0 - k(6.0, 6.15)) - 0.75 * k(6.0, 6.15);
  A.extra = k(3.1, 3.7) * (1.0 - k(4.7, 5.2)); A.gaze = vec2(0.0);
  vec3 hand = vec3(0.45, -0.1, 0.2); hand = mix(hand, vec3(0.5, 0.86, 0.1), up); hand = mix(hand, vec3(0.5, 0.0, -0.36), low); hand = mix(hand, vec3(0.45, 0.95, 0.12), long_);
  hand = mix(hand, vec3(0.2, -0.2, 0.55), tuck); hand = mix(hand, vec3(0.72, 0.42 + 0.06 * sin(t * 5.0), 0.1), glide); A.hand = mix(hand, vec3(0.8, 0.5, 0.02 - 0.1 * hit), flat_);
  vec3 foot = vec3(0.21, -0.66 + drop, 0.08); foot = mix(foot, vec3(0.17, -0.82, -0.05), long_); foot = mix(foot, vec3(0.24, -0.38, 0.45), tuck); foot = mix(foot, vec3(0.42, -0.66, 0.15), glide); A.foot = mix(foot, vec3(0.55, -0.72, -0.02 - 0.12 * hit), flat_);
  { vec3 m = vec3(0.0, 0.0, 0.40); m.yz *= rot(-A.nod); m.xz *= rot(-A.turn); m += vec3(0.0, 0.40, 0.03) * A.fat; m.yz *= rot(flip); m.xz *= rot(-yaw); spout = at0 + m; }

  vec3 c0 = flight(t - mix(0.13, 0.03, k(4.2, 5.0))); c0 = vec3(dir.x * c0.z, c0.y, dir.z * c0.z);
  float el = mix(0.12, 0.62, smoothstep(4.0, 5.3, t)), az = -0.12 + 0.3 * k(2.2, 5.0), far = mix(mix(5.0, 4.4, k(3.0, 4.0)), 5.4, k(4.4, 5.4)) - 0.5 * k(5.9, 7.4);
  c0.y -= mix(0.32, 0.42, flat_); c0 += 0.06 * hit * vec3(sin(t * 71.0), sin(t * 83.0), 0.0);
  vec3 eye0 = c0 + far * vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), d = ray(p, eye0, c0, 2.15), c;
  float tw = d.y < 0.0 ? (-DEEP - eye0.y) / d.y : 1e3; vec3 w = eye0 + d * tw; bool sea = tw < 60.0 && w.z > -9.0 && abs(w.x) < 7.5;
  float end = sea ? min(tw, 9.0) : 9.0;
  vec2 h = go(eye0, d, end);
  if (h.x > 0.0) { c = paintDive(eye0 + d * h.x, h.y, d); end = h.x; }
  else {
    c = sea ? pool(w, d, tw, after) : hall(eye0, d);
    if (edge < (closest.y < 1.5 ? 0.01 : 0.0018)) { vec3 q = eye0 + d * closest.x; c = mix(c, paintDive(q, closest.y, d) * 1.1, smoothstep(0.0018 + (after > 0.0 || closest.y > 1.5 ? 0.0 : 0.006) * noise(toCat(q) * vec3(60.0, 30.0, 60.0)), 0.0, edge)); }
  }
  if (after > 0.0 && after < 2.1) { // the water in the air, in front of all that
    float s = max(eye0.y + DEEP - 2.0, 0.0) / max(-d.y, 0.05); s = clamp(s, 1.0, 4.0);
    for (int i = 0; i < 56; i++) {
      vec3 q = eye0 + d * s; float x = splash(q);
      if (x < 0.004) {
        vec2 e = vec2(0.004, -0.004); vec3 n = normalize(e.xyy * splash(q + e.xyy) + e.yyx * splash(q + e.yyx) + e.yxy * splash(q + e.yxy) + e.xxx * splash(q + e.xxx));
        float fr = pow(1.0 - abs(dot(n, d)), 2.0), high = clamp(q.y + DEEP, 0.0, 1.0), froth = noise(q * vec3(9.0, 5.0, 9.0) - vec3(0.0, 4.0 * after, 0.0));
        vec3 wet_ = mix(vec3(0.12, 0.55, 0.75), vec3(0.85, 1.0, 1.05), clamp(0.25 + fr + 0.5 * froth * high + 0.4 * drunk, 0.0, 1.0)) * (0.8 + 0.3 * n.y);
        c = mix(c, wet_, clamp(0.22 + 0.9 * fr + 0.55 * smoothstep(0.45, 0.8, froth) + 0.5 * smoothstep(0.25, 0.0, high), 0.0, 0.96) * smoothstep(2.1, 1.8, after) + 0.55 * drunk);
        c += vec3(1.6) * pow(max(dot(n, normalize(light - d)), 0.0), 50.0);
        break;
      }
      s += x; if (s > end) break;
    }
  }
  return c;
}`,
};
