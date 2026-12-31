// A garden camera at night. Five bunnies on a trampoline, then four, then one that is too big.
export default {
  id: 'bunnies',
  user: 'backyard.wildlife.4k.real',
  caption: 'My garden camera at 3 AM 🐇 I do not own a trampoline',
  sound: 'Original audio · boing (slowed + reverb)',
  likes: '8.7M',
  comments: [
    ['carol_from_next_door', 'So precious. Sharing with my sister and my dentist'],
    ['bunny.counter.88', '5 bunnies. then 4. then 1 but it counts as 9'],
    ['nightcam_expert', 'normal behavior for february 31'],
    ['trampoline.reviews', 'weight limit is 100 kg. asking for the rabbit'],
    ['verified_human_22', 'one of them has 3 ears. I will not say which'],
    ['dave.has.a.lawn', 'where did the first one go. where did he GO'],
  ],
  seconds: 10,
  words: [[0.4, 2.2, 'caught on my garden camera'], [3.5, 5.1, 'where did he go'], [6.9, 8.9, 'he came back']],
  glsl: /* glsl */`
#define MAT 0.75
#define LAND 5.6
vec4 B[6]; // where a bunny stands, and its size
vec4 S[6]; // squash, turn, nod, roll
vec4 E[6]; // ears (1 up, -1 back), legs out, how deep the mat is under it, eyes open
vec3 eye, at_;

void put(int i, vec3 p, float size, float squash, float turn, float nod, float roll_, float ears, float legs, float deep, float lids) {
  B[i] = vec4(p, size); S[i] = vec4(squash, turn, nod, roll_); E[i] = vec4(ears, legs, deep, lids);
}
/** Where everybody is at t. Once per pixel, not once per step. */
void stage(float t) {
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    vec2 home = i == 0 ? vec2(-0.9, 0.3) : i == 1 ? vec2(-0.44, -0.55) : i == 2 ? vec2(0.0, 0.5) : i == 3 ? vec2(0.46, -0.5) : vec2(0.9, 0.3);
    float turn = i == 0 ? -0.35 : i == 1 ? -0.15 : i == 2 ? 0.0 : i == 3 ? 0.2 : 0.4;
    float size = i == 2 ? 0.88 : 0.8 + 0.12 * hash(f + 3.0);
    float P = 0.95, c = 0.3, u = fract((t - 0.05 - (f - 2.0) * 0.19) / P);
    float lively = 1.0 - 0.96 * smoothstep(2.5, 3.6, t);
    float k = u < c ? sin(PI * u / c) : 0.0, a = (u - c) / (1.0 - c), air = step(c, u);
    float up = 1.0 - 2.0 * a; // speed: 1 just off the mat, -1 just before it
    float y = (air * 4.0 * a * (1.0 - a) * (1.0 + 0.35 * hash(f)) - 0.2 * k) * lively;
    float squash = 1.0 + (air * 0.2 * up * up + (1.0 - air) * mix(0.2, -0.36, k)) * lively;
    float ears = air > 0.5 ? mix(0.1, -0.75, smoothstep(-0.6, 1.0, up)) + 0.7 * smoothstep(0.2, -1.0, up) : mix(0.8, -0.5, k);
    ears = mix(0.55, ears, lively);
    float deep = 0.2 * k * lively + 0.04 * (1.0 - lively), legs = air * lively;
    y -= 0.04 * (1.0 - lively);
    float late = i == 4 ? 0.8 : i == 0 ? 0.2 : i == 1 ? 0.1 : 0.0;
    float nod = 0.06 + 0.62 * smoothstep(2.95 + late, 3.25 + late, t), roll_ = 0.0;
    turn += 0.5 * (i == 4 ? -1.0 : i == 0 ? 1.0 : 0.0) * smoothstep(4.3, 4.45, t) * smoothstep(5.0, 4.85, t);
    float duck = smoothstep(5.15, 5.4, t);
    squash -= 0.2 * duck; ears -= 1.1 * duck;
    vec3 at = vec3(home.x, MAT + y, home.y);
    if (i == 2 && t > 1.95) { // this one means it
      float w = t - 1.95, sink = smoothstep(0.0, 0.42, w) * smoothstep(0.68, 0.58, w);
      float gone = max(w - 0.64, 0.0);
      at = vec3(home.x, MAT - 0.42 * sink + 12.0 * gone, home.y);
      squash = 1.2 - 0.72 * sink + 0.5 * smoothstep(0.62, 0.72, w) + 0.02 * sin(w * 90.0) * sink;
      ears = mix(0.6, -1.0, max(sink, step(0.6, w))); legs = smoothstep(0.62, 0.7, w); nod = 0.06 + 0.55 * smoothstep(0.1, 0.5, w);
      deep = 0.42 * sink + 0.16 * exp(-3.0 * gone) * sin(gone * 24.0) * step(0.001, gone);
      if (gone > 0.6) at.y = 60.0;
    } else if (t > LAND + 0.05) { // everybody else, a moment later
      float w = t - LAND - 0.05, v = i == 0 ? 5.5 : i == 4 ? 6.0 : i == 1 ? 7.2 : 8.3;
      float side = sign(home.x);
      at.y = MAT + v * w - 3.6 * w * w;
      at.x += side * (i == 0 || i == 4 ? 0.5 : 0.62) * w; at.z += (i == 0 || i == 4 ? 0.1 : 0.9) * w;
      squash = 1.0 + 0.35 * exp(-3.0 * w); legs = 1.0; deep = 0.0; ears = 0.8 * sin(w * 9.0 + f);
      nod = 0.1; roll_ = -side * (2.4 + 0.5 * f) * w; turn += side * w * 0.8;
      if (i == 3 && w > 1.2) { // and one of them comes down again, on top
        float land = 7.55 - t, on = max(-land, 0.0);
        at = vec3(0.0, 2.83 + 6.0 * max(land, 0.0) - 0.1 * exp(-5.0 * on) * sin(on * 16.0), 0.12);
        roll_ = 0.5 * max(land, 0.0); turn = 0.0; legs = step(0.0, land); nod = 0.0;
        squash = 1.0 + 0.15 * step(0.0, land) - 0.4 * exp(-6.0 * on) * cos(on * 15.0) * step(0.0001, on); ears = mix(0.5, 0.9, step(0.0, land));
      }
      if (at.y < -1.5) at.y = 60.0;
    }
    put(i, at, size, squash, turn, nod, roll_, ears, legs, deep, 1.0);
  }
  // The big one.
  float w = t - LAND, y, s, deep = 0.0, ears;
  if (w < 0.0) { y = -w * 9.5; s = 1.14; ears = 0.9; }
  else if (w < 0.34) { float k = sin(PI * w / 0.34); y = -0.5 * k; deep = 0.5 * k; s = mix(1.1, 0.6, k); ears = mix(0.9, -0.6, k); }
  else if (w < 0.94) { float a = (w - 0.34) / 0.6; y = 1.7 * a * (1.0 - a); s = 1.1 - 0.1 * sin(PI * a); ears = mix(-0.9, 0.9, a); }
  else { float q = w - 0.94; float k = exp(-3.2 * q); y = -0.26 * (1.0 - k * cos(q * 13.0)); deep = -y; s = 0.96 + 0.2 * k * cos(q * 13.0 + 0.6); ears = 0.45 + 0.5 * k * cos(q * 11.0); }
  if (w < -0.6) y = 60.0;
  float hit = max(t - 7.55, 0.0); s -= 0.07 * exp(-5.0 * hit) * sin(hit * 16.0);
  float lids = 1.0 - smoothstep(0.1, 0.0, abs(t - 8.35) - 0.03);
  put(5, vec3(0.0, MAT + y, 0.0), 2.85, s, 0.0, 0.05 + 0.3 * smoothstep(7.62, 7.75, t) * smoothstep(8.32, 8.2, t), 0.0, ears, step(w, 0.0) + step(0.34, w) * step(w, 0.94), deep, lids);
}
/** From the world into a bunny that is one unit tall. */
vec3 into(vec3 p, vec4 b, vec4 s) {
  p -= b.xyz; p.y -= 0.45 * b.w; p.xy *= rot(s.w); p.y += 0.45 * b.w;
  p.xz *= rot(s.y);
  float wide = inversesqrt(max(s.x, 0.2));
  return p / (b.w * vec3(wide, s.x, wide));
}
vec3 toHead(vec3 p, float nod) { p -= vec3(0.0, 0.5, 0.02); p.yz *= rot(nod); return p - vec3(0.0, 0.13, 0.07); }
float bunny(vec3 p, vec4 s, vec4 e, float third) {
  vec3 m = vec3(abs(p.x), p.yz);
  float legs = e.y;
  float d = ellipsoid(p - vec3(0.0, 0.2, -0.03), vec3(0.285, 0.2, 0.28));
  d = melt(d, ellipsoid(p - vec3(0.0, 0.36, 0.0), vec3(0.2, 0.2, 0.19)), 0.12);
  d = melt(d, ellipsoid(m - vec3(0.2, 0.15, 0.02), vec3(0.11, 0.15, 0.18)), 0.05); // thighs
  d = melt(d, ellipsoid(m - vec3(0.16 + 0.05 * legs, 0.05 - 0.12 * legs, 0.2 - 0.05 * legs), vec3(0.075, 0.055 + 0.05 * legs, 0.15 - 0.03 * legs)), 0.04);
  d = melt(d, limb(m, vec3(0.13, 0.4, 0.12), vec3(0.09 + 0.16 * legs, 0.27 + 0.12 * legs, 0.24), 0.06, 0.05), 0.03); // arms
  d = min(d, sphere(p - vec3(0.0, 0.17, -0.31), 0.09));
  vec3 h = toHead(p, s.z), g = vec3(abs(h.x), h.yz);
  float head = ellipsoid(h, vec3(0.19, 0.165, 0.175));
  head = melt(head, ellipsoid(g - vec3(0.055, -0.06, 0.13), vec3(0.075, 0.062, 0.065)), 0.05); // cheeks
  head = melt(head, ellipsoid(g - vec3(0.115, 0.02, 0.09), vec3(0.075, 0.08, 0.07)), 0.04);
  vec3 root = vec3(0.075, 0.13, -0.02), mid = root + vec3(0.03 + 0.03 * e.x, 0.17, -0.03), tip = mid + vec3(0.05 - 0.04 * e.x, 0.06 + 0.13 * e.x, -0.12 + 0.1 * e.x);
  vec3 q = g; q.z = (q.z + 0.03) * 1.6 - 0.03;
  float ear = melt(limb(q, root, mid, 0.045, 0.066), limb(q, mid, tip, 0.066, 0.03), 0.03) * 0.72;
  if (third > 0.5) { vec3 o = h; o.x += 0.01; ear = min(ear, melt(limb(o, vec3(0, 0.13, -0.05), vec3(0.0, 0.31, -0.09), 0.04, 0.055), limb(o, vec3(0.0, 0.31, -0.09), vec3(-0.03, 0.46, -0.12), 0.055, 0.03), 0.03)); }
  head = melt(head, ear, 0.035);
  return melt(d, head, 0.06);
}
float dip(vec2 p) {
  float y = 0.0;
  for (int i = 0; i < 6; i++) { vec2 o = p - B[i].xz; float k = 1.0 / (1.0 + (i == 5 ? 0.6 : 3.4) * dot(o, o)); y -= E[i].z * k * (i == 5 ? 1.12 : 1.3 * k); }
  return y * smoothstep(1.34, 0.9, length(p));
}
vec2 map(vec3 p) {
  vec2 h = vec2(1e3, 0.0);
  float r = length(p.xz), y = p.y - MAT, under = -1e3;
  float near_ = max(r - 1.6, max(y - 0.12, -y - MAT));
  if (near_ < 0.1) {
    float sag = dip(p.xz), mat = r < 1.36 ? abs(y - sag) - 0.012 : 1e3; under = sag - y;
    mat = max(mat, r - 1.3) * 0.75;
    h = vec2(mat, 1.0);
    vec2 pad = vec2(abs(r - 1.42) - 0.085, abs(y - 0.02) - 0.02);
    h = near(h, vec2(length(max(pad, 0.0)) + min(max(pad.x, pad.y), 0.0) - 0.02, 2.0));
    vec3 q = vec3(abs(p.x), p.y, abs(p.z));
    h = near(h, vec2(min(capsule(q, vec3(1.0, MAT - 0.03, 1.0), vec3(1.06, 0.0, 1.06), 0.035), capsule(q, vec3(1.06, 0.05, 0.0), vec3(1.06, 0.05, 1.06), 0.03)), 3.0));
  } else h.x = near_ + 0.02;
  for (int i = 0; i < 6; i++) {
    float R = B[i].w;
    float b = length(p - B[i].xyz - vec3(0.0, 0.5 * R, 0.0)) - 0.86 * R;
    if (b > 0.1) { h = b < h.x ? vec2(b, 0.0) : h; continue; }
    float d = bunny(into(p, B[i], S[i]), S[i], E[i], i == 3 ? 1.0 : 0.0) * R * min(S[i].x, inversesqrt(S[i].x)) * 0.92;
    h = meltIn(h, vec2(max(d, under), 10.0 + float(i)), 0.03);
  }
  return h;
}
float glyph(vec2 p, int n) {
  if (p.x < 0.0 || p.y < 0.0 || p.x >= 3.0 || p.y >= 5.0) return 0.0;
  int c = n == 0 ? 31599 : n == 1 ? 11415 : n == 2 ? 29671 : n == 3 ? 29647 : n == 4 ? 23497 : n == 5 ? 31183 : n == 6 ? 31215 : n == 7 ? 29257 : n == 8 ? 31727 : n == 9 ? 31695 : n == 10 ? 448 : 1040;
  return float((c >> (int(p.y) * 3 + 2 - int(p.x))) & 1);
}
/** 31-02-2026 03:77:.. , the date of all real animal videos. */
float stamp(vec2 p, float t) {
  p = (p - vec2(-0.47, 0.83)) / 0.0105;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 76.0 || p.y > 5.0) return 0.0;
  int i = int(p.x / 4.0), s = int(t) + 13;
  int n = i == 0 ? 3 : i == 1 ? 1 : i == 2 || i == 5 ? 10 : i == 3 ? 0 : i == 4 ? 2 : i == 6 || i == 8 ? 2 : i == 7 ? 0 : i == 9 ? 6 : i == 11 ? 0 : i == 12 ? 3 : i == 13 || i == 16 ? 11 : i == 14 || i == 15 ? 7 : i == 17 ? s / 10 : i == 18 ? s % 10 : -1;
  return n < 0 ? 0.0 : glyph(vec2(mod(p.x, 4.0), p.y), n);
}
vec3 worldOf(vec3 q, vec4 b, vec4 s) { // the way back out of a head
  q += vec3(0.0, 0.13, 0.07); q.yz *= rot(-s.z); q += vec3(0.0, 0.5, 0.02);
  float wide = inversesqrt(max(s.x, 0.2)); q *= b.w * vec3(wide, s.x, wide);
  q.xz *= rot(-s.y); q.y -= 0.45 * b.w; q.xy *= rot(-s.w); q.y += 0.45 * b.w;
  return q + b.xyz;
}
vec3 film(vec2 p, float t) {
  stage(t);
  float jolt = exp(-6.0 * max(t - LAND, 0.0)) * step(LAND, t);
  vec2 c = p; p += vec2(0.012, 0.03) * jolt * sin(t * vec2(71.0, 93.0));
  p *= 1.0 + 0.1 * dot(p, p); // a lens from a petrol station
  eye = vec3(0.0, 2.75, 4.9); at_ = vec3(0.0, 1.55, 0.0);
  vec3 d = ray(p, eye, at_, 1.72), l = normalize(vec3(-0.5, 1.0, 0.45));
  float beam = exp(-1.1 * dot(p - vec2(0.0, -0.1), p - vec2(0.0, -0.1)));
  float g; // everything is grey until the end

  // Behind: sky, trees, a fence, the lawn.
  float sky = 0.1 + 0.1 * fbm(p * vec2(2.0, 4.0) + 3.0) + 0.16 * exp(-9.0 * dot(p - vec2(0.33, 0.78), p - vec2(0.33, 0.78)));
  float ragged = 0.07 * noise(p * 17.0) + 0.035 * noise(p * 44.0);
  float tree = melt(length((p - vec2(-0.42, 0.5)) * vec2(1.0, 0.8)) - 0.26, length((p - vec2(-0.2, 0.42)) * vec2(1.0, 0.9)) - 0.17, 0.05);
  tree = min(tree, length((p - vec2(0.5, 0.42)) * vec2(1.0, 0.75)) - 0.2);
  float tier = fract(p.y * 15.0), fir = max(abs(p.x - 0.18) - (0.03 + 0.3 * (0.74 - p.y)) * (1.1 - 0.55 * tier), p.y - 0.78);
  tree = min(tree + 0.4 * ragged, fir * 0.8 - 0.2 * ragged);
  tree = min(tree, p.y - 0.33 - 0.05 * sin(p.x * 5.0 + 1.0)) + 0.6 * ragged;
  float leaves = noise(p * 40.0) * (0.4 + 0.6 * noise(p * 12.0 + 7.0)), wind = 0.004 * sin(t * 1.3 + p.x * 9.0);
  g = mix(sky, 0.05 + 0.15 * leaves * (0.45 + 0.55 * smoothstep(-0.12, 0.04, tree)), smoothstep(0.012, -0.012, tree + wind - 0.03));
  float tf = (-4.6 - eye.z) / d.z; vec3 f = eye + d * tf;
  float top = 1.72 + 0.05 * noise(floor(f.x / 0.34) + vec2(0.3)) ;
  float far = 1e3;
  if (f.y < top) {
    float plank = fract(f.x / 0.34), id = floor(f.x / 0.34);
    g = (0.13 + 0.07 * hash(id + 2.0) + 0.06 * noise(vec2(f.x * 30.0, f.y * 2.0))) * smoothstep(0.0, 0.08, plank) * smoothstep(1.0, 0.94, plank);
    g *= 1.25 * exp(-0.09 * f.x * f.x) * (0.6 + 0.4 * smoothstep(0.0, 0.7, f.y));
    far = tf;
  }
  float tg = -eye.y / d.y;
  if (tg > 0.0 && tg < tf) {
    vec3 q = eye + d * tg; far = tg;
    float blades = noise(vec2(q.x * 46.0 + 2.0 * noise(q.xz * 5.0), q.z * 7.0));
    float patch_ = fbm(q.xz * 1.6);
    g = mix(0.1, 0.34, blades * 0.75 + 0.25 * noise(q.xz * 60.0)) * (0.55 + 0.8 * patch_);
    float r = length(q.xz - vec2(0.3, -0.25));
    g *= mix(0.22, 1.0, smoothstep(0.7, 1.75, r));
    g *= 1.5 * exp(-0.045 * dot(q.xz - vec2(0.0, 1.0), q.xz - vec2(0.0, 1.0)));
  }
  vec2 h = march(eye + d * 2.4, d, min(far, 11.0) - 2.4);
  if (h.x > 0.0) {
    vec3 q = eye + d * (h.x + 2.4), n = normalAt(q);
    float lit = shadow(q + n * 0.015, l, 6.0, 3.2), ao = open_(q, n);
    float tone = 0.5, gloss = 0.15, shine = 0.0;
    if (h.y < 1.5) { tone = 0.18 + 0.04 * noise(q.xz * 90.0); float r = length(q.xz); tone += 0.12 * smoothstep(0.02, 0.0, abs(r - 1.22)) + 0.16 * step(1.26, r) * step(0.45, fract(atan(q.z, q.x) * 11.5)); gloss = 0.25; }
    else if (h.y < 2.5) { tone = 0.42 + 0.2 * step(0.5, fract(atan(q.z, q.x) * 1.2732)); gloss = 0.4; }
    else if (h.y < 9.5) { tone = 0.5; gloss = 0.7; }
    else {
      vec4 b, s, e; float i = h.y - 10.0;
      for (int k = 0; k < 6; k++) if (abs(i - float(k)) < 0.5) { b = B[k]; s = S[k]; e = E[k]; }
      vec3 u = into(q, b, s), m = toHead(u, s.z);
      float big = step(4.5, i);
      tone = i < 0.5 ? 0.82 : i < 1.5 ? 0.3 : i < 2.5 ? 0.86 : i < 3.5 ? 0.55 : i < 4.5 ? 0.42 : 0.86;
      if (big > 0.5 || (i > 1.5 && i < 2.5)) tone = mix(tone, 0.27, smoothstep(0.5, 0.56, noise(u * 5.5 + 1.7))); // the same spots, that is the joke
      tone = mix(tone, 0.9, 0.7 * smoothstep(0.16, 0.08, length((u.xy - vec2(0.0, 0.27)) * vec2(0.9, 0.7))) * step(0.0, u.z) * step(m.y, -0.12));
      float fur = noise(q * vec3(70.0, 34.0, 70.0)) - 0.5 + (noise(q * vec3(26.0, 13.0, 26.0)) - 0.5) * big;
      tone *= 1.0 + 0.4 * fur; n = normalize(n + 0.25 * fur * vec3(0.6, 1.0, 0.3));
      gloss = 0.05;
      float ax = abs(m.x);
      if (m.z > 0.0 && m.y < 0.13) { // the face
        tone = mix(tone, 0.92, smoothstep(0.075, 0.05, length(vec2(ax - 0.05, (m.y + 0.06) * 1.1)))); // muzzle
        float line = min(abs(length(vec2(ax - 0.034, m.y + 0.05)) - 0.034) + step(-0.05, m.y), max(ax, abs(m.y + 0.034) - 0.02));
        tone *= mix(0.25, 1.0, smoothstep(0.003, 0.009, line));
        float gape = length(vec2(m.x, (m.y + 0.1) * 1.1)) - 0.028;
        tone = mix(tone, 0.05, smoothstep(0.004, -0.004, gape));
        float teeth = max(abs(ax - 0.0125) - 0.0105, abs(m.y + 0.093) - 0.018);
        tone = mix(tone, 1.25, smoothstep(0.003, -0.002, teeth));
        tone = mix(tone, 0.12, smoothstep(0.0, -0.008, length(vec2(m.x, (m.y + 0.012) * 1.5)) - 0.026)); // nose
        vec2 o = vec2(ax - 0.108, m.y - 0.035); float ring = length(o * vec2(1.0, 0.92)), slit = abs(o.y);
        float ball = smoothstep(0.05, 0.044, ring);
        tone = mix(tone, 0.06, ball * max(e.w, smoothstep(0.007, 0.003, abs(o.y + 0.012 - 9.0 * o.x * o.x)) * smoothstep(0.044, 0.04, abs(o.x)))); gloss = mix(gloss, 0.8, ball * e.w);
        shine = smoothstep(0.041, 0.034, ring) * smoothstep(0.046 * e.w, 0.046 * e.w - 0.008, slit);
        vec2 look = o - vec2(0.0, 0.017 * big * smoothstep(7.6, 7.7, t) * smoothstep(8.3, 8.2, t));
        shine *= smoothstep(0.013, 0.018, length(look)); // the pupil
        shine = max(shine, smoothstep(0.009, 0.006, length(o - vec2(-0.012, 0.018))) * step(0.5, e.w) * 1.3);
      }
      if (m.y > 0.17 && n.z > 0.2) tone = mix(tone, 0.5 * tone + 0.12, smoothstep(0.035, 0.02, abs(ax - 0.11)));
    }
    float head = max(dot(n, -d), 0.0) * 26.0 / (dot(q - eye, q - eye) + 8.0);
    g = shade(vec3(tone), n, d, l, lit, ao, gloss, vec3(0.85), vec3(0.2)).x + tone * head * (0.35 + 0.25 * ao) * ao;
    g += shine * 2.6;
  }
  g *= 0.45 + 0.85 * beam;
  // Eyes that shine, more than eyes should.
  vec3 fw = normalize(at_ - eye), rt = normalize(cross(fw, vec3(0, 1, 0))), up = cross(rt, fw);
  float stare = smoothstep(9.1, 10.05, t);
  for (int i = 0; i < 6; i++) {
    if (B[i].y > 20.0) continue;
    for (int k = 0; k < 2; k++) {
      vec3 w = worldOf(vec3(k == 0 ? -0.108 : 0.108, 0.035, 0.17), B[i], S[i]) - eye;
      vec2 o = p - 1.72 * vec2(dot(w, rt), dot(w, up)) / dot(w, fw);
      float R = B[i].w * 0.05, face = smoothstep(0.3, 0.8, cos(S[i].w)) * E[i].w;
      g += face * ((i == 5 ? 0.0 : 0.2) * exp(-dot(o, o) / (R * R * 0.35)) + 0.004 * R / (dot(o, o) + 0.002)) * (i == 5 ? 0.7 + 9.0 * stare * stare : 1.0);
      if (i == 5) g += 3.5 * stare * stare * stare * exp(-3.0 * dot(o, o));
    }
  }
  // One star, where he went.
  vec2 o = p - vec2(0.02, 0.86); float tw = smoothstep(3.0, 3.12, t) * smoothstep(3.6, 3.2, t);
  g += tw * (0.0012 / (abs(o.x * o.y) * 30.0 + dot(o, o) * 2.0 + 0.0006));
  // The camera wakes up too bright each time.
  g = g * (1.0 + 1.4 * exp(-t * 6.0)) + 0.12 * exp(-t * 5.0);
  g = g * 0.97 + 0.02;
  g *= 0.94 + 0.06 * sin(c.y * 420.0);
  g += (hash(floor(c * 210.0) + floor(t * 15.0)) - 0.5) * 0.05;
  vec3 col = g * mix(vec3(0.8, 0.98, 0.85), vec3(0.96, 1.04, 0.96), smoothstep(0.3, 1.4, g));
  float s = stamp(c, t), under = stamp(c + vec2(-0.004, 0.004), t);
  col = mix(col, vec3(0.0), under * 0.7); col = mix(col, vec3(1.6), s);
  col = mix(col, vec3(1.8, 0.12, 0.08), smoothstep(0.018, 0.014, length(c - vec2(0.44, 0.856))) * step(0.4, fract(t)));
  return col;
}`,
};
