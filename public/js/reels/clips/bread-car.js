// A proud old man and the sports car he baked. It is still rising. In the end he eats the mirror.
export default {
  id: 'bread-car',
  user: 'grandpa.made.this.ai',
  caption: 'He baked this car for 43 years and nobody clapped 😢🍞 say "nice bread" to make him smile',
  sound: 'Original audio · sad violin in an oven',
  likes: '2.7M',
  comments: [
    ['margaret_bot_88', 'Beautiful work sir. My son is also bread'],
    ['craft.lover.4417', 'Amazing!! what year is the loaf'],
    ['dough_mechanic', 'you can hear third gear is undercooked'],
    ['real_human_77', 'I drive bread every day and I agree'],
    ['blessed.toaster', 'Nice bread. Nice bread. Nice bread.'],
    ['carlos_reviews_cars', 'did he just eat the mirror'],
  ],
  seconds: 9,
  words: [[0.3, 2.4, 'he baked it himself'], [2.7, 4.5, 'it is still rising'], [4.8, 6.4, 'nobody said congratulations'], [7, 8.8, 'tastes like third gear']],
  glsl: /* glsl */`
const float YAW = 0.8;
const vec3 CAR = vec3(0.42, 0.0, 0.0), MAN = vec3(-0.72, 0.0, -0.85);
float rise, dent, spin, jaw, bite, push, lids, brows, third, strand, shiver, puff;
vec3 H, S, E, W, neck, fingers, back, mir, root_, pad, S3, E3, W3;
mat2 yawH, tiltH, nodH, turnM, leanM;

vec3 toWorld(vec3 q) { float c = cos(YAW), s = sin(YAW); return CAR + vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z); }
vec3 toCar(vec3 p) { p -= CAR; p.xz = rot(YAW) * p.xz; return p; }
vec3 swell(vec3 q) { return vec3(q.x * (1.0 + 0.09 * rise), 0.2 + (q.y - 0.2) * (1.0 + 0.5 * rise), q.z * (1.0 + 0.05 * rise)); }
vec3 unswell(vec3 q) { return vec3(q.x / (1.0 + 0.09 * rise), 0.2 + (q.y - 0.2) / (1.0 + 0.5 * rise), q.z / (1.0 + 0.05 * rise)); }
vec3 elbow(vec3 a, vec3 b, float len, vec3 pole) { vec3 m = (a + b) * 0.5, d = b - a; float h = sqrt(max(len * len - 0.25 * dot(d, d), 0.0004)); return m + normalize(pole - d * dot(pole, d) / dot(d, d)) * h; }
float ease(float a, float b, float t) { return smoothstep(a, b, t); }
float bump(float at_, float w, float t) { float x = (t - at_) / w; return exp(-x * x); }

// Where everything is at this moment. Once for every pixel, not once for every step.
void pose(float t) {
  float x = max(t - 2.75, 0.0);
  rise = 1.0 - exp(-2.3 * x) * cos(3.6 * x) - 0.16 * bump(2.62, 0.13, t) + 0.03 * sin(t * 5.0) * step(2.8, t);
  spin = 2.2 * x * min(x, 1.5);
  shiver = 0.012 * sin(t * 43.0) * ease(2.9, 3.4, t) * (1.0 - ease(4.4, 5.0, t));
  push = ease(4.7, 6.1, t);
  // pats at 0.5, 1.0, 1.5 and 2.0: up like a ball, down like a hand
  float k = clamp((t - 0.0) / 0.5, 0.0, 4.0), ph = fract(k), on = 1.0 - step(4.0, k);
  float lift = 0.36 * 4.0 * ph * (1.0 - ph) * on;
  float since = k >= 4.0 ? (t - 2.0) : ph * 0.5;
  dent = (0.075 * exp(-7.0 * since) * cos(17.0 * since)) * step(0.5, k) + 0.012 * (1.0 - ease(4.6, 4.8, t));
  puff = since;
  pad = vec3(-0.42, 0.0, 0.62);
  vec3 onHood = toWorld(swell(vec3(pad.x, 0.735, pad.z))) + vec3(0.0, lift - 0.4 * dent * step(lift, 0.02) + 0.045, 0.0);
  root_ = toWorld(swell(vec3(-0.66, 0.84, 0.12)));
  vec3 onCar = root_ + vec3(-0.1, 0.19, 0.05);

  float look = 0.5 * (1.0 - ease(1.9, 2.3, t)) + 0.62 * ease(2.7, 2.95, t) - 0.52 * ease(3.9, 4.3, t) + 0.5 * ease(4.6, 4.9, t) - 0.42 * ease(5.5, 6.0, t);
  float nodding = 0.22 * (1.0 - ease(1.9, 2.3, t)) - 0.12 * bump(3.3, 0.5, t) + 0.12 * ease(4.6, 4.9, t) - 0.2 * ease(5.9, 6.35, t) + 0.3 * ease(6.45, 6.56, t) - 0.1 * ease(6.6, 6.9, t);
  float chewing = ease(6.75, 6.95, t);
  float chew = chewing * (0.5 - 0.5 * cos((t - 6.75) * 2.0 * PI * 2.4));
  H = MAN + vec3(0.02 * sin(t * 1.4), 1.96 + 0.02 * sin(t * 2.0) - 0.02 * chew, 0.1) + vec3(0.05, -0.03, 0.09) * bump(6.6, 0.16, t);
  H += vec3(-0.05, 0.05, -0.05) * bump(3.15, 0.3, t);
  yawH = rot(look); nodH = rot(-nodding - 0.02 * sin(t * 2.2)); tiltH = rot(0.05 * sin(t * 1.4) - 0.08 * push + 0.07 * chewing * sin((t - 6.75) * 7.5));
  jaw = 1.25 * ease(6.0, 6.4, t) * (1.0 - ease(6.52, 6.6, t)) + 0.5 * chew + 0.45 * bump(3.3, 0.35, t);
  bite = ease(6.55, 6.62, t);
  lids = 0.32 * (1.0 - ease(1.9, 2.2, t)) + bump(2.45, 0.07, t) - 0.25 * bump(3.3, 0.5, t) + bump(4.45, 0.07, t) + 0.8 * ease(6.5, 6.62, t) - 0.75 * ease(7.8, 7.95, t) + 0.8 * bump(8.45, 0.08, t);
  brows = 0.06 * bump(3.3, 0.5, t) + 0.045 * ease(6.0, 6.35, t) * (1.0 - ease(6.5, 6.6, t)) + 0.045 * ease(7.8, 7.95, t);

  // the mirror: held, pulled, torn off, shown to everybody, eaten
  vec3 mouth = H + vec3(0.02, -0.25, 0.4);
  float pull = ease(5.0, 5.42, t), off = ease(5.42, 5.95, t);
  mir = onCar + vec3(-0.17, 0.2, 0.1) * pull;
  vec3 shown = mouth + vec3(0.36, -0.1, 0.1), eaten = mouth + vec3(0.11, 0.03, 0.03);
  mir = mix(mir, shown, off) + vec3(0.0, 0.12, 0.1) * sin(off * PI);
  mir = mix(mir, eaten, ease(6.4, 6.56, t));
  mir = mix(mir, shown + vec3(0.02, -0.16 + 0.015 * sin(t * 6.0), 0.08), ease(6.68, 7.0, t));
  strand = 1.0 - ease(5.42, 5.55, t);
  turnM = rot(mix(2.4, 0.25, off) + 0.1 * sin(t * 2.0) * off);
  leanM = rot(mix(0.0, 0.18, off) - 0.25 * bump(6.62, 0.12, t));

  float go = ease(4.55, 4.95, t);
  vec3 grip = mir + vec3(0.05, -0.12, -0.1);
  W = mix(onHood, grip, go) + vec3(-0.05, 0.22, 0.0) * sin(go * PI);
  fingers = normalize(mix(vec3(0.75, -0.12 - 0.6 * lift, 0.55), vec3(-0.12, 0.95, 0.12), go));
  back = normalize(mix(vec3(0.0, 1.0, 0.25), vec3(0.1, 0.1, -1.0), go));
  back = normalize(back - fingers * dot(back, fingers));
  S = MAN + vec3(0.36, 1.42, 0.06);
  E = elbow(S, W - fingers * 0.1, 0.5, vec3(0.5, -0.75, -0.1));
  // nobody asked where this arm comes from
  third = ease(3.1, 3.5, t) + 0.12 * bump(3.55, 0.12, t);
  S3 = MAN + vec3(-0.3, 1.38, -0.12);
  W3 = mix(MAN + vec3(-0.35, 0.9, -0.3), MAN + vec3(-0.46, 1.55 + 0.03 * sin(t * 4.0), 0.16), third);
  E3 = elbow(S3, W3, 0.4, vec3(-0.6, -0.7, 0.2));
}

/** Two loops that cross, in a ring. */
float pretzel(vec3 w) {
  float ring = length(vec2(length(w.xy) - 0.33, w.z)) - 0.066;
  w.x = abs(w.x);
  return melt(ring, length(vec2(length(w.xy - vec2(0.13, 0.06)) - 0.175, w.z - 0.03)) - 0.048, 0.025);
}
float slash(vec3 b) { // the cuts a baker makes, on the hood
  float w = (b.z - 0.32 + 0.3 * b.x) * 3.1, i = floor(w);
  if (i < 0.0 || i > 2.0 || b.y < 0.5) return 0.0;
  float half_ = (0.24 + 0.12 * rise) * (1.0 - b.x * b.x * 3.6);
  return smoothstep(0.0, 0.1, half_ - abs(fract(w) - 0.5));
}
vec2 car(vec3 p) {
  vec3 q = toCar(p);
  float far = box(q - vec3(0.0, 0.7, 0.0), vec3(1.05, 0.85, 1.85), 0.1);
  if (far > 0.35) return vec2(far - 0.05, 1.0);
  vec3 b = unswell(q - vec3(0.0, shiver, 0.0));
  float ax = abs(b.x), az = abs(b.z), nose = smoothstep(0.1, 1.7, b.z), tail = smoothstep(-0.6, -1.7, b.z);
  float d = box(vec3(b.x, b.y - 0.47 + 0.09 * nose - 0.05 * tail, b.z), vec3(0.8 - 0.1 * nose * nose, 0.25 - 0.05 * nose, 1.4), 0.21);
  d = melt(d, ellipsoid(vec3(ax - 0.6, b.y - 0.5, az - 0.86), vec3(0.27, 0.34, 0.5)), 0.13); // the hips
  d = melt(d, ellipsoid(b - vec3(0.0, 0.72, -0.42), vec3(0.61, 0.5, 0.82)), 0.1); // the cabin
  d -= 0.012 * sin(b.x * 7.0 + 1.0) * sin(b.z * 6.0) * sin(b.y * 5.0 + 2.0);
  vec2 dd = b.xz - pad.xz;
  d += dent * exp(-9.0 * dot(dd, dd)) * step(0.4, b.y);
  if (d < 0.06) d += 0.022 * slash(b);
  d = carve(d, cylinder(vec3(az - 0.86, ax - 0.92, b.y - 0.3), 0.41, 0.3, 0.05), 0.05); // room for the wheels
  float smile = b.y - 0.36 - 0.24 * b.x * b.x;
  d = carve(d, ellipsoid(vec3(b.x, smile, b.z - 1.39), vec3(0.4, 0.055, 0.2)), 0.04);
  d = melt(d, limb(vec3(ax, b.y, b.z), vec3(0.5, 0.75, -1.2), vec3(0.52, 1.0, -1.32), 0.05, 0.05), 0.05);
  vec2 r = vec2(d, 1.0);
  // baguettes: in front, and as a wing
  float x2 = b.x * b.x;
  float bag = ellipsoid(vec3(b.x, b.y - 0.2, b.z - 1.5 + 0.22 * x2), vec3(0.98, 0.135, 0.13));
  bag = min(bag, ellipsoid(vec3(b.x, b.y - 1.04 - 0.05 * x2, b.z + 1.32), vec3(0.95, 0.075, 0.15)));
  r = near(r, vec2(bag * 0.8, 2.0));
  // eggs for lights
  vec3 e = vec3(ax - 0.5, b.y - 0.565, b.z - 1.37);
  e.yz = rot(-0.5) * e.yz; e.xz = rot(-0.35) * e.xz;
  float an = atan(e.y, e.x);
  r = near(r, vec2(ellipsoid(e, vec3(0.22 + 0.025 * sin(an * 3.0 + 1.0), 0.17 + 0.02 * sin(an * 5.0), 0.06)), 3.0));
  r = near(r, vec2(ellipsoid(e - vec3(0.01, 0.0, 0.045), vec3(0.09, 0.085, 0.065)), 4.0));
  // this side still has its mirror
  float m = ellipsoid(b - vec3(0.86, 0.9, 0.12), vec3(0.17, 0.11, 0.1));
  r.x = min(r.x, melt(m, limb(b, vec3(0.62, 0.78, 0.1), vec3(0.8, 0.88, 0.12), 0.05, 0.04), 0.05));
  vec3 w = vec3(abs(q.z) - 0.88, q.y - 0.39, abs(q.x) - 0.83);
  w.xy = rot(spin * sign(q.z) + 0.5) * w.xy;
  return near(r, vec2(pretzel(w), 5.0));
}
float hand(vec3 p, vec3 c, vec3 f, vec3 n, float fold) {
  p -= c;
  float far = length(p);
  if (far > 0.5) return far - 0.3;
  vec3 s = cross(f, n), q = vec3(dot(p, s), dot(p, n), dot(p, f));
  float x = q.x - 0.05 * clamp(floor(q.x / 0.05 + 0.5), -2.0, 2.0); // five, and then the thumb
  float d = box(q, vec3(0.115, 0.05, 0.1), 0.05);
  float g = min(limb(vec3(x, q.yz), vec3(0.0, 0.0, 0.07), vec3(0.0, -0.015, 0.17), 0.029, 0.027), limb(vec3(x, q.yz), vec3(0.0, -0.015, 0.17), vec3(0.0, -0.03 - 0.08 * fold, 0.25 - 0.07 * fold), 0.027, 0.023));
  d = melt(d, g, 0.025);
  return melt(d, limb(q, vec3(-0.09, -0.01, -0.03), vec3(-0.15, -0.05 - 0.1 * fold, 0.1), 0.034, 0.027), 0.03);
}
vec3 toHead(vec3 p) { vec3 h = p - H; h.xz = yawH * h.xz; h.yz = nodH * h.yz; h.xy = tiltH * h.xy; return h; }
vec2 head(vec3 p) {
  vec3 h = toHead(p);
  float far = length(h) - 0.62;
  if (far > 0.25) return vec2(far, 6.0);
  vec3 s = vec3(abs(h.x), h.yz);
  float drop = 0.09 * jaw;
  float d = ellipsoid(h - vec3(0.0, 0.03, 0.0), vec3(0.285, 0.34, 0.29));
  d = melt(d, ellipsoid(h - vec3(0.0, -0.24 - drop, 0.07), vec3(0.2, 0.15, 0.2)), 0.1); // the jaw
  d = melt(d, sphere(s - vec3(0.15, -0.085, 0.185), 0.1), 0.06);
  d = melt(d, limb(h, vec3(0.0, -0.2, -0.04), neck, 0.15, 0.14), 0.05);
  d = melt(d, ellipsoid(s - vec3(0.3, -0.02, -0.02), vec3(0.05, 0.095, 0.06)), 0.03);
  d = carve(d, ellipsoid(h - vec3(0.0, -0.215 - 0.5 * drop, 0.27), vec3(0.09 + 0.03 * jaw, 0.012 + 0.09 * jaw, 0.16)), 0.02);
  d = melt(d, ellipsoid(h - vec3(0.0, -0.015, 0.33), vec3(0.082, 0.095, 0.1)), 0.035); // the nose
  vec2 r = vec2(d, 6.0);
  float up = 0.03 * jaw;
  float hair = melt(limb(s, vec3(0.03, -0.115 + up, 0.36), vec3(0.24, -0.175 + up, 0.3), 0.07, 0.066), limb(s, vec3(0.24, -0.175 + up, 0.3), vec3(0.43, -0.05 + 1.6 * up, 0.2), 0.062, 0.018), 0.06);
  hair = min(hair, limb(s, vec3(0.055, 0.148 + brows, 0.29), vec3(0.2, 0.15 + brows * 0.6, 0.225), 0.038, 0.03));
  hair = min(hair, ellipsoid(s - vec3(0.27, 0.07, -0.08), vec3(0.06, 0.13, 0.16)));
  hair -= 0.004 * sin(s.x * 60.0 + h.y * 90.0);
  r = near(r, vec2(hair * 0.85, 7.0));
  r = near(r, vec2(sphere(s - vec3(0.108, 0.05, 0.235), 0.074), 8.0));
  float cap = ellipsoid(h - vec3(0.0, 0.275, -0.03), vec3(0.35, 0.15, 0.37));
  cap = melt(cap, ellipsoid(h - vec3(0.0, 0.225 - 0.4 * h.x * h.x, 0.3), vec3(0.25, 0.03, 0.15)), 0.04);
  return near(r, vec2(cap, 9.0));
}
vec2 man(vec3 p) {
  vec3 m = p - MAN;
  float far = capsule(m, vec3(0.0, 0.5, 0.0), vec3(0.0, 1.4, 0.0), 0.62);
  if (far > 0.3) return vec2(far, 10.0);
  float d = ellipsoid(m - vec3(0.0, 1.02, 0.03), vec3(0.42, 0.62, 0.34));
  d = melt(d, capsule(m, vec3(-0.27, 1.4, 0.0), vec3(0.27, 1.4, 0.0), 0.15), 0.12);
  // the arm on the hip
  float arm = min(limb(m, vec3(-0.33, 1.4, 0.0), vec3(-0.66, 1.08, 0.02), 0.125, 0.1), limb(m, vec3(-0.66, 1.08, 0.02), vec3(-0.42, 0.88, 0.2), 0.1, 0.075));
  vec2 r = vec2(melt(d, arm, 0.05), 10.0);
  vec3 n = m - vec3(0.0, 1.55, 0.03); n.yz = rot(-0.25) * n.yz;
  float scarf = torus(n, 0.155 + 0.01 * sin(atan(n.x, n.z) * 9.0), 0.062);
  scarf = melt(scarf, sphere(n - vec3(0.02, -0.05, 0.2), 0.045), 0.03);
  scarf = melt(scarf, min(limb(n, vec3(0.02, -0.05, 0.2), vec3(-0.08, -0.2, 0.22), 0.03, 0.045), limb(n, vec3(0.02, -0.05, 0.2), vec3(0.1, -0.18, 0.21), 0.03, 0.04)), 0.02);
  return near(r, vec2(scarf, 14.0));
}
vec2 mirror(vec3 p) {
  vec3 m = p - mir;
  float far = length(m);
  if (far > 0.6) return vec2(far - 0.3, 11.0);
  m.xy = leanM * m.xy; m.xz = turnM * m.xz;
  float d = ellipsoid(m, vec3(0.21, 0.145, 0.1));
  d = carve(d, box(m - vec3(0.0, 0.0, 0.17), vec3(0.3, 0.3, 0.1), 0.01), 0.02); // flat where the glass is
  if (bite > 0.0) {
    vec2 g = m.xy - vec2(-0.19, 0.02);
    d = carve(d, (length(vec3(g.x, abs(g.y) - 0.08, m.z)) - 0.135 * bite), 0.015);
    d = carve(d, length(vec3(g.x - 0.12, g.y, m.z)) - 0.095 * bite, 0.012);
  }
  return vec2(d, 11.0);
}
vec2 map(vec3 p) {
  vec2 r = near(car(p), head(p));
  r = near(r, man(p));
  r = near(r, mirror(p));
  float arm = melt(limb(p, S, E, 0.13, 0.1), limb(p, E, W - fingers * 0.13, 0.1, 0.068), 0.04);
  r = near(r, vec2(arm, 12.0));
  float fold = push;
  float skin = hand(p, W, fingers, back, fold);
  vec3 k = p - MAN - vec3(-0.35, 0.89, 0.27);
  skin = min(skin, melt(box(k, vec3(0.1, 0.075, 0.08), 0.055) - 0.007 * sin(k.y * 95.0) * step(0.0, k.x), limb(k, vec3(-0.06, 0.05, 0.05), vec3(0.05, 0.07, 0.08), 0.034, 0.03), 0.02));
  if (third > 0.0) {
    r = near(r, vec2(melt(limb(p, S3, E3, 0.12, 0.09), limb(p, E3, W3, 0.09, 0.066), 0.04), 12.0));
    vec3 f = p - W3 - vec3(0.0, 0.1, 0.02);
    float fist = box(f, vec3(0.085, 0.085, 0.08), 0.05) - 0.008 * sin(f.y * 90.0) * step(0.0, f.z);
    fist = melt(fist, limb(f, vec3(0.03, 0.05, 0.0), vec3(0.015, 0.25 * min(third, 1.15), -0.02), 0.045, 0.042), 0.03);
    skin = min(skin, fist);
  }
  float thin = mix(0.045, 0.02, smoothstep(0.2, 0.4, length(root_ - mir)));
  if (strand > 0.01) r = near(r, vec2(melt(limb(p, root_, (root_ + mir) * 0.5, 0.07, thin), limb(p, (root_ + mir) * 0.5, mir, thin, 0.06), 0.03) + 0.05 * (1.0 - strand), 13.0));
  return near(r, vec2(skin, 6.5));
}

float square(vec2 p, vec2 b, float soft) { vec2 q = abs(p) - b; return 1.0 - smoothstep(-soft, soft, max(q.x, q.y)); }
// A village that is out of focus, by the direction of the ray.
vec3 village(vec3 d, float t) {
  vec2 v = d.xy / max(-d.z, 0.05);
  vec3 c = mix(vec3(0.86, 0.72, 0.56), vec3(0.1, 0.34, 0.68), smoothstep(0.0, 0.27, v.y));
  float cl = fbm(vec2(v.x * 4.0 + t * 0.03, v.y * 11.0 + 3.0));
  c = mix(c, vec3(0.92, 0.84, 0.78), smoothstep(0.45, 0.75, cl) * smoothstep(0.02, 0.2, v.y) * 0.8);
  c += vec3(1.0, 0.7, 0.35) * 0.3 * exp(-14.0 * dot(v - vec2(-0.28, 0.2), v - vec2(-0.28, 0.2)));
  float h1 = 0.115 + 0.035 * sin(v.x * 9.0 + 1.0) + 0.012 * sin(v.x * 23.0);
  c = mix(c, vec3(0.34, 0.5, 0.52), smoothstep(0.012, -0.012, v.y - h1));
  float h2 = 0.06 + 0.03 * sin(v.x * 7.0 + 4.0);
  c = mix(c, mix(vec3(0.16, 0.3, 0.1), vec3(0.42, 0.5, 0.14), smoothstep(-0.03, 0.09, v.y)), smoothstep(0.01, -0.01, v.y - h2));
  float i = floor(v.x / 0.13), x = (fract(v.x / 0.13) - 0.5) * 0.13, k = hash(i + 3.0);
  float top = 0.035 + 0.07 * k;
  float wall = square(vec2(x, v.y - top + 0.2), vec2(0.056, 0.2), 0.005);
  vec3 paint = mix(vec3(0.74, 0.6, 0.44), vec3(0.72, 0.42, 0.3), step(0.5, hash(i * 1.7))) * (0.75 + 0.35 * smoothstep(0.05, -0.05, x));
  c = mix(c, paint, wall);
  c = mix(c, vec3(0.5, 0.19, 0.1), smoothstep(0.005, -0.005, max(abs(x) * 0.7 + (v.y - top) - 0.045, top - v.y)));
  c = mix(c, vec3(0.16, 0.26, 0.32), wall * square(vec2(abs(x) - 0.024, v.y - top + 0.03), vec2(0.009, 0.014), 0.004));
  return c;
}
vec3 yard(vec3 q) {
  vec2 g = q.xz * vec2(2.6, 3.4); g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = abs(fract(g) - 0.5);
  float gap = smoothstep(0.36, 0.5, max(f.x, f.y)) * smoothstep(9.0, 2.0, length(q.xz));
  vec3 c = mix(vec3(0.5, 0.4, 0.33), vec3(0.36, 0.3, 0.28), hash(floor(g)) * 0.8);
  c = mix(c, vec3(0.24, 0.17, 0.13), gap * 0.8);
  float flour = smoothstep(0.42, 0.75, noise(q.xz * 2.3) * 0.7 + noise(q.xz * 9.0) * 0.3 + 0.32 * exp(-0.5 * dot(q.xz - vec2(0.2, 0.4), q.xz - vec2(0.2, 0.4))));
  return mix(c, vec3(0.92, 0.86, 0.8), flour * 0.6);
}
/** How baked: 0 dough, 1 nearly too long. b sticks to the bread. */
vec3 crust(vec3 b, vec3 n, float baked, float flour) {
  float f = fbm(b * 4.2);
  float k = clamp(baked + 1.1 * (f - 0.42), 0.0, 1.0);
  vec3 c = mix(vec3(0.86, 0.55, 0.26), vec3(0.62, 0.27, 0.075), smoothstep(0.05, 0.55, k));
  c = mix(c, vec3(0.27, 0.085, 0.022), smoothstep(0.5, 1.0, k));
  float white = smoothstep(0.52, 0.74, noise(b * vec3(7.0, 3.0, 7.0) + 4.0) * 0.6 + noise(b * 31.0) * 0.4) * smoothstep(0.25, 0.85, n.y);
  c = mix(c, vec3(0.97, 0.9, 0.8), white * flour);
  return c * (0.8 + 0.36 * noise(b * 24.0));
}
vec3 project(vec3 q, vec3 eye, vec3 to, float zoom) { vec3 f = normalize(to - eye), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f); q -= eye; return vec3(zoom * vec2(dot(q, r), dot(q, u)) / dot(q, f), 1.0); }

vec3 film(vec2 p, float t) {
  pose(t);
  neck = toHead(MAN + vec3(0.0, 1.5, -0.02));
  vec3 eye = mix(vec3(0.05 - 0.16 * sin(t * 0.4), 1.5, 7.0), vec3(0.1, 1.95, 5.0), push);
  vec3 to = mix(vec3(-0.08, 0.72, 0.0), vec3(-0.6, 1.62, -0.4), push);
  float zoom = mix(2.72 + 0.05 * t, 4.4 + 0.12 * (t - 6.0), push);
  vec3 d = ray(p, eye, to, zoom), l = normalize(vec3(-0.62, 0.78, 0.62));
  vec3 key = vec3(1.3, 1.02, 0.72), sky = vec3(0.36, 0.44, 0.6);
  vec3 c = village(d, t);
  float ground = d.y < -0.001 ? -eye.y / d.y : 1e3;
  if (ground < 40.0) {
    vec3 q = eye + d * ground;
    c = mix(yard(q) * 1.06, c, smoothstep(8.0, 38.0, ground));
  }
  // only what is inside this box needs a march
  vec3 a = (vec3(-1.75, 0.0, -2.3) - eye) / d, b = (vec3(3.0, 2.6, 1.9) - eye) / d, lo = min(a, b), hi = max(a, b);
  float in_ = max(lo.x, max(lo.y, lo.z)), out_ = min(hi.x, min(hi.y, hi.z));
  vec2 h = vec2(-1.0);
  if (out_ > in_) h = march(eye + d * in_, d, out_ - in_);
  if (h.x < 0.0) {
    if (ground < 14.0) {
      vec3 q = eye + d * ground;
      float lit = shadow(q + vec3(0.0, 0.01, 0.0), l, 6.0, 3.2), ao = open_(q, vec3(0, 1, 0));
      vec2 u = (q.xz - CAR.xz); u = rot(YAW) * u;
      float under = smoothstep(1.25, 0.6, length(u * vec2(0.95, 0.55)));
      c *= mix(vec3(0.42, 0.42, 0.55), vec3(1.0), lit) * (0.45 + 0.55 * ao) * (1.0 - 0.45 * under);
    }
  } else {
    vec3 q = eye + d * (in_ + h.x), n = normalAt(q);
    float lit = shadow(q + n * 0.012, l, 8.0, 2.2), ao = open_(q, n), gloss = 0.3, id = h.y;
    vec3 col = vec3(0.8);
    if (id < 1.5) { // the car
      vec3 b_ = unswell(toCar(q));
      vec3 nb = n; nb.xz = rot(YAW) * nb.xz;
      col = crust(b_, n, 0.28 + 0.4 * smoothstep(0.35, 0.95, b_.y) - 0.35 * (1.0 - smoothstep(0.2, 0.36, b_.y)), 0.85);
      float cut = slash(b_);
      col = mix(col, vec3(1.0, 0.82, 0.52), smoothstep(0.3, 0.9, cut) * 0.9);
      col = mix(col, vec3(0.3, 0.09, 0.02), smoothstep(0.0, 0.25, cut) * (1.0 - smoothstep(0.25, 0.6, cut)) * 0.8);
      vec3 g = floor(b_ * 19.0), j = fract(b_ * 19.0) - 0.5; // poppy seeds
      float r1 = hash(g), seed_ = smoothstep(0.24, 0.17, length((j - 0.3 * (vec3(r1, fract(r1 * 7.0), fract(r1 * 13.0)) - 0.5)) * vec3(1.0, 1.0, 0.75)));
      col = mix(col, vec3(0.05, 0.045, 0.06), seed_ * step(0.45, r1) * smoothstep(0.1, 0.5, n.y) * (1.0 - cut));
      // windows
      float front = smoothstep(0.02, -0.02, max(abs(b_.x) - 0.5 + 0.3 * (b_.y - 0.8), max(0.8 - b_.y, b_.y - 1.1))) * smoothstep(0.42, 0.5, nb.z);
      float side = smoothstep(0.02, -0.02, max(abs(b_.z + 0.4) - 0.62 + 0.9 * (b_.y - 0.8), max(0.82 - b_.y, b_.y - 1.06))) * smoothstep(0.52, 0.6, abs(nb.x)) * step(0.03, abs(b_.z + 0.42));
      float glass = max(front, side);
      vec3 mirrored = reflect(d, n);
      vec3 pane = mix(vec3(0.015, 0.03, 0.05), vec3(0.16, 0.34, 0.55), smoothstep(0.35, 1.0, mirrored.y)) + 0.16 * smoothstep(0.05, 0.0, abs(fract(b_.x * 1.3 + b_.y * 1.2) - 0.5) - 0.05);
      col = mix(col, pane, glass);
      gloss = mix(0.24, 1.0, glass);
      col *= 1.0 - 0.85 * smoothstep(0.03, -0.01, max(abs(b_.y - 0.36 - 0.24 * b_.x * b_.x) - 0.05, max(abs(b_.x) - 0.38, 0.9 - b_.z))) * step(b_.z, 1.35);
    } else if (id < 2.5) { // baguettes
      vec3 b_ = unswell(toCar(q));
      float w = b_.x * 4.2 + (b_.y - 0.2) * 3.0, e = abs(fract(w) - 0.5);
      col = crust(b_ * 1.3, n, 0.5, 0.6);
      col = mix(col, vec3(1.0, 0.82, 0.52), smoothstep(0.2, 0.08, e));
      col = mix(col, vec3(0.34, 0.11, 0.02), smoothstep(0.08, 0.0, abs(e - 0.22)) * 0.7);
    } else if (id < 3.5) { col = vec3(1.0, 0.97, 0.9); gloss = 0.8; }
    else if (id < 4.5) { col = vec3(1.0, 0.56, 0.03); gloss = 1.0; }
    else if (id < 5.5) { // pretzels
      vec3 b_ = toCar(q); vec3 w = vec3(abs(b_.z) - 0.88, b_.y - 0.39, abs(b_.x) - 0.83);
      w.xy = rot(spin * sign(b_.z) + 0.5) * w.xy;
      col = mix(vec3(0.56, 0.25, 0.07), vec3(0.3, 0.1, 0.025), noise(w * 9.0));
      col = mix(col, vec3(1.0, 0.98, 0.94), smoothstep(0.76, 0.82, noise(w * 40.0)));
      gloss = 0.8;
    } else if (id < 6.8) { // skin
      vec3 s = toHead(q);
      col = mix(vec3(0.9, 0.52, 0.36), vec3(0.82, 0.38, 0.26), 0.7 * fbm(q * 6.0));
      if (id < 6.2) {
        vec3 s2 = vec3(abs(s.x), s.yz);
        col = mix(col, vec3(0.92, 0.26, 0.2), 0.6 * smoothstep(0.13, 0.02, length(s2 - vec3(0.17, -0.05, 0.27))) + 0.55 * smoothstep(0.12, 0.05, length(s - vec3(0.0, -0.03, 0.4))));
        col *= 1.0 - 0.3 * smoothstep(0.012, 0.0, abs(length(s2.xy - vec2(0.11, 0.03)) - 0.095)) * step(s.y, 0.0); // tired since 1981
        float in2 = smoothstep(0.0, -0.02, length((s - vec3(0.0, -0.215 - 0.045 * jaw, 0.27)) / vec3(0.095 + 0.03 * jaw, 0.016 + 0.09 * jaw, 0.17)) - 1.02);
        col = mix(col, vec3(0.2, 0.02, 0.02), in2);
      }
      gloss = 0.35;
    } else if (id < 7.5) { vec3 s = toHead(q); col = mix(vec3(0.62, 0.63, 0.67), vec3(0.95, 0.95, 0.96), 0.5 + 0.5 * sin(abs(s.x) * 70.0 + s.y * 110.0)); gloss = 0.3; }
    else if (id < 8.5) {
      vec3 s = toHead(q); vec3 e = vec3(abs(s.x) - 0.108, s.y - 0.05, s.z - 0.235);
      float side = sign(s.x);
      vec2 look = e.xy - vec2(-0.012 + side * 0.012 * sin(t * 0.9), 0.0);
      float r = length(look);
      col = mix(vec3(0.97, 0.95, 0.92), vec3(0.2, 0.42, 0.62), smoothstep(0.042, 0.037, r));
      col = mix(col, vec3(0.015), smoothstep(0.025, 0.021, r));
      gloss = 0.95;
      float lid = mix(0.052, -0.07, clamp(lids, 0.0, 1.0));
      float shut = max(smoothstep(-0.004, 0.004, e.y - lid), smoothstep(-0.004, 0.004, -0.056 - e.y));
      col = mix(col, vec3(0.8, 0.4, 0.28) * (1.0 - 0.8 * smoothstep(0.012, 0.003, abs(e.y - lid))), shut);
      gloss = mix(gloss, 0.3, shut);
      col += 1.2 * smoothstep(0.013, 0.008, length(look - vec2(-0.012, 0.014))) * (1.0 - shut);
    } else if (id < 9.5) { vec3 s = toHead(q); vec2 g = abs(fract(s.xz * 11.0) - 0.5); col = mix(vec3(0.1, 0.17, 0.34), vec3(0.2, 0.3, 0.5), step(0.36, max(g.x, g.y)) * 0.8); gloss = 0.1; }
    else if (id < 10.5) { // shirt and apron
      vec3 m = q - MAN;
      col = mix(vec3(0.95, 0.93, 0.9), vec3(0.18, 0.36, 0.66), step(0.5, fract(m.x * 9.0)));
      float bib = smoothstep(0.02, -0.02, max(abs(m.x) - mix(0.36, 0.18, smoothstep(0.95, 1.3, m.y)), m.y - 1.31)) * step(0.0, m.z);
      bib = max(bib, smoothstep(0.02, 0.01, abs(abs(m.x) - 0.17 + 0.2 * (m.y - 1.36)) - 0.02) * step(1.3, m.y) * step(-0.05, m.z));
      vec3 cotton = mix(vec3(0.8, 0.73, 0.62), vec3(0.95, 0.9, 0.84), noise(m * 7.0));
      cotton *= 1.0 - 0.35 * smoothstep(0.012, 0.004, abs(max(abs(m.x) - 0.14, abs(m.y - 1.0) - 0.09))) - 0.3 * smoothstep(0.012, 0.004, abs(m.y - 1.285));
      col = mix(col, cotton, bib);
      gloss = 0.1;
    } else if (id < 11.5) { // the mirror
      vec3 m = q - mir; m.xy = leanM * m.xy; m.xz = turnM * m.xz;
      col = crust(m * 1.6 + 3.0, n, 0.5, 0.5);
      vec3 mirrored = reflect(d, n);
      float flat_ = smoothstep(0.0, -0.012, length(m.xy / vec2(0.155, 0.098)) * 0.1 - 0.1) * smoothstep(0.05, 0.065, m.z);
      vec3 pane = mix(vec3(0.12, 0.26, 0.42), vec3(0.42, 0.66, 0.86), smoothstep(-0.1, 0.12, m.y)); float g0 = m.x + m.y * 0.6 + 0.05 * sin(t * 2.6);
      pane += 0.75 * (smoothstep(0.022, 0.014, abs(g0)) + smoothstep(0.012, 0.006, abs(g0 - 0.045)));
      col = mix(col, pane, flat_);
      gloss = mix(0.35, 1.0, flat_);
      vec2 g = m.xy - vec2(-0.19, 0.02);
      float inside = smoothstep(0.012, 0.0, min(length(vec3(g.x, abs(g.y) - 0.08, m.z)) - 0.135, length(vec3(g.x - 0.12, g.y, m.z)) - 0.095)) * bite;
      col = mix(col, mix(vec3(1.0, 0.86, 0.6), vec3(0.9, 0.66, 0.36), smoothstep(0.5, 0.7, noise(m * 60.0))), inside);
    } else if (id < 12.5) { col = mix(vec3(0.95, 0.93, 0.9), vec3(0.18, 0.36, 0.66), step(0.5, fract((q.y * 0.6 + q.x) * 8.0))); gloss = 0.1; }
    else if (id < 13.5) { col = mix(vec3(0.62, 0.28, 0.08), vec3(0.95, 0.74, 0.46), ease(5.0, 5.3, t)); gloss = 0.4; }
    else { vec2 g = fract((q.xy + q.z * 0.6) * 15.0) - 0.5; col = mix(vec3(0.72, 0.07, 0.05), vec3(0.95, 0.85, 0.78), smoothstep(0.2, 0.14, length(g))); gloss = 0.15; }
    c = shade(col, n, d, l, lit, ao, gloss, key, sky);
    c += col * vec3(0.5, 0.28, 0.12) * max(-n.y, 0.0) * 0.6; // the warm ground shines back
  }
  // steam, and flour in the air
  vec2 s0 = project(toWorld(swell(vec3(-0.1, 0.8, 0.6))), eye, to, zoom).xy;
  float mist = 0.0, wide = mix(1.0, 1.5, push);
  float much = ease(2.8, 3.4, t) * (1.0 - 0.6 * push);
  for (int i = 0; i < 5; i++) {
    float f = float(i), life = fract(t * 0.42 + f * 0.2);
    vec2 at_ = s0 + wide * vec2(0.3 * (hash(f + 2.0) - 0.2) + 0.07 * sin(t * 1.5 + f * 2.0 + life * 3.0), life * 0.72);
    vec2 v = (p - at_) / (wide * (0.04 + 0.12 * life));
    mist += exp(-dot(v, v)) * life * (1.0 - life) * 2.2 * much;
  }
  vec2 s1 = project(toWorld(vec3(pad.x, 0.76, pad.z)), eye, to, zoom).xy;
  vec2 v = (p - s1 - vec2(0.0, 0.03 + 0.05 * puff)) / vec2(0.1 + 0.32 * puff, 0.04 + 0.14 * puff);
  mist += 0.9 * exp(-dot(v, v)) * exp(-5.0 * puff) * step(0.5, t) * (1.0 - step(2.7, t));
  float skid = ease(2.95, 3.4, t) * (1.0 - ease(4.5, 5.1, t));
  if (skid > 0.0) for (int i = 0; i < 4; i++) { // flour from under the wheel
    float f = float(i), life = fract(t * 1.1 + f * 0.25);
    vec2 u = (p - project(toWorld(vec3(0.95, 0.12, 0.6)), eye, to, zoom).xy - vec2((0.05 + 0.3 * life) * (hash(f) > 0.4 ? 1.0 : -0.5), 0.12 * life)) / (0.05 + 0.13 * life);
    mist += 1.5 * exp(-dot(u, u)) * (1.0 - life) * skid;
  }
  mist *= 0.25 + 1.3 * smoothstep(0.25, 0.8, noise(vec2(p.x * 11.0 + 1.5 * noise(p * 5.0 - t), p.y * 6.0 - t * 2.0)));
  c = mix(c, vec3(1.05, 1.0, 0.94), clamp(mist, 0.0, 0.8));
  // crumbs
  float fly = t - 6.56;
  if (fly > 0.0 && fly < 1.3) {
    vec2 m0 = project(H + vec3(0.1, -0.25, 0.42), eye, to, zoom).xy;
    for (int i = 0; i < 12; i++) {
      float f = float(i), r = hash(f + 0.5), an = 6.283 * hash(f * 3.1 + 1.0);
      vec2 at_ = m0 + vec2(cos(an), 0.5 + 0.7 * sin(an)) * (0.25 + 0.5 * r) * fly * (1.0 - 0.25 * fly) - vec2(0.0, 0.95 * fly * fly);
      float dd = length((p - at_) * vec2(1.0, 1.2 + 0.4 * sin(f + t * 9.0))) - 0.008 - 0.013 * hash(f + 7.0);
      c = mix(c, mix(vec3(0.8, 0.5, 0.22), vec3(0.55, 0.23, 0.06), step(0.5, r)) * (1.0 + 8.0 * (p.y - at_.y)), smoothstep(0.004, -0.002, dd));
    }
  }
  return c;
}`,
};
