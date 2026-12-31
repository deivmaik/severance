// He sits in hot water and gives advice. There is one orange on his head. Do not look away. Do not blink either.
export default {
  id: 'capybara',
  user: 'calm.capy.wisdom',
  caption: 'He muted every channel and moved into the tub 🍊♨️ save this for Monday',
  sound: 'Original audio · warm water, no notifications',
  likes: '12.6M',
  comments: [
    ['inbox.coach.ai', 'This changed my morning routine. I no longer have one'],
    ['carol_in_accounting', 'so THAT is why the invoice is late'],
    ['tim.from.it', 'did the sunglasses just blink'],
    ['orange.facts.daily', 'There was always 1 orange 🍊'],
    ['user5518203', 'who is putting them there'],
    ['regional.manager.bot', 'Hi! Can you hop on a quick call?'],
    ['wellness.engine', 'Drink water. Sit in water. Subscribe'],
  ],
  seconds: 10.5,
  words: [[0.3, 1.6, 'I have not opened'], [1.6, 3.0, 'my inbox since March'], [3.6, 5.1, 'nobody noticed'], [5.6, 7.0, 'it was never urgent'], [7.6, 9.1, 'be the orange']],
  glsl: /* glsl */`
#define ONCE 0.5984 // one turn in the length of the film, so that the end fits the start
#define WATER -0.56
float count, before, age, lids, turn, back_, chew, ear; vec3 headAt;
float k(float a, float b) { return smoothstep(a, b, T); }
void blink(float at, float n) { // while the eyes are shut, somebody does something
  lids = max(lids, k(at - 0.17, at - 0.05) * (1.0 - k(at + 0.06, at + 0.24)));
  if (T > at) { before = count; count = n; age = T - at; }
}
vec3 toHead(vec3 p) { p -= headAt; p.xz *= rot(turn); p.yz *= rot(0.09); return p; }
float lean(float h) { return h * h * (0.032 * sin(T * ONCE * 4.0 - h * 0.7) + 0.05 * exp(-2.2 * age) * sin(age * 9.0) * step(1.5, count)); }
float fresh(float i) { return i < before - 0.5 || count < 1.5 ? 1.0 : 1.0 - exp(-9.0 * age) * cos(15.0 * age); }
float lens(vec2 g) { vec2 q = abs(g) - vec2(0.128, 0.09) + 0.055; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.055; }

/** 1 fur, 2 lenses, 3 frames, 5 oranges, 6 leaf, 7 wood, 8 snow, 9 stone, 10 lamp, 11 duck, 12 beak */
vec2 map(vec3 p) {
  vec2 r = vec2(1e3, 1.0);
  float far = length((p - vec3(0.0, -0.1, 0.0)) * vec3(1.0, 1.0, 0.8)) - 1.05;
  if (far > 0.3) r.x = far;
  else {
    float d = ellipsoid(p - vec3(0.0, -0.86, -0.42), vec3(0.66, 0.62, 0.86));
    d = melt(d, limb(p, vec3(0.0, -0.6, -0.12), headAt - vec3(0.0, 0.05, 0.08), 0.42, 0.27), 0.2);
    vec3 q = toHead(p), m = vec3(abs(q.x), q.yz);
    float h = ellipsoid(q - vec3(0.0, 0.0, -0.06), vec3(0.265, 0.275, 0.36));
    h = melt(h, box(q - vec3(0.0, -0.085, 0.30), vec3(0.185, 0.205, 0.40), 0.125), 0.10); // the brick at the front of it
    h = melt(h, ellipsoid(m - vec3(0.115, -0.11, 0.56), vec3(0.105, 0.135, 0.13)), 0.06);
    h = melt(h, ellipsoid(q - vec3(0.014 * chew, -0.285, 0.38), vec3(0.14, 0.075, 0.25)), 0.05);
    h = carve(h, ellipsoid(m - vec3(0.088, 0.045, 0.705), vec3(0.034, 0.018, 0.05)), 0.02);
    h = carve(h, ellipsoid(q - vec3(0.014 * chew, -0.215 + 1.3 * q.x * q.x, 0.66), vec3(0.15, 0.008, 0.14)), 0.018);
    vec3 e = m - vec3(0.195, 0.215, -0.20); e.xy *= rot(0.55 + ear * step(0.0, q.x)); e.y -= 0.045;
    h = melt(h, carve(ellipsoid(e, vec3(0.055, 0.075, 0.035)), ellipsoid(e - vec3(0.0, 0.01, 0.035), vec3(0.034, 0.05, 0.026)), 0.01), 0.03);
    d = melt(d, h, 0.12);
    r = vec2(d, 1.0);
    vec3 g = m - vec3(0.156, 0.195, 0.315); g.z += 0.7 * g.x * g.x + 0.5 * g.x * step(0.0, g.x) * 0.3; g.xy *= rot(0.07);
    float w = lens(g.xy);
    r = near(r, vec2(max(w, abs(g.z) - 0.012), 2.0));
    float frame = max(abs(w - 0.004) - 0.014, abs(g.z) - 0.024) - 0.004;
    frame = min(frame, min(capsule(m, vec3(0.0, 0.225, 0.322), vec3(0.04, 0.22, 0.32), 0.016), capsule(m, vec3(0.292, 0.24, 0.27), vec3(0.225, 0.20, -0.16), 0.015)));
    r = near(r, vec2(frame * 0.9, 3.0));
  }
  // The oranges
  vec3 o = p - headAt - vec3(0.0, 0.378, -0.05);
  float st = 0.232, top = (count - 1.0) * st, fo = max(max(length(o.xz) - 0.45, -o.y - 0.3), o.y - top - 0.5);
  if (fo > 0.2) r = near(r, vec2(fo, 5.0));
  else {
    float i0 = clamp(floor(o.y / st + 0.5), 0.0, count - 1.0);
    for (int j = 0; j < 2; j++) { // the new ones grow out of the old ones
      float i = min(i0 + float(j), count - 1.0), s = fresh(i), y = min(i, before - 1.0) * st + max(i - before + 1.0, 0.0) * st * mix(1.0, s, step(before - 0.5, i));
      vec3 c = o - vec3(lean(y) + 0.02 * (hash(i + 2.0) - 0.5), y, 0.02 * (hash(i + 5.0) - 0.5));
      r = near(r, vec2(ellipsoid(c, vec3(0.138, 0.124, 0.138) * (0.93 + 0.12 * hash(i)) * max(s, 0.05)), 5.0));
    }
    top = min(count, before) * st - st + max(count - before, 0.0) * st * fresh(count - 1.0);
    vec3 l = o - vec3(lean(top), top + 0.118 * min(fresh(count - 1.0), 1.1), 0.0); float s2 = max(fresh(count - 1.0), 0.05);
    vec3 b = l - vec3(0.062, 0.035, 0.02); b.xy *= rot(0.45); b.y += 2.2 * b.x * b.x;
    r = near(r, vec2(min(capsule(l, vec3(0.0), vec3(0.008, 0.045, 0.0), 0.01), ellipsoid(b, vec3(0.075, 0.009, 0.036) * s2) * 0.8), 6.0));
  }
  // The tub
  float a = atan(p.x, p.z), rr = length(p.xz);
  float wall = max(abs(rr - 1.46) - 0.075 - 0.006 * cos(a * 44.0), p.y + 0.42) - 0.012;
  r = near(r, vec2(wall * 0.95, 7.0));
  float pile = 0.055 + 0.03 * sin(a * 5.0 + 1.0) + 0.022 * sin(a * 11.0 + 2.0);
  pile *= smoothstep(0.45, 0.75, abs(a));
  r = near(r, vec2((length(vec2(rr - 1.46, (p.y + 0.42) * 1.25)) - pile - 0.02) * 0.75, 8.0));
  if (p.z > 0.6) { // hands on the edge
    vec3 m = vec3(abs(p.x) - 0.40, p.y, p.z);
    float d = limb(m, vec3(-0.02, -0.72, 0.85), vec3(0.0, -0.36, 1.40), 0.13, 0.095);
    vec3 t = m - vec3(0.0, -0.40, 1.52); t.x = abs(abs(t.x) - 0.052) - 0.026;
    d = melt(d, capsule(t, vec3(0.0, 0.03, -0.04), vec3(0.0, -0.045, 0.055), 0.026), 0.03);
    r = near(r, vec2(d, 1.0));
  }
  { // a friend
    vec3 q = p - vec3(-0.66 + 0.05 * sin(T * ONCE * 2.0), WATER + 0.06 + 0.012 * sin(T * ONCE * 5.0), 0.72 + 0.04 * cos(T * ONCE * 2.0)); q.xz *= rot(0.5 + 0.35 * sin(T * ONCE));
    float f = length(q) - 0.3;
    if (f > 0.1) r = near(r, vec2(f, 11.0));
    else {
      float d = melt(ellipsoid(q, vec3(0.10, 0.075, 0.135)), limb(q, vec3(0.0, 0.03, -0.1), vec3(0.0, 0.085, -0.16), 0.045, 0.01), 0.04);
      d = melt(d, sphere(q - vec3(0.0, 0.125, 0.06), 0.072), 0.02);
      r = near(r, vec2(d, 11.0));
      r = near(r, vec2(ellipsoid(q - vec3(0.0, 0.112, 0.135), vec3(0.036, 0.014, 0.036)), 12.0));
      if (count > 6.5) r = near(r, vec2(sphere(q - vec3(0.0, 0.235, 0.055), 0.05 * fresh(count)), 5.0)); // he too
    }
  }
  { // a stone lamp in the snow
    vec3 q = p - vec3(1.75, -0.35, -1.7); float f = length(q * vec3(1.0, 0.6, 1.0)) - 0.75;
    if (f > 0.2) r = near(r, vec2(f, 9.0));
    else {
      r = near(r, vec2(min(box(q - vec3(0.0, -0.65, 0.0), vec3(0.11, 0.55, 0.11), 0.03), min(box(q - vec3(0.0, -0.1, 0.0), vec3(0.26, 0.05, 0.26), 0.03), box(vec3(abs(q.x) - 0.17, q.y - 0.12, abs(q.z) - 0.17), vec3(0.03, 0.2, 0.03), 0.01))), 9.0));
      r = near(r, vec2(box(q - vec3(0.0, 0.1, 0.0), vec3(0.15, 0.17, 0.15), 0.02), 10.0));
      r = near(r, vec2(ellipsoid(q - vec3(0.0, 0.34, 0.0), vec3(0.42, 0.16, 0.42)), 8.0));
    }
  }
  return r;
}

float edge; vec2 closest; // how near a ray that missed came to something, and where
vec2 go(vec3 o, vec3 d, float t, float far) {
  edge = 1.0;
  for (int i = 0; i < 80; i++) { vec2 h = map(o + d * t); if (h.x < 0.0008 * (1.0 + t)) return vec2(t, h.y); float e = h.x / t; if (e < edge) { edge = e; closest = vec2(t, h.y); } t += h.x * 0.92; if (t > far) break; }
  return vec2(-1.0);
}
vec3 comb(vec3 n, vec3 p, float much) { return normalize(n + much * (vec3(noise(p), noise(p + 19.7), noise(p + 41.3)) - 0.5)); }

float pine(vec2 q, float h, out float snow) {
  h = max(h, 0.002); if (q.y > h) { snow = 0.0; return -1.0; }
  float t = q.y / h, x = q.x / h, tier = fract(t * 6.0 + 9.0 * x * x + 0.18 * sin(x * 70.0));
  snow = 0.85 * smoothstep(0.55, 0.05, tier) * smoothstep(0.0, 0.08, 1.0 - t);
  return h * (0.30 * (1.02 - t) * (1.15 - 0.6 * tier) - abs(x));
}
vec3 trees(vec3 c, vec2 q, float wide, float high, vec3 dark, vec3 white, float soft, float seed_) {
  for (int j = 0; j < 2; j++) {
    float x = q.x / wide + 0.5 * float(j), i = floor(x) + 31.0 * float(j) + seed_, s; vec2 z = vec2((fract(x) - 0.5 + 0.3 * (hash(i) - 0.5)) * wide, q.y);
    float d = pine(z, high * (0.65 + 0.6 * hash(i + 0.5)) * mix(1.0, smoothstep(0.02, 0.22, abs(q.x - 0.02)), step(0.2, high)), s);
    c = mix(c, mix(dark, white, s), smoothstep(-soft, soft, d));
  }
  return c;
}
/** Behind all of it: the evening, a mountain, the wood, a house where somebody is still online. */
vec3 garden(vec3 d) {
  vec2 q = vec2(d.x, d.y) / max(-d.z, 0.05); q = clamp(q, -4.0, 4.0);
  vec3 c = mix(vec3(1.0, 0.50, 0.36), vec3(0.62, 0.30, 0.50), smoothstep(0.0, 0.09, q.y));
  c = mix(c, vec3(0.17, 0.20, 0.50), smoothstep(0.05, 0.19, q.y)); c = mix(c, vec3(0.03, 0.07, 0.24), smoothstep(0.16, 0.5, q.y));
  c += vec3(0.6, 0.25, 0.10) * exp(-90.0 * dot((q - vec2(0.09, 0.06)) * vec2(0.6, 1.0), (q - vec2(0.09, 0.06)) * vec2(0.6, 1.0)));
  c = mix(c, vec3(0.85, 0.36, 0.40), 0.45 * smoothstep(0.5, 0.8, fbm(q * vec2(5.0, 22.0) + 3.0)) * smoothstep(0.3, 0.08, q.y));
  vec2 s = q * 46.0, si = floor(s); float star = hash(si); c += vec3(0.9, 0.9, 1.1) * step(0.93, star) * smoothstep(0.12, 0.0, length(fract(s) - 0.5 - 0.3 * (vec2(star * 13.0, star * 29.0) - floor(vec2(star * 13.0, star * 29.0)) - 0.5))) * smoothstep(0.2, 0.4, q.y);
  float m = 0.085 + 0.10 * exp(-60.0 * (q.x + 0.05) * (q.x + 0.05)) + 0.03 * noise(vec2(q.x * 26.0, 1.0)) + 0.014 * noise(vec2(q.x * 80.0, 5.0)); // the mountain
  vec3 rock = mix(vec3(0.30, 0.26, 0.52), vec3(1.0, 0.55, 0.50), smoothstep(0.35, 0.7, 0.7 * noise(vec2(q.x * 34.0 + q.y * 30.0, q.y * 8.0)) + 0.3 * noise(q * vec2(110.0, 60.0))) * smoothstep(0.03, 0.13, q.y));
  c = mix(c, rock, smoothstep(0.002, -0.002, q.y - m));
  c = trees(c, q - vec2(0.0, 0.006), 0.05, 0.095, vec3(0.16, 0.17, 0.36), vec3(0.42, 0.38, 0.62), 0.0022, 3.0);
  c = mix(c, mix(vec3(0.34, 0.36, 0.66), vec3(0.62, 0.48, 0.68), smoothstep(0.0, 0.03, q.y)), smoothstep(0.003, -0.003, q.y - 0.022 - 0.014 * sin(q.x * 14.0 + 1.0)));
  vec2 h = q - vec2(-0.135, 0.012); // the house
  float roof = max(abs(h.x) * 0.72 + h.y - 0.092, 0.034 - h.y);
  c = mix(c, vec3(0.13, 0.07, 0.07) * (0.8 + 0.4 * step(0.5, fract(h.y * 130.0))), smoothstep(0.0015, -0.0015, max(abs(h.x) - 0.058, max(h.y - 0.05, -h.y - 0.01))));
  c = mix(c, vec3(0.62, 0.62, 0.92), smoothstep(0.002, -0.002, roof));
  vec2 win = abs(vec2(abs(h.x) - 0.026, h.y - 0.020)) - vec2(0.012, 0.011);
  c = mix(c, vec3(2.0, 1.15, 0.38), smoothstep(0.0015, -0.0015, max(win.x, win.y)));
  c += vec3(0.75, 0.34, 0.08) * exp(-900.0 * dot(h - vec2(0.0, 0.015), h - vec2(0.0, 0.015)));
  c = trees(c, q + vec2(0.05, 0.03), 0.15, 0.27, vec3(0.03, 0.07, 0.13), vec3(0.36, 0.42, 0.70), 0.003, 11.0);
  for (int i = 0; i < 2; i++) { // lights on a wire
    float f = float(i), x = q.x + 0.31 * f - 0.06, y = 0.205 + 0.055 * f + 0.55 * x * x + 0.003 * sin(T * ONCE * 3.0 + q.x * 9.0);
    float n = q.x / 0.052 + 0.4 * f, b = floor(n); vec2 z = vec2((fract(n) - 0.5) * 0.052, q.y - y + 0.007);
    vec3 hue = 0.75 + 0.5 * cos(b * 2.1 + vec3(0.0, 1.6, 3.6)); hue = mix(hue, vec3(1.3, 0.8, 0.35), 0.55);
    c = mix(c, vec3(0.02), 0.8 * smoothstep(0.0016, 0.0006, abs(q.y - y)));
    float tw = 0.8 + 0.2 * sin(T * ONCE * 8.0 + b * 2.4);
    c += hue * tw * (1.9 * smoothstep(0.0062, 0.004, length(z * vec2(1.0, 0.8))) + 0.6 * exp(-5200.0 * dot(z, z)));
  }
  return c;
}
vec3 ground(vec3 w) {
  float r = length(w.xz), n = noise(w.xz * 1.3) + 0.4 * noise(w.xz * 5.0);
  vec3 c = mix(vec3(0.20, 0.24, 0.50), vec3(0.44, 0.44, 0.74), 0.6 * n) * smoothstep(1.45, 2.3, r);
  vec2 l = w.xz - vec2(1.75, -1.7);
  return c + vec3(1.0, 0.48, 0.14) * (1.1 * exp(-1.6 * dot(l, l)) + 0.12 * exp(-0.2 * r));
}
vec3 light = normalize(vec3(-0.62, 0.62, 0.75));
vec3 paint(vec3 q, float id, vec3 d, bool good) {
  vec3 n = normalAt(q), c = vec3(1.0), key = vec3(1.42, 1.12, 0.82), sky = vec3(0.29, 0.36, 0.62);
  float gloss = 0.1, lit = good ? shadow(q + n * 0.015, light, 7.0, 2.2) : 0.8, ao = good ? open_(q, n) : 1.0;
  if (id < 1.5) {
    vec3 h = toHead(q), m = vec3(abs(h.x), h.yz);
    bool face = length(h - vec3(0.0, -0.05, 0.2)) < 0.70 && q.z > -0.4 && q.y > -0.46;
    float on = face ? smoothstep(0.70, 0.52, length(h - vec3(0.0, -0.05, 0.2))) * smoothstep(-0.46, -0.32, q.y) : 0.0, blunt = smoothstep(0.52, 0.66, h.z); // the hair runs back over the head, and down at the front
    float down = 0.55 * noise(q * vec3(125.0, 24.0, 70.0)) + 0.45 * noise(q * vec3(60.0, 13.0, 40.0)), hair = mix(down, 0.55 * noise(h * vec3(150.0, 150.0, 40.0)) + 0.45 * noise(h * vec3(70.0, 70.0, 22.0)), on * (1.0 - blunt));
    hair = 0.5 + (hair - 0.5) * mix(1.15, 0.6, blunt * on);
    c = mix(vec3(0.235, 0.135, 0.075), vec3(0.45, 0.285, 0.165), hair);
    if (face) {
      c = mix(c, vec3(0.50, 0.36, 0.24), 0.45 * smoothstep(0.0, -0.16, h.y) * smoothstep(0.0, 0.4, h.z)); // a pale chin
      float nose = length((h.xy - vec2(0.0, 0.05)) * vec2(0.95, 1.5)) + 0.02 * hair;
      c = mix(c, vec3(0.075, 0.045, 0.042), smoothstep(0.155, 0.125, nose) * smoothstep(0.53, 0.62, h.z)); gloss = mix(gloss, 0.55, smoothstep(0.15, 0.12, nose) * smoothstep(0.53, 0.62, h.z));
      c = mix(c, vec3(0.02, 0.008, 0.008), smoothstep(1.25, 0.95, length((m - vec3(0.088, 0.045, 0.69)) / vec3(0.034, 0.019, 0.07))));
      float lip = abs(h.y + 0.215 - 1.3 * h.x * h.x);
      c = mix(c, vec3(0.07, 0.025, 0.02), max(smoothstep(0.012, 0.004, lip) * smoothstep(0.19, 0.16, m.x), smoothstep(0.009, 0.004, m.x) * step(h.y, -0.03) * step(-0.215, h.y)) * smoothstep(0.40, 0.5, h.z));
      c = mix(c, vec3(0.20, 0.09, 0.05), 0.7 * smoothstep(0.075, 0.03, length(m.xy - vec2(0.225, 0.26))) * step(-0.2, h.z));
    } else if (q.z > 0.6) { gloss = 0.35; c = mix(c * 0.62, vec3(0.05, 0.03, 0.03), smoothstep(-0.425, -0.445, q.y) * step(1.50, q.z)); } else gloss = 0.25; // wet, with little claws
    c *= mix(0.5, 1.0, smoothstep(WATER, WATER + 0.12, q.y));
    n = comb(n, on > 0.5 && blunt < 0.5 ? h * vec3(70.0, 70.0, 16.0) : q * vec3(64.0, 13.0, 44.0), 0.42);
    float snowy = smoothstep(0.62, 0.8, n.y) * smoothstep(0.52, 0.7, noise(q * 16.0)) * step(q.z, 0.5);
    c = mix(c, vec3(0.85, 0.88, 1.0), 0.8 * snowy);
  } else if (id < 2.5) {
    vec3 h = toHead(q); vec2 g = vec2(abs(h.x) - 0.156, h.y - 0.195);
    vec3 r = reflect(d, normalize(n + vec3(0.9 * g.x * sign(h.x), 1.3 * g.y, 0.0)));
    c = vec3(0.02, 0.015, 0.03) + 0.75 * garden(normalize(vec3(r.x * 0.5, 0.02 + 0.5 * g.y * 1.6 + 0.12 * r.y, -1.0))) * (0.35 + 0.65 * smoothstep(-0.09, 0.09, g.y));
    c += vec3(1.4, 1.1, 0.8) * smoothstep(0.022, 0.012, abs(g.x * sign(h.x) + 0.6 * g.y + 0.05)) * 0.35;
    float lid = 0.105 - 0.21 * lids + 0.5 * g.x * g.x;
    if (g.y > lid) { vec3 skin = mix(vec3(0.42, 0.26, 0.15), vec3(0.66, 0.44, 0.27), noise(h * vec3(50.0, 90.0, 20.0))) * (0.75 + 0.35 * smoothstep(-0.1, 0.1, g.y)); return mix(shade(skin, n, d, light, lit, ao, 0.1, key, sky), vec3(0.03, 0.01, 0.01), max(smoothstep(0.018, 0.008, g.y - lid), smoothstep(0.7, 1.0, lids) * smoothstep(0.012, 0.006, abs(g.y + 0.032 - 3.0 * g.x * g.x)) * smoothstep(0.088, 0.08, abs(g.x)))); }
    return c;
  } else if (id < 3.5) { c = vec3(0.02, 0.018, 0.025); gloss = 0.6; }
  else if (id < 5.5) {
    vec3 o = q - headAt - vec3(0.0, 0.378, -0.05);
    c = mix(vec3(1.0, 0.36, 0.02), vec3(1.0, 0.50, 0.04), noise(q * 9.0)); gloss = 0.62;
    n = comb(n, q * 95.0, 0.22); sky *= 0.9;
  } else if (id < 6.5) { c = vec3(0.14, 0.48, 0.08); gloss = 0.6; }
  else if (id < 7.5) {
    float a = atan(q.x, q.z), v = floor(a * 44.0 / (2.0 * PI) + 0.5);
    c = mix(vec3(0.34, 0.15, 0.06), vec3(0.62, 0.32, 0.14), hash(v)) * (0.75 + 0.5 * noise(vec2(a * 60.0, q.y * 5.0 + v)));
    if (q.y < -0.60 && q.y > -0.72 && length(q.xz) > 1.5) { c = vec3(0.26, 0.24, 0.27) * (0.7 + 0.6 * noise(vec2(a * 9.0, 2.0))); gloss = 0.75; } else gloss = 0.25;
    if (n.y > 0.7) c = mix(vec3(0.60, 0.33, 0.16), vec3(0.75, 0.46, 0.25), noise(vec2(a * 70.0, length(q.xz) * 30.0)));
  } else if (id < 8.5) { c = vec3(0.86, 0.90, 1.0); gloss = 0.15; n = comb(n, q * 26.0, 0.35); sky *= 1.35; }
  else if (id < 9.5) c = vec3(0.34, 0.33, 0.38) * (0.7 + 0.5 * noise(q * 20.0));
  else if (id < 10.5) return vec3(2.6, 1.35, 0.42) * (0.9 + 0.1 * sin(T * ONCE * 12.0));
  else if (id < 11.5) {
    vec3 u = q - vec3(-0.66 + 0.05 * sin(T * ONCE * 2.0), WATER + 0.06 + 0.012 * sin(T * ONCE * 5.0), 0.72 + 0.04 * cos(T * ONCE * 2.0)); u.xz *= rot(0.5 + 0.35 * sin(T * ONCE));
    c = mix(vec3(1.0, 0.76, 0.05), vec3(0.01), smoothstep(0.016, 0.012, length(vec2(abs(u.x) - 0.036, u.y - 0.145))) * step(0.09, u.z)); gloss = 0.7;
  } else { c = vec3(1.0, 0.32, 0.02); gloss = 0.6; }
  vec3 o = shade(c, n, d, light, lit, ao, gloss, key, sky);
  vec3 lamp = vec3(1.75, -0.2, -1.7) - q; o += c * vec3(1.6, 0.72, 0.22) * max(dot(n, normalize(lamp)), 0.0) / (0.6 + dot(lamp, lamp)) * ao;
  o += (0.25 + c) * vec3(0.95, 0.42, 0.40) * pow(1.0 - max(dot(n, -d), 0.0), 3.0) * max(-n.z + 0.45, 0.0) * smoothstep(-0.3, 0.6, n.y + 0.3) * ao * 0.7; // the last of the sun
  return o + c * vec3(0.10, 0.20, 0.20) * max(-n.y, 0.0) * smoothstep(1.2, 0.0, q.y - WATER) * ao;
}
float steam(vec2 p, float s) { vec2 q = vec2(p.x * 2.6 + s, p.y * 1.7 - T * 0.36); q.x += 0.7 * noise(q * 1.2 + 4.0); return smoothstep(0.36, 0.72, fbm(q)); }

vec3 film(vec2 p, float t) {
  count = 1.0; before = 1.0; age = 9.0; lids = 0.0;
  blink(3.25, 2.0); blink(4.3, 3.0); blink(5.3, 5.0); blink(6.25, 7.0); blink(7.15, 9.0); blink(9.25, 1.0);
  if (t > 9.25) before = 1.0;
  turn = -0.2 - 1.05 * (1.0 - k(0.7, 2.9) + k(9.4, 10.5)); chew = sin(t * ONCE * 14.0) * (0.4 + 0.6 * k(3.0, 3.6) * (1.0 - k(8.6, 9.4)));
  ear = 0.45 * exp(-9.0 * abs(t - 2.2)) * sin(t * 40.0) + 0.45 * exp(-9.0 * abs(t - 8.2)) * sin(t * 40.0);
  headAt = vec3(0.0, 0.03 + 0.012 * sin(t * ONCE * 4.0) - 0.05 * exp(-5.0 * age) * step(1.5, count) * abs(cos(age * 9.0)), 0.06);
  back_ = (0.10 * k(3.25, 3.9) + 0.14 * k(4.3, 5.0) + 0.26 * k(5.3, 6.0) + 0.25 * k(6.25, 6.95) + 0.25 * k(7.15, 7.95)) * (1.0 - k(9.3, 10.5));
  vec3 aim = vec3(0.03 * sin(t * ONCE), mix(-0.03, 0.42, back_), 0.0), eye0 = aim + vec3(0.10 * sin(t * ONCE * 2.0), mix(0.62, 0.72, back_), mix(3.9, 6.4, back_));
  vec3 d = ray(p, eye0, aim, 2.5), c;
  float tg = d.y < 0.0 ? (-1.55 - eye0.y) / d.y : 1e3, tw = d.y < 0.0 ? (WATER - eye0.y) / d.y : 1e3;
  vec3 w = eye0 + d * tw; bool wet = length(w.xz) < 1.42;
  float mist = steam(p * (1.0 + 0.6 * back_), 3.0) * smoothstep(-0.45, -0.1, p.y) * smoothstep(0.75, 0.0, p.y);
  vec2 h = go(eye0, d, 1.8, wet ? tw : 12.0);
  if (h.x > 0.0) c = paint(eye0 + d * h.x, h.y, d, true);
  else {
    float e = edge; vec2 cl = closest;
    if (wet) {
      vec2 u = w.xz; float r = length(u - vec2(0.0, -0.1));
      vec2 s = vec2(noise(u * 6.0 + vec2(0.0, t * 0.7)), noise(u * 6.0 + vec2(31.0, -t * 0.6))) - 0.5;
      vec3 n = normalize(vec3(s.x * 0.24, 1.0, s.y * 0.24) + 0.05 * sin(26.0 * r - t * ONCE * 12.0) * exp(-1.2 * r) * vec3(u.x, 0.0, u.y));
      vec3 rd = reflect(d, n); rd.y = abs(rd.y);
      vec2 g = go(w, rd, 0.03, 4.0);
      vec3 b = g.x > 0.0 ? paint(w + rd * g.x, g.y, rd, false) * 0.8 : garden(vec3(rd.xy, -abs(rd.z)));
      c = mix(vec3(0.03, 0.17, 0.20) + vec3(0.02, 0.10, 0.10) * s.x, b, 0.22 + 0.7 * pow(1.0 - max(dot(-d, n), 0.0), 3.0));
      c += vec3(0.30, 0.26, 0.30) * smoothstep(0.10, 0.0, map(w).x);
    } else {
      c = tg < 1e2 && d.z < 0.0 && d.y < -0.004 ? mix(ground(eye0 + d * tg), vec3(0.34, 0.34, 0.62), smoothstep(8.0, 60.0, tg)) : garden(d);
      if (d.y > -0.05) c = mix(c, garden(d), smoothstep(-0.05, -0.02, d.y));
      c = mix(c, vec3(0.80, 0.68, 0.86), 0.75 * mist);
    }
    if (e < (cl.y < 1.5 ? 0.009 : 0.0016)) { vec3 q = eye0 + d * cl.x; c = mix(c, paint(q, cl.y, d, true), smoothstep(0.0016 + (cl.y < 1.5 ? 0.0065 : 0.0) * noise(q * vec3(60.0, 30.0, 60.0)), 0.0, e)); }
  }
  float front = steam(p * vec2(1.3, 1.2) * (1.0 + 0.6 * back_), 11.0) * smoothstep(-0.5, -0.22, p.y) * smoothstep(0.35, -0.2, p.y);
  c = mix(c, vec3(0.88, 0.76, 0.86), 0.55 * front * (1.0 - 0.8 * exp(-9.0 * dot(p - vec2(0.0, -0.02), p - vec2(0.0, -0.02)))));
  for (int i = 0; i < 3; i++) { // snow
    float f = float(i), z = 5.0 - 1.3 * f; vec2 s = p * z + vec2(0.35 * sin(t * ONCE * (2.0 + f) + p.y * 2.0), t * (4.0 + 2.0 * f) / 10.5); vec2 g = floor(s); vec2 o = fract(s) - 0.5 - 0.6 * (vec2(hash(g + vec2(7.0 * f, 0.0)), hash(g + 13.0)) - 0.5);
    c = mix(c, vec3(0.92, 0.92, 1.05), (0.75 - 0.18 * f) * smoothstep(0.05 + 0.025 * f, 0.012, length(o)) * step(0.35, hash(g + 3.0 + f)));
  }
  return c;
}`,
};
