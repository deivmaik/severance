// Half flamingo, half espresso, new shoes. The number of legs is whatever the beat says. Then it turns out to be decaf.
export default {
  id: 'flamingo',
  user: 'nonsense.zoo.ai',
  caption: 'ESPRESSINA FLAMINGONA ☕🦩 tippa tappa tazzolina!! which leg is your favorite',
  sound: 'Original audio · Espressina Flamingona (sped up)',
  likes: '6.3M',
  comments: [
    ['zuppo.official', 'my son says this name in his sleep now'],
    ['leg_counter_3000', '2. 3. 4. 5. 1. I need to sit down'],
    ['barista.bot.22', 'who made the shoes'],
    ['aunt_debra_real', 'Lovely bird. We had one in 1974'],
    ['tazzolina.fanpage', 'the decaf part made me cry 😭'],
    ['nico.nico.nico', 'gamba gamba gamba gamba'],
  ],
  seconds: 8,
  words: [[0.2, 1.9, 'Espressina Flamingona'], [2.05, 3.9, 'tippa tappa tazzolina'], [4.05, 5.5, 'gamba gamba gamba'], [6.3, 7.8, 'oh no. decaf']],
  glsl: /* glsl */`
float legs, hop, roll, pitch, lids, gape, tired, curl, flap, clink, beat, part;
vec3 cup, root_, crown;
mat2 yawH, nodH, tiltH;
vec3 hip[5], knee[5], foot[5];
float on[5], turn[5], toe[5];

float ease(float a, float b, float t) { return smoothstep(a, b, t); }
float bump(float at_, float w, float t) { float x = (t - at_) / w; return exp(-x * x); }
/** Goes from 0 to 1 at a, a little too far, and back. */
float pop(float a, float t) { float x = max(t - a, 0.0); return 1.0 - exp(-13.0 * x) * cos(17.0 * x); }
vec3 toCup(vec3 p) { p -= cup; p.xy = rot(roll) * p.xy; p.yz = rot(pitch) * p.yz; return p; }
vec3 fromCup(vec3 q) { q.yz = q.yz * rot(pitch); q.xy = q.xy * rot(roll); return q + cup; }
vec3 bend(vec3 a, vec3 b, float len, vec3 pole) { vec3 m = (a + b) * 0.5, d = b - a; float h = sqrt(max(len * len - 0.25 * dot(d, d), 0.0009)); return m + normalize(pole - d * dot(pole, d) / dot(d, d)) * h; }

// Where everything is at this moment. Once for every pixel, not once for every step.
void pose(float t) {
  beat = t * 2.0; part = fract(beat);
  float side = mod(floor(beat), 2.0) * 2.0 - 1.0;
  tired = ease(6.35, 7.0, t) * (1.0 - ease(7.62, 7.75, t));
  float awake = 1.0 - ease(6.0, 6.3, t) * (1.0 - ease(7.6, 7.75, t));
  legs = 2.0 + pop(2.0, t) + pop(3.0, t) + pop(4.0, t) - 4.0 * ease(5.7, 5.86, t) + ease(7.62, 7.78, t);
  // one big jump at the end: down, up, and on the ground at 6.0
  float fly = clamp((t - 5.5) / 0.5, 0.0, 1.0);
  hop = 2.2 * fly * (1.0 - fly);
  float squat = 0.16 * bump(5.42, 0.09, t) + 0.2 * exp(-6.0 * max(t - 6.0, 0.0)) * cos(11.0 * (t - 6.0)) * step(6.0, t);
  float press = 0.075 * exp(-5.0 * part) * cos(12.0 * part) * awake;
  float sway = sin(PI * (beat - 0.12)) * awake + 0.35 * sin(t * 2.6) * (1.0 - awake);
  cup = vec3(0.11 * sway, 1.02 + 0.05 * sin(PI * part) * awake - press - squat + hop - 0.05 * tired, 0.0);
  roll = 0.15 * sway + 0.1 * tired; pitch = -0.2 - 0.05 * sin(t * 3.0);
  clink = 0.07 * sin(t * 37.0) * exp(-5.0 * part) * awake;
  flap = (0.55 * sin(PI * beat + 0.6) + 0.9 * bump(5.72, 0.2, t)) * awake - 0.5 * tired;
  root_ = fromCup(vec3(0.0, 0.5, 0.0));

  // the head goes forward on the beat and comes back slowly, as pigeons do it
  float peck = exp(-3.2 * part) * (1.0 - exp(-22.0 * part)) * 1.5 * awake;
  crown = vec3(0.0, 1.38, 0.0) + vec3(-0.02 - 0.15 * peck + 0.05 * sway, -0.05 * peck + 0.045 * sin(PI * part) * awake, 0.05 + 0.1 * peck);
  crown += vec3(-0.44, -0.42, 0.24) * tired + vec3(0.0, 0.1, 0.0) * bump(7.82, 0.12, t) - vec3(0.0, 0.45 * squat, 0.0);
  crown += vec3(cup.x, 1.02 + hop - press, 0.0);
  curl = 0.19 + 0.05 * sin(PI * beat) * awake + 0.05 * tired;
  float look = 0.62 + 0.16 * sin(t * 1.6) - 0.35 * ease(5.95, 6.2, t) * (1.0 - tired) * step(t, 7.0);
  yawH = rot(look); nodH = rot(0.02 + 0.2 * peck + 0.42 * tired - 0.3 * bump(5.75, 0.2, t)); tiltH = rot(0.1 * sway + 0.18 * tired);
  gape = clamp(0.8 * bump(0.25, 0.1, t) + 0.6 * abs(sin(t * 9.4)) * (ease(0.4, 0.5, t) - ease(1.6, 1.8, t) + ease(2.1, 2.2, t) - ease(3.6, 3.8, t) + ease(4.0, 4.1, t) - ease(5.2, 5.3, t)) + ease(5.5, 5.65, t) * (1.0 - ease(6.0, 6.1, t)) + 0.35 * tired, 0.0, 1.0);
  lids = 0.16 + bump(1.45, 0.07, t) + bump(3.45, 0.07, t) - 0.16 * ease(3.9, 4.0, t) + 0.68 * tired + 0.12 * sin(t * 5.0) * tired;

  for (int i = 0; i < 5; i++) {
    float f = float(i), k = legs < 1.5 ? 0.5 : f / (legs - 1.0), odd = mod(f, 2.0);
    on[i] = clamp((legs - f - 0.16) / 0.84, 0.0, 1.0);
    float x = (k - 0.5) * mix(0.62, 1.5, clamp((legs - 2.0) / 3.0, 0.0, 1.0));
    // each foot goes up every other beat, and comes down faster than it went up
    float mine = step(0.5, abs(odd - 0.5 - 0.5 * side)), u = mine * part;
    float up = 0.3 * sin(PI * pow(u, 1.7)) * awake + 0.02 * tired * (0.5 + 0.5 * sin(t * 6.0));
    up += hop * 1.15;
    foot[i] = vec3(x + cup.x * 0.25, up, 0.14 * (odd - 0.5) * step(2.5, legs) + 0.12);
    if (legs < 1.5) foot[i].x = 0.03;
    turn[i] = x * 1.05 + 0.18; toe[i] = up * 1.1;
    hip[i] = fromCup(vec3(x * 0.42, -0.02, 0.02));
    foot[i] = mix(hip[i] - vec3(0.0, 0.2, 0.0), foot[i], smoothstep(0.0, 0.75, on[i])); // it grows out of the cup, and goes back in
    vec3 a = foot[i] + vec3(0.0, 0.22, -0.05);
    knee[i] = bend(hip[i], a, 0.43, vec3(x + 0.1 * sign(x + 0.01), 0.0, 0.55));
  }
}

float shoe(vec3 q) {
  float sole = box(q - vec3(0.0, 0.05, 0.07), vec3(0.135 - 0.03 * smoothstep(0.1, -0.25, q.z), 0.052, 0.285), 0.05);
  float up = ellipsoid(q - vec3(0.0, 0.105, 0.17), vec3(0.128, 0.115, 0.185));
  up = melt(up, limb(q, vec3(0.0, 0.13, -0.09), vec3(0.0, 0.25, -0.06), 0.115, 0.1), 0.09);
  return melt(sole, max(up, 0.045 - q.y), 0.012);
}
vec3 toShoe(vec3 p, vec3 at_, float a, float b) { p -= at_; p.xz = rot(-a) * p.xz; p.yz = rot(b) * p.yz; return p; }
float wide(float y) { return 0.27 + 0.2 * smoothstep(-0.12, 0.55, y); }
float level(vec3 c) { return 0.55 + 0.34 * c.x * sin(PI * T + 0.6) * (1.0 - tired) + 0.022 * sin(c.x * 11.0 - T * 6.0) * sin(c.z * 9.0 + T * 4.0) - 0.05 * tired; }
vec3 flying(float side, float u) { return vec3(side * (0.36 + 0.5 * u), 1.6 + 1.5 * u - 2.0 * u * u, 0.14 + 0.16 * u); }
/** Coffee that leaves the cup, slowly, first on one side and then on the other. */
float spill(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < 2; i++) {
    float k = floor(T) - float(i), u = T - k;
    if (k < 0.0 || k > 6.5 || u > 1.35) continue;
    float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0, big = k > 5.5 ? 1.5 : 1.0;
    vec3 a = flying(side, max(u - 0.27, 0.0)), b = flying(side, max(u - 0.145, 0.0)), c = flying(side, u);
    float grow = smoothstep(0.0, 0.3, u) * big;
    vec3 w = p - c; w.y *= 1.0 + 0.22 * sin(u * 13.0); w.x *= 1.0 - 0.16 * sin(u * 13.0 + 0.6);
    float s = melt(length(w) - 0.125 * grow, sphere(p - b, 0.082 * grow), 0.13);
    s = melt(s, sphere(p - a, 0.05 * grow), 0.11);
    if (u < 0.75) s = melt(s, limb(p, fromCup(vec3(side * 0.22, 0.5, 0.08)), mix(a, b, 0.4), 0.17 * (1.0 - u * 1.3) * big, 0.05), 0.12);
    s = melt(s, sphere(p - flying(side, max(u * 0.93 - 0.03, 0.0)) - vec3(-0.22 * side * u, 0.3 * u, 0.1), 0.055 * grow), 0.05);
    s = min(s, sphere(p - flying(side, u * 1.02) - vec3(0.2 * side * u, 0.24 * u, -0.05), 0.042 * grow));
    d = min(d, s);
  }
  return d;
}
vec3 toHead(vec3 p) { vec3 h = p - crown; h.xz = yawH * h.xz; h.yz = nodH * h.yz; h.xy = tiltH * h.xy; return h; }
vec2 map(vec3 p) {
  vec2 r = vec2(1e3, 1.0);
  for (int i = 0; i < 5; i++) {
    float o = on[i];
    if (o <= 0.01) continue;
    float leg = min(limb(p, hip[i], knee[i], 0.05, 0.038), limb(p, knee[i], foot[i] + vec3(0.0, 0.2, -0.05), 0.038, 0.04));
    leg = melt(leg, sphere(p - knee[i], 0.056), 0.03) + 0.05 * (1.0 - o);
    r = near(r, vec2(leg, 1.0));
    float far = length(p - foot[i] - vec3(0.0, 0.12, 0.08));
    if (far > 0.55) r = near(r, vec2(far - 0.38, 2.0));
    else r = near(r, vec2(shoe(toShoe(p, foot[i], turn[i], toe[i]) / max(1.14 * o, 0.2)) * max(1.14 * o, 0.2), 2.0));
  }
  // the cup
  vec3 c = toCup(p);
  float far = length(c - vec3(0.0, 0.3, 0.0));
  if (far > 1.15) r = near(r, vec2(far - 0.9, 3.0));
  else {
    float l = length(c.xz), w = wide(c.y);
    vec2 d2 = vec2(l - w, abs(c.y - 0.3) - 0.3) + 0.045;
    float pot = (min(max(d2.x, d2.y), 0.0) + length(max(d2, 0.0)) - 0.045) * 0.88;
    pot = carve(pot, max(l - w + 0.05, 0.5 - c.y), 0.02);
    pot = melt(pot, torus(vec3((T > 4.0 && T < 6.0 ? abs(c.x) : c.x) - 0.47, c.z, (c.y - 0.31) * 0.92), 0.155, 0.044), 0.05);
    float plate = abs(c.y + 0.045 + clink * c.x - 0.09 * smoothstep(0.2, 0.56, l)) - 0.02;
    pot = min(pot, max(plate, l - 0.56) * 0.8 - 0.012);
    r = near(r, vec2(pot, 3.0));
    r = near(r, vec2(max(max(l - w + 0.045 - 1.1 * max(c.y - 0.585, 0.0), 0.35 - c.y), c.y - level(c)) * 0.75, 4.0));
    // wings, much too small
    vec3 g = vec3(abs(c.x) - 0.4, c.y - 0.34, c.z - 0.2 + 0.12 * step(c.x, 0.0));
    g.xy = rot(0.1 - flap) * g.xy;
    float wing = ellipsoid(g - vec3(0.14, 0.0, 0.0), vec3(0.2, 0.1, 0.055));
    wing = melt(wing, limb(g, vec3(0.16, 0.03, 0.0), vec3(0.42, 0.1, 0.0), 0.062, 0.03), 0.03);
    wing = melt(wing, limb(g, vec3(0.16, -0.01, 0.0), vec3(0.41, -0.02, 0.0), 0.06, 0.03), 0.02);
    wing = melt(wing, limb(g, vec3(0.14, -0.05, 0.0), vec3(0.34, -0.13, 0.0), 0.056, 0.03), 0.02);
    r = near(r, vec2(wing * 0.9, 5.0));
  }
  r = meltIn(r, vec2(spill(p), 4.0), 0.03);
  // the neck: one curve, by height
  float s = clamp((p.y - root_.y) / (crown.y - root_.y), 0.0, 1.0);
  vec3 mid = mix(root_, crown, s);
  mid.x -= curl * sin(s * 6.0) * (1.0 - 0.35 * s) + 0.12 * s * (1.0 - s);
  mid.z += 0.1 * sin(s * 5.0 + 0.4);
  float neck = (length(p - mid) - mix(0.108, 0.082, smoothstep(0.0, 0.5, s))) * 0.68;
  vec3 h = toHead(p);
  float hf = length(h - vec3(0.0, 0.0, 0.12)) - 0.55;
  if (hf > 0.2) return near(r, vec2(min(neck, hf), 5.0));
  float skull = melt(ellipsoid(h - vec3(0.0, 0.03, 0.02), vec3(0.185, 0.2, 0.22)), neck, 0.07);
  vec3 a = vec3(abs(h.x), h.yz);
  skull = melt(skull, limb(h, vec3(0.0, 0.18, -0.02), vec3(0.03, 0.4, -0.13), 0.035, 0.022), 0.05);
  skull = min(skull, melt(limb(a, vec3(0.01, 0.18, -0.03), vec3(0.1, 0.34, -0.16), 0.032, 0.02), 1e2, 0.02));
  r = near(r, vec2(skull, 5.0));
  float beak = melt(limb(h, vec3(0.0, 0.0, 0.17), vec3(0.0, -0.02, 0.4), 0.098, 0.082), limb(h, vec3(0.0, -0.02, 0.4), vec3(0.0, -0.2, 0.52), 0.08, 0.03), 0.06);
  vec3 j = h - vec3(0.0, -0.05, 0.15); j.yz = rot(0.75 * gape) * j.yz;
  float jaw = melt(limb(j, vec3(0.0, -0.01, 0.0), vec3(0.0, -0.06, 0.22), 0.07, 0.05), limb(j, vec3(0.0, -0.06, 0.22), vec3(0.0, -0.17, 0.3), 0.05, 0.022), 0.04);
  r = near(r, vec2(min(beak, jaw), 7.0));
  return near(r, vec2(sphere(a - vec3(0.108, 0.085, 0.13), 0.098), 6.0));
}

/** One side of the square. u: along and up, in: how that changes for every step into the wall. */
vec3 arcade(vec2 u, vec2 in_, vec3 paint, float sun, float soft) {
  float x = (fract(u.x / 1.9) - 0.5) * 1.9;
  vec2 a = vec2(x, u.y), b = a + in_ * 1.1;
  float hole = a.y > 1.75 ? length(a - vec2(0.0, 1.75)) - 0.66 : abs(a.x) - 0.66;
  float deep = b.y > 1.75 ? length(b - vec2(0.0, 1.75)) - 0.66 : abs(b.x) - 0.66;
  vec3 c = paint * (0.86 + 0.24 * noise(u * 1.7)) * sun;
  c = mix(c, vec3(0.9, 0.84, 0.74) * sun, smoothstep(soft, -soft, abs(hole - 0.09) - 0.07)); // white stone round the arch
  c = mix(c, vec3(0.9, 0.84, 0.74) * sun, smoothstep(soft, -soft, abs(u.y - 3.0) - 0.09));
  c *= 1.0 - 0.35 * smoothstep(0.0, 0.3, u.y - 2.5) * smoothstep(2.92, 2.88, u.y);
  float win = max(abs(x) - 0.26, abs(u.y - 3.85) - 0.38);
  c = mix(c, vec3(0.2, 0.42, 0.36) * sun, smoothstep(soft, -soft, max(abs(abs(x) - 0.42) - 0.14, abs(u.y - 3.85) - 0.4)));
  c = mix(c, vec3(0.12, 0.13, 0.18), smoothstep(soft, -soft, win));
  vec3 back = mix(vec3(0.3, 0.13, 0.09), vec3(0.1, 0.05, 0.07), smoothstep(0.0, 2.3, b.y));
  back = mix(back, vec3(0.85, 0.5, 0.28), sun * 0.8 * smoothstep(0.06, -0.06, b.y - 0.75 - b.x * 0.5));
  vec3 pier = mix(vec3(0.42, 0.24, 0.2), vec3(0.8, 0.55, 0.38), sun * smoothstep(0.0, 1.0, b.x));
  return mix(c, mix(pier, back, smoothstep(soft, -soft, deep)), smoothstep(soft, -soft, hole));
}
const float SQUARE = 0.5; // how far the square is turned from us
vec3 piazza(vec3 eye, vec3 d, float t) {
  vec2 v = d.xy / max(-d.z, 0.05);
  vec3 c = mix(vec3(0.5, 0.72, 0.86), vec3(0.05, 0.26, 0.62), smoothstep(0.02, 0.34, v.y));
  float cl = fbm(vec2(v.x * 5.0 + t * 0.05, v.y * 9.0 + 1.0));
  c = mix(c, vec3(0.95, 0.9, 0.88), smoothstep(0.5, 0.74, cl) * 0.85);
  // a tower behind the houses
  vec2 w = v - vec2(-0.105, 0.0);
  float tower = max(abs(w.x) - 0.028, w.y - 0.245), roof = max(abs(w.x) + (w.y - 0.245) * 0.55 - 0.036, 0.245 - w.y);
  vec3 brick = mix(vec3(0.72, 0.36, 0.22), vec3(0.42, 0.2, 0.2), smoothstep(-0.02, 0.03, w.x));
  brick = mix(brick, vec3(0.85, 0.75, 0.64), step(abs(w.y - 0.2), 0.004) + step(abs(w.y - 0.13), 0.003));
  brick = mix(brick, vec3(0.1, 0.06, 0.1), smoothstep(0.003, -0.003, max(abs(w.x) - 0.011, abs(w.y - 0.222) - 0.013)));
  c = mix(c, brick, smoothstep(0.004, -0.004, tower));
  c = mix(c, vec3(0.3, 0.42, 0.4), smoothstep(0.004, -0.004, roof));
  vec3 o = eye, e = d;
  o.xz = rot(SQUARE) * o.xz; e.xz = rot(SQUARE) * e.xz;
  float t1 = (-10.5 - o.z) / e.z, t2 = (4.6 - o.x) / e.x;
  if (t1 < 0.0) t1 = 1e3;
  if (t2 < 0.0) t2 = 1e3;
  bool first = t1 < t2;
  float k = min(t1, t2);
  vec3 q = o + e * k;
  float top = 4.55;
  if (k < 60.0) {
    vec3 wall = first ? arcade(vec2(q.x + 0.4, q.y), e.xy / abs(e.z), vec3(0.88, 0.5, 0.24), 1.0, 0.035)
                      : arcade(vec2(q.z + 0.3, q.y), e.zy / abs(e.x), vec3(0.6, 0.34, 0.33), 0.62, 0.035);
    wall = mix(wall, vec3(0.62, 0.26, 0.15), smoothstep(-0.03, 0.03, q.y - top + 0.16));
    c = mix(wall, c, smoothstep(-0.03, 0.03, q.y - top));
  }
  return c;
}
vec3 paving(vec3 q, float t) {
  vec2 g = rot(SQUARE) * q.xz * 1.05 + vec2(0.3, 0.1), f = abs(fract(g) - 0.5);
  float n = noise(q.xz * 7.0) * 0.5 + noise(q.xz * 1.4) * 0.5, odd = mod(floor(g.x) + floor(g.y), 2.0);
  vec3 c = mix(vec3(0.64, 0.38, 0.27), vec3(0.72, 0.6, 0.46), odd) * (0.78 + 0.4 * n);
  c = mix(c, vec3(0.3, 0.18, 0.15), smoothstep(0.47, 0.492, max(f.x, f.y)) * 0.7 * smoothstep(9.0, 3.0, length(q.xz)));
  return c;
}

vec3 film(vec2 p, float t) {
  pose(t);
  float boom = exp(-9.0 * part) * (1.0 - ease(6.0, 6.2, t)) * 0.012 + 0.04 * exp(-8.0 * max(t - 6.0, 0.0)) * step(6.0, t);
  p.y += boom * sin(part * 45.0);
  float in2 = ease(6.3, 7.3, t) * (1.0 - ease(7.7, 7.95, t));
  vec3 eye = vec3(0.5 * sin(t * PI / 4.0), 1.35, 7.0), to = vec3(0.02 - 0.06 * in2, 0.64 + 0.06 * in2 + 0.42 * hop, 0.0);
  float zoom = 2.62 + 0.3 * in2 + 0.1 * exp(-6.0 * part) * (1.0 - tired);
  vec3 d = ray(p, eye, to, zoom), l = normalize(vec3(-0.6, 0.78, 0.55));
  vec3 key = vec3(1.35, 1.12, 0.84), sky = vec3(0.36, 0.45, 0.64);
  float ground = d.y < -0.001 ? -eye.y / d.y : 1e3;
  vec3 c = piazza(eye, d, t);
  vec3 o2 = eye + d * min(ground, 60.0); vec2 r2 = rot(SQUARE) * o2.xz;
  if (ground < 60.0 && r2.y > -10.5 && r2.x < 4.6) {
    c = paving(o2, t) * mix(1.0, 0.55, smoothstep(2.6, 2.9, r2.x));
  } else ground = 1e3;
  vec3 a = (vec3(-1.75, 0.0, -0.9) - eye) / d, b = (vec3(1.75, 3.4, 1.0) - eye) / d, lo = min(a, b), hi = max(a, b);
  float from = max(lo.x, max(lo.y, lo.z)), till = min(hi.x, min(hi.y, hi.z));
  vec2 h = vec2(-1.0);
  if (till > from) h = march(eye + d * from, d, till - from);
  if (h.x < 0.0) {
    if (ground < 14.0) {
      vec3 q = o2;
      // what fell so far
      float wet = 1e3;
      for (int i = 0; i < 7; i++) {
        float k = float(i), age = t - k - 1.28;
        if (age < 0.0) break;
        float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
        vec2 m = q.xz - flying(side, 1.33).xz - vec2(0.12 * hash(k), 0.3 * hash(k + 5.0) - 0.1);
        float an = atan(m.y, m.x);
        wet = min(wet, length(m) - (0.1 + 0.16 * (1.0 - exp(-7.0 * age))) * (1.0 + 0.22 * sin(an * 5.0 + k) + 0.12 * sin(an * 9.0 + k * 3.0)));
      }
      wet = smoothstep(0.02, -0.02, wet) * (1.0 - ease(7.6, 8.0, t));
      c = mix(c, vec3(0.2, 0.075, 0.025), wet * 0.95);
      float lit = shadow(q + vec3(0.0, 0.01, 0.0), l, 9.0, 3.6), ao = open_(q, vec3(0, 1, 0));
      c *= mix(vec3(0.4, 0.4, 0.58), vec3(1.12, 1.06, 0.96), lit) * (0.4 + 0.6 * ao);
      vec3 up = normalize(vec3(0.05 * sin(q.x * 40.0), 1.0, 0.05 * sin(q.z * 37.0)));
      c += wet * (vec3(0.05, 0.055, 0.07) + key * 1.1 * pow(max(dot(up, normalize(l - d)), 0.0), 60.0) * lit);
    }
    // dust under the shoes
  } else {
    vec3 q = eye + d * (from + h.x), n = normalAt(q);
    float lit = shadow(q + n * 0.012, l, 9.0, 2.0), ao = open_(q, n), gloss = 0.3, id = h.y;
    vec3 col = vec3(0.8), glow = vec3(0.0);
    vec3 pink = vec3(0.93, 0.27, 0.4);
    if (id < 1.5) { // legs
      col = mix(vec3(0.95, 0.4, 0.42), vec3(0.78, 0.2, 0.3), 0.5 + 0.5 * sin(q.y * 70.0)); gloss = 0.5;
    } else if (id < 2.5) { // shoes
      vec3 s = vec3(0.0); float best = 1e3;
      for (int i = 0; i < 5; i++) { float m = length(q - foot[i] - vec3(0.0, 0.1, 0.06)) + 5.0 * step(on[i], 0.01); if (m < best) { best = m; s = toShoe(q, foot[i], turn[i], toe[i]) / max(1.14 * on[i], 0.2); } }
      col = vec3(0.93, 0.92, 0.92);
      col = mix(col, vec3(0.86, 0.8, 0.72), smoothstep(0.1, 0.092, s.y));
      col = mix(col, vec3(0.95, 0.25, 0.42), smoothstep(0.008, 0.0, abs(s.y - 0.062) - 0.01));
      col *= 1.0 - 0.45 * smoothstep(0.008, 0.0, abs(s.y - 0.1));
      float front = smoothstep(0.075, 0.06, abs(s.x)) * step(0.1, s.y) * smoothstep(-0.02, 0.02, s.z) * smoothstep(0.24, 0.2, s.z);
      col = mix(col, vec3(0.78, 0.77, 0.84), front);
      col = mix(col, vec3(0.2, 0.62, 0.72), front * smoothstep(0.012, 0.006, abs(fract((s.z + abs(s.x) * 0.25) * 17.0) - 0.5) / 17.0)); // laces
      float wave = s.y - 0.15 - 0.045 * sin(s.z * 14.0 + 0.6);
      col = mix(col, vec3(0.2, 0.62, 0.72), smoothstep(0.02, 0.014, abs(wave)) * smoothstep(0.075, 0.095, abs(s.x)) * smoothstep(0.24, 0.2, abs(s.z - 0.03)));
      col = mix(col, vec3(0.12, 0.08, 0.1), smoothstep(0.29, 0.31, s.y) * smoothstep(0.1, 0.085, length(s.xz - vec2(0.0, -0.06))));
      gloss = 0.6;
    } else if (id < 3.5) { // porcelain
      vec3 k = toCup(q);
      float an = atan(k.x, k.z), l_ = length(k.xz);
      col = vec3(0.92, 0.9, 0.88);
      if (k.y > 0.02 && l_ < wide(k.y) + 0.02) {
        col = mix(col, vec3(0.95, 0.35, 0.48), smoothstep(0.012, 0.004, abs(k.y - 0.12) - 0.022));
        vec2 z = vec2(fract(an * 2.2281 + 0.5) - 0.5, (k.y - 0.3) * 4.4); // hearts, because it is that kind of cup
        z.y -= abs(z.x) * 0.75;
        col = mix(col, vec3(0.93, 0.25, 0.4), smoothstep(0.02, -0.02, length(z * vec2(1.0, 0.9)) - 0.2));
        float cell = an * 2.2281 + 0.23, i = mod(floor(cell), 14.0), r0 = hash(i + 2.0);
        vec2 z2 = vec2((fract(cell) - 0.5) * 0.19 + 0.02 * (r0 - 0.5), 0.6 - k.y);
        float long_ = 0.1 + 0.36 * fract(r0 * 9.0) * (0.45 + 0.55 * ease(0.0, 5.0, t));
        float drip = r0 > 0.35 ? length(vec2(z2.x, max(z2.y - long_, 0.0))) - 0.026 - 0.014 * smoothstep(long_ - 0.1, long_, z2.y) : 1.0;
        drip = melt(drip, z2.y - 0.035 - 0.012 * sin(an * 5.0), 0.05);
        col = mix(col, vec3(0.2, 0.075, 0.025), smoothstep(0.006, -0.006, drip));
      } else col = mix(col, vec3(0.95, 0.35, 0.48), smoothstep(0.03, 0.02, abs(l_ - 0.52)) * step(k.y, 0.12));
      gloss = 0.95;
    } else if (id < 4.5) { // coffee
      vec3 k = toCup(q);
      float s = noise(vec3(q * 7.0 + vec3(0.0, -t, t * 0.6)));
      col = mix(vec3(0.17, 0.055, 0.015), vec3(0.62, 0.31, 0.1), smoothstep(0.45, 0.8, s) * 0.8);
      col = mix(col, vec3(0.72, 0.42, 0.18), smoothstep(0.5, 0.56, k.y) * smoothstep(0.7, 0.62, k.y) * smoothstep(0.42, 0.36, length(k.xz)) * 0.7);
      glow = vec3(0.3, 0.1, 0.02) * pow(1.0 - max(dot(n, -d), 0.0), 2.0);
      gloss = 1.0;
    } else if (id < 5.5) { // feathers
      float s = noise(q * vec3(16.0, 9.0, 16.0));
      col = mix(pink, vec3(1.0, 0.5, 0.55), s * 0.7);
      vec3 k = toHead(q);
      vec3 k2 = vec3(abs(k.x), k.yz);
      col = mix(col, vec3(0.98, 0.2, 0.3), 0.6 * smoothstep(0.12, 0.03, length(k2 - vec3(0.17, -0.06, 0.1))));
      vec3 g = toCup(q);
      if (abs(g.x) > 0.44 && g.y < 1.0) col = mix(col, vec3(0.75, 0.1, 0.25), smoothstep(0.62, 0.85, abs(g.x)));
      gloss = 0.22;
      glow = vec3(0.35, 0.06, 0.09) * pow(1.0 - max(dot(n, -d), 0.0), 2.0) * (0.4 + 0.6 * lit);
    } else if (id < 6.5) { // eyes
      vec3 k = toHead(q); vec3 e = vec3(abs(k.x) - 0.108, k.y - 0.085, k.z - 0.13);
      vec3 to_ = normalize(vec3(-0.3, 0.02 - 0.3 * tired, 1.0)), w = normalize(e * vec3(sign(k.x), 1.0, 1.0));
      if (k.x > 0.0) to_ = normalize(vec3(0.05, 0.02 - 0.3 * tired, 1.0));
      float r = length(w - to_);
      col = mix(vec3(0.97, 0.96, 0.95), vec3(0.95, 0.62, 0.08), smoothstep(0.56, 0.52, r));
      col = mix(col, vec3(0.015), smoothstep(0.38, 0.34, r));
      float lid = mix(0.095, -0.075, clamp(lids, 0.0, 1.0)) + 0.012 * sin(e.x * 30.0);
      float shut = smoothstep(-0.004, 0.004, e.y - lid);
      col += 1.4 * smoothstep(0.13, 0.09, length(w - normalize(to_ + vec3(-0.2, 0.24, 0.0)))) * (1.0 - shut);
      col = mix(col, vec3(0.55, 0.2, 0.62) * (1.0 - 0.95 * smoothstep(0.024, 0.014, e.y - lid)), shut);
      gloss = mix(0.95, 0.4, shut);
    } else { // the beak
      vec3 k = toHead(q);
      col = mix(vec3(0.98, 0.78, 0.66), vec3(0.04, 0.03, 0.05), smoothstep(0.395, 0.43, k.z - 0.35 * (k.y + 0.05)));
      col = mix(col, vec3(0.75, 0.1, 0.12), smoothstep(0.02, 0.1, gape) * smoothstep(0.35, 0.7, 1.0 - ao)); // inside
      gloss = 0.8;
    }
    c = shade(col, n, d, l, lit, ao, gloss, key, sky) + glow;
    c += col * vec3(0.5, 0.27, 0.15) * max(-n.y * 0.8 + 0.2, 0.0) * ao * 0.7; // the square shines back
  }
  // dust from under the shoes
  vec3 f_ = normalize(to - eye), r_ = normalize(cross(f_, vec3(0, 1, 0))), u_ = cross(r_, f_);
  float dust = 0.0, age = t < 6.0 ? part : (t - 6.0) * 1.4, much = t < 6.0 ? (t < 5.5 ? 0.6 : 0.0) : 1.2;
  if (age < 1.0) for (int i = 0; i < 5; i++) {
    if (on[i] < 0.5 || foot[i].y > 0.05) continue;
    vec3 k = foot[i] + vec3(0.0, 0.04, 0.15) - eye;
    vec2 v = p - zoom * vec2(dot(k, r_), dot(k, u_)) / dot(k, f_);
    v.x = abs(v.x) - 0.05 - 0.13 * sqrt(age); v.y -= 0.02 + 0.03 * age;
    v /= 0.022 + 0.05 * age;
    dust += exp(-dot(v, v)) * exp(-4.0 * age) * much;
  }
  c = mix(c, vec3(0.98, 0.86, 0.74), clamp(dust, 0.0, 0.8));
  return c;
}`,
};
