// The oldest test there is: a man eats spaghetti. He is made up, and so is what happens to him.
export default {
  id: 'spaghetti',
  user: 'man.eating.daily',
  caption: 'POV: dinner with my real husband 🍝 (day 412) he is so normal',
  sound: 'Original audio · chewing in C major',
  likes: '7.7M',
  comments: [
    ['nonna.neural', 'this is exactly how we eat it in Italy'],
    ['ear.doctor.ai', 'the ear is a healthy place for pasta 👂🍝'],
    ['forkfan_2009', 'where did he get that fork. my hand wants one'],
    ['linda.b.render', 'my husband also has a face. blessed ❤️'],
    ['real_human_77', 'I too enjoy to insert the long food'],
    ['moustache.weekly', '10/10 moustache. al dente'],
  ],
  seconds: 10,
  words: [[1.15, 2.8, 'he is enjoying it'], [4.6, 5.9, 'still enjoying it'], [6.3, 7.3, 'very normal'], [8.55, 9.8, 'he is full now']],
  glsl: /* glsl */`
float lin(float a, float b) { return clamp((T - a) / (b - a), 0.0, 1.0); }
float S(float a, float b) { return smoothstep(a, b, T); }
float bump_(float a, float b, float c, float d) { return S(a, b) * (1.0 - S(c, d)); }
vec3 hC, mouth, fork, elbow, wrist, gaze; mat3 hR; mat2 mR, mY, fR;
float curl_, mW, mH, jawX, jawY, lid, brow, worry, cheekL, cheekR, slurp, earLen, tash, tashLen, soft, nest, puff, sauce;
vec3 L, eye;
void pose() {
  // the fork: up with a full load, in, out again, then it is held up next to the face, and then it is a hand
  float in_ = S(0.45, 0.95), out_ = S(1.12, 1.9), away = S(8.0, 8.55), again = S(8.95, 10.0);
  vec2 f = mix(vec2(-0.15, -0.27), vec2(0.01, -0.02), in_);
  f = mix(f, vec2(-0.40, 0.30), out_);
  f = mix(f, vec2(-0.30, -1.0), away);
  f = mix(f, vec2(-0.15, -0.27), again);
  float z = mix(0.62, 0.40, in_); z = mix(z, 0.3, out_); z = mix(z, 0.62, away);
  float a = mix(0.50, 0.28, in_); a = mix(a, 1.42, out_); a = mix(a, 0.5, away);
  a += 0.05 * sin(T * 2.3) + 0.10 * sin(T * 6.0) * bump_(4.2, 4.8, 7.4, 8.0);
  fork = vec3(f, z); fR = rot(-a);
  wrist = fork + vec3(-0.40 * cos(a), -0.40 * sin(a), 0.0);
  elbow = vec3(-0.62, -1.05, 0.20);
  soft = S(2.7, 4.5) * (1.0 - S(8.5, 8.6));
  nest = max(1.0 - S(1.0, 1.12), S(8.6, 8.61));
  // the mouth: opens before the fork is there, closes on it, sucks, and then it goes for a walk
  float open = 0.10 * bump_(0.25, 0.75, 1.0, 1.14) + 0.03 * bump_(9.3, 9.9, 10.5, 11.0) + 0.03 * (1.0 - S(0.0, 0.2)) * 0.8;
  slurp = 0.62 * (1.0 - pow(lin(1.3, 2.55), 1.4)) * step(1.05, T) * step(T, 2.56);
  float suck = bump_(1.15, 1.35, 2.45, 2.6) + bump_(7.15, 7.35, 8.1, 8.25);
  float chew = bump_(2.6, 2.9, 5.4, 5.9), wild = S(2.8, 4.2);
  float c = sin((T - 2.6) * 6.6);
  jawX = chew * c * mix(0.035, 0.125, wild);
  jawY = 0.10 * open * 6.0 + chew * 0.035 * (0.5 + 0.5 * sin((T - 2.6) * 13.2 + 1.0));
  float smile = bump_(8.35, 8.6, 9.5, 10.0);
  mW = mix(mix(0.088, 0.045, suck), 0.150, smile) + 0.35 * open;
  mH = 0.008 + open + 0.012 * suck + chew * 0.016 * (0.5 + 0.5 * sin((T - 2.6) * 13.2 + 1.0)) + 0.034 * smile;
  curl_ = 1.6 * (1.0 - suck) * (1.0 - 0.7 * bump_(4.4, 4.6, 5.4, 5.8)) * (1.0 - chew * wild * 0.6) + 2.4 * smile;
  float mx = jawX * 1.35;
  mouth = vec3(mx, -0.190 - 0.35 * open - 0.2 * jawY + 0.05 * abs(mx) - 0.004 * smile, 0.287 - 1.5 * mx * mx + 0.17 * abs(mx));
  mR = rot(-mx * 2.0); mY = rot(mx * 4.0);
  cheekL = 0.9 * bump_(1.7, 2.4, 5.4, 5.9) * (0.55 - 0.55 * c * wild) + 0.25 * smile;
  cheekR = 0.9 * bump_(1.7, 2.4, 5.4, 5.9) * (0.55 + 0.55 * c * wild) + 0.25 * smile;
  float full = bump_(7.3, 8.1, 8.25, 8.4); cheekL += 1.35 * full; cheekR += 1.35 * full;
  puff = 1.0 + 0.07 * full - 0.03 * exp(-7.0 * max(T - 8.3, 0.0)) * step(8.3, T) * cos((T - 8.3) * 26.0);
  sauce = S(1.0, 1.4) * (1.0 - S(8.2, 8.5));
  // out of the ear, and the moustache
  earLen = 0.62 * (0.5 * S(4.0, 4.6) + 0.5 * S(4.5, 5.9)) * (1.0 - pow(lin(7.25, 8.05), 1.6));
  tash = S(5.7, 6.5) * (1.0 - S(8.18, 8.3));
  tashLen = mix(0.15, 0.50, S(5.9, 7.0)) * (1.0 - 0.8 * pow(lin(7.3, 8.2), 1.5));
  // the eyes: at the food, at us, at the ear, at the moustache (both of them)
  vec2 g = mix(vec2(-0.25, -0.5), vec2(0.0, -0.45), in_); g = mix(g, vec2(0.0), S(1.2, 1.5));
  g = mix(g, vec2(0.85, 0.02), S(4.45, 4.6)); g = mix(g, vec2(0.0), S(5.35, 5.5));
  g = mix(g, vec2(0.0, -0.62), S(6.1, 6.25)); g = mix(g, vec2(0.0), S(8.3, 8.45)); g = mix(g, vec2(-0.25, -0.5), S(9.4, 9.7));
  gaze = vec3(g, 0.75 * 1.3 * bump_(6.1, 6.25, 8.2, 8.4)); // z: how much they cross
  float blink = max(max(bump_(3.0, 3.07, 3.1, 3.2), bump_(5.4, 5.46, 5.5, 5.6)), bump_(8.24, 8.3, 8.36, 8.46));
  float joy = bump_(1.5, 1.9, 2.5, 2.7) + 0.9 * bump_(8.6, 8.8, 9.3, 9.6);
  lid = mix(mix(0.044, 0.010, joy), -0.085, blink) + 0.022 * (bump_(4.4, 4.55, 5.3, 5.5) + bump_(6.1, 6.3, 8.0, 8.2) + bump_(0.3, 0.6, 1.0, 1.2));
  brow = 0.035 * (bump_(4.4, 4.55, 5.3, 5.5) + bump_(6.1, 6.3, 8.0, 8.2) + bump_(0.3, 0.7, 1.0, 1.2)) + 0.012 * joy;
  worry = 0.75 * bump_(4.4, 4.55, 5.3, 5.5) + bump_(6.1, 6.3, 8.0, 8.2);
  float tilt = 0.05 * sin(T * PI * 0.4) - 0.45 * jawX - 0.10 * bump_(4.5, 4.8, 5.5, 6.0), nod = 0.10 * bump_(0.4, 0.9, 1.1, 1.5) - 0.08 * bump_(7.2, 7.5, 8.1, 8.3), side = -0.12 * bump_(0.3, 0.8, 1.2, 1.7) + 0.16 * bump_(4.5, 4.8, 5.5, 6.0);
  float c1 = cos(tilt), s1 = sin(tilt), c2 = cos(nod), s2 = sin(nod), c3 = cos(side), s3 = sin(side);
  hR = mat3(c1, -s1, 0, s1, c1, 0, 0, 0, 1) * mat3(1, 0, 0, 0, c2, -s2, 0, s2, c2) * mat3(c3, 0, s3, 0, 1, 0, -s3, 0, c3);
  hC = vec3(-0.02 + 0.3 * jawX, 0.25 + 0.008 * sin(T * 13.2) * chew, 0.0);
}
/** Strands around a line, each a little shorter or longer. u: across it, s: along it. */
float strands(vec2 u, float s, float len) {
  u *= rot(s * 7.0); float e = 0.030 * step(0.0, u.x) + 0.018 * step(0.0, u.y); u = abs(u) - 0.019;
  u *= rot(0.8 + s * 5.0); u = abs(u) - 0.0105;
  vec2 k = vec2(length(u), max(s - len + e, 0.0)); return (length(k) - 0.0108) * (1.0 - 0.4 * smoothstep(-0.06, 0.0, s - len));
}
/** Strands that come out at q = 0 to the right, go over in a bow and hang down. */
float bow(vec3 q, float R, float len) {
  float s = -R - q.y;
  vec2 u = vec2(q.x - R, q.z);
  if (s < 0.0) { vec2 c = q.xy + vec2(0.0, R); u.x = length(c) - R; s = (atan(c.x, c.y) - PI * 0.5) * R; }
  s += R * PI * 0.5;
  return strands(u, s, len) * 0.8;
}
float hang(vec3 q, float len) { // seven of them out of the mouth
  float s = -q.y, gap = 0.012 + 0.013 * smoothstep(0.0, 0.25, s);
  q.x += (0.030 * sin(s * 11.0 + T * 17.0) + 0.02 * sin(s * 23.0 - T * 9.0)) * smoothstep(0.0, 0.35, s);
  float i = clamp(floor(q.x / gap + 0.5), -3.0, 3.0);
  q.x -= i * gap; q.z -= 0.012 * sin(i * 2.4 + s * 6.0) + 0.05 * smoothstep(0.0, 0.12, s);
  float l = len * (0.78 + 0.22 * hash(i + 9.0));
  return max(max(length(q.xz) - 0.0108, s - l), -s - 0.05) * 0.75;
}
vec3 atMouth(vec3 f) { vec3 q = f - mouth; q.xy *= mR; q.xz *= mY; q.y -= curl_ * (q.x * q.x - 0.3 * mW * mW); return q; }
float mouthHole(vec3 f, float more) { vec3 q = atMouth(f); return ellipsoid(q, vec3(mW + more, mH + more, 0.13)); }
vec2 face(vec3 p) {
  vec3 f = hR * (p - hC) / puff;
  float far = length(f - vec3(0.0, -0.02, 0.05)) - 0.52;
  if (far > 0.12) return vec2(far, 1.0);
  vec3 m = vec3(abs(f.x), f.yz);
  float ch = mix(cheekL, cheekR, smoothstep(-0.05, 0.05, f.x));
  float d = ellipsoid(f - vec3(0.0, 0.07, 0.0), vec3(0.295, 0.325, 0.29));
  d = melt(d, ellipsoid(f - vec3(jawX, -0.19 - 0.6 * jawY, 0.035), vec3(0.262, 0.185, 0.235)), 0.13);
  d = melt(d, ellipsoid(m - vec3(0.165 + 0.045 * ch, -0.075 - 0.045 * ch, 0.185), vec3(0.11, 0.095, 0.095) + 0.055 * ch), 0.07);
  if (m.x > 0.17) { // ears
    d = melt(d, ellipsoid(m - vec3(0.305, 0.03, -0.03), vec3(0.058, 0.098, 0.045)), 0.03);
    d = carve(d, ellipsoid(m - vec3(0.337, 0.035, 0.012), vec3(0.026, 0.058, 0.03)), 0.02);
  }
  d = melt(d, limb(m, vec3(0.05, 0.215 + brow, 0.255), vec3(0.17, 0.200 + brow, 0.215), 0.03, 0.02), 0.05);
  // lips, and the hole between them
  vec3 q = atMouth(f);
  vec2 r = vec2(mW, mH), e = q.xy / r; float k = length(e), ring = -melt(-k * (k - 1.0) / max(length(e / r), 1e-3), mW - abs(q.x), 0.03);
  d = melt(d, length(vec2(ring, q.z - 0.012 + 1.3 * q.x * q.x)) - 0.021, 0.035);
  d = carve(d, mouthHole(f, 0.0), 0.012);
  d = melt(d, ellipsoid(f - vec3(0.25 * jawX, -0.005, 0.325), vec3(0.082, 0.070, 0.078)), 0.03);
  // eyelids
  vec3 o = m - vec3(0.114, 0.108, 0.218);
  d = melt(d, max(sphere(o, 0.089), lid - o.y), 0.012);
  d = melt(d, max(sphere(o, 0.087), o.y + 0.056 - 0.010 * (cheekL + cheekR)), 0.012);
  vec2 h = vec2(d, 1.0);
  h = near(h, vec2(sphere(o, 0.081), 2.0));
  // hair on the sides, brows, one proud curl
  float hair = ellipsoid(m - vec3(0.282, 0.15, -0.07), vec3(0.085, 0.135, 0.16));
  if (hair < 0.05) hair -= 0.010 * sin(f.x * 62.0 + 1.0) * sin(f.y * 55.0) * sin(f.z * 58.0) + 0.004;
  hair = min(hair, melt(limb(m, vec3(0.058, 0.233 + 0.022 * worry + brow, 0.275), vec3(0.13, 0.247 + brow, 0.262), 0.017, 0.024), limb(m, vec3(0.13, 0.246 + brow, 0.262), vec3(0.210, 0.198 - 0.012 * worry + 0.8 * brow, 0.20), 0.024, 0.009), 0.025));
  h = near(h, vec2(hair, 3.0));
  // the moustache, in both of its lives
  vec3 t = vec3(abs(f.x - 0.55 * mouth.x), f.y - 0.12 * abs(mouth.x), f.z);
  float zf = 0.335 - 1.5 * t.x * t.x;
  float tb = melt(limb(t, vec3(0.022, -0.105, 0.335), vec3(0.12, -0.122, 0.302), 0.036, 0.043), limb(t, vec3(0.12, -0.122, 0.302), vec3(0.215, -0.058, 0.22), 0.040, 0.006), 0.03);
  if (tash > 0.0 && tb < 0.45) {
    vec3 w = vec3(t.x - 0.02, t.y + 0.085, t.z - max(zf, 0.27) - 0.02);
    w.x += 0.018 * sin(t.y * 14.0 + T * 6.0) * smoothstep(-0.15, -0.4, t.y);
    float n = min(bow(w, 0.135, tashLen + 0.10), bow(w + vec3(0.0, 0.012, -0.014), 0.080, tashLen));
    tb = mix(tb, n, tash);
  }
  h = near(h, vec2(tb * 0.9, 4.0));
  if (mH > 0.03) {
    h = near(h, vec2(ellipsoid(q - vec3(0.0, -mH * 0.75 - 0.02 * curl_ * 0.4, -0.03), vec3(mW * 0.72, 0.035, 0.085)), 5.0));
    h = near(h, vec2(box(q - vec3(0.0, mH * 0.80, -0.022), vec3(mW * 0.62, 0.024, 0.022), 0.012), 6.0));
  }
  if (earLen > 0.005 && f.x < 0.07) h = near(h, vec2(0.29 - f.x, 7.0));
  else if (earLen > 0.005) {
    vec3 w = f - vec3(0.32, 0.075, 0.03);
    w.x += 0.02 * sin(f.y * 12.0 + T * 5.0) * smoothstep(0.0, -0.3, w.y);
    h = near(h, vec2(min(bow(w, 0.095, earLen), bow(w + vec3(0.0, 0.02, -0.035), 0.062, earLen * 0.86)), 7.0));
  }
  h.x *= puff;
  return h;
}
vec2 arm(vec3 p) {
  vec3 k = p - fork; k.xy *= fR; // along the fork: 0 is the tip, -0.5 the other end
  float far = length(k - vec3(-0.22, 0.0, 0.0)) - 0.33;
  vec2 h = vec2(far, 8.0);
  if (far < 0.1) {
    float g = smoothstep(0.0, 1.0, soft * 2.1 - (k.x + 0.42) * 2.4); // the hand climbs up the fork
    float bend = g * soft * 0.045 * sin(k.x * 9.0 + T * 3.1); k.y += bend;
    float gap = mix(0.021, 0.041, g), i = clamp(floor(k.y / gap), -2.0, 1.0) + 0.5;
    vec3 t = k; t.y -= i * gap; t.y += g * 0.012 * sin(T * 5.0 + i * 2.0) * smoothstep(-0.12, 0.0, k.x);
    float len = g * (0.020 * abs(i) + 0.012 * sin(T * 4.0 + i));
    float d = limb(t, vec3(-0.125, 0.0, 0.0), vec3(-0.006 - len, 0.0, 0.0), mix(0.0066, 0.021, g), mix(0.0045, 0.0175, g)) * 0.9;
    d = melt(d, ellipsoid(k - vec3(-0.145, 0.0, 0.0), mix(vec3(0.034, 0.045, 0.011), vec3(0.062, 0.088, 0.032), g)), mix(0.012, 0.04, g));
    d = melt(d, limb(k, vec3(-0.16, 0.0, 0.0), vec3(-0.47, 0.0, 0.0), mix(0.009, 0.034, g), 0.014), mix(0.01, 0.05, g));
    // the hand that was there first
    float j = clamp(floor((k.x + 0.45) / 0.044 + 0.5), 0.0, 4.0);
    vec3 f = k - vec3(-0.45 + 0.044 * j, 0.0, 0.0);
    float hand = melt(limb(f, vec3(0.0, 0.052, 0.012), vec3(0.0, 0.020, 0.045), 0.024, 0.025), limb(f, vec3(0.0, 0.020, 0.045), vec3(0.0, -0.045, 0.030), 0.025, 0.021), 0.02);
    hand = melt(hand, ellipsoid(k - vec3(-0.37, 0.035, -0.035), vec3(0.125, 0.06, 0.05)), 0.03);
    hand = melt(hand, limb(k, vec3(-0.33, 0.05, -0.01), vec3(-0.225, 0.02, 0.022), 0.03, 0.022), 0.03);
    h = vec2(melt(d, hand, mix(0.004, 0.06, soft)), 8.0);
    if (nest > 0.5) {
      vec3 w = k - vec3(-0.035, 0.0, 0.0);
      float e = ellipsoid(w, vec3(0.085, 0.078, 0.078));
      if (e < 0.05) { float a = atan(w.y, w.z); e = (e - 0.012 * abs(sin(w.x * 85.0 + a + 1.2 * sin(a * 2.0 + w.x * 20.0)))) * 0.7; }
      vec3 y = p - fork - vec3(-0.02, -0.05, 0.0);
      h = near(h, vec2(min(e, hang(y, 0.30)), 9.0));
    }
  }
  float a = limb(p, wrist + vec3(-0.02, 0.0, -0.04), elbow, 0.045, 0.12);
  return vec2(melt(h.x, a, 0.05), h.y);
}
vec2 map(vec3 p) {
  vec2 h = face(p);
  h = near(h, arm(p));
  if (slurp > 0.0) { vec3 q = p - hC - mouth - vec3(0.0, 0.0, 0.015); if (abs(q.x) < 0.3) h = near(h, vec2(hang(q, slurp), 7.0)); }
  // everything under the chin
  float low = p.y + 0.02;
  if (low > 0.25) return near(h, vec2(low - 0.1, 10.0));
  float neck = limb(p, vec3(-0.01, 0.05, -0.05), vec3(0.0, -0.36, -0.09), 0.175, 0.20);
  h = meltIn(h, vec2(neck, 1.5), 0.04);
  float body = melt(ellipsoid(p - vec3(0.0, -0.74, -0.10), vec3(0.50, 0.44, 0.27)), capsule(p, vec3(-0.36, -0.49, -0.12), vec3(0.36, -0.49, -0.12), 0.15), 0.12);
  h = near(h, vec2(body, 10.0));
  vec3 n = p - vec3(0.0, -0.455, 0.19); n.yz *= rot(0.22);
  float w = 0.09 + 0.55 * (0.24 - n.y);
  n.z += 0.012 * sin(n.x * 30.0 + n.y * 8.0) + 0.5 * n.x * n.x;
  h = near(h, vec2(max(max(abs(n.z) - 0.012, n.y - 0.22 + 0.25 * abs(n.x)), abs(n.x) - w) * 0.8, 11.0));
  if (p.y > -0.38) return near(h, vec2(p.y + 0.61, 9.5)); // the plate is far below
  h = near(h, vec2(cylinder(p - vec3(0.0, -0.86, 0.55), 0.40, 0.02, 0.015), 12.0));
  vec3 s = p - vec3(0.0, -0.80, 0.55);
  float pile = ellipsoid(s, vec3(0.29, 0.17, 0.24));
  if (pile < 0.05) pile = (pile - 0.016 * max(abs(sin(s.x * 62.0 + 3.0 * sin(s.y * 24.0 + s.x * 9.0))), abs(sin(s.y * 66.0 + 3.0 * sin(s.x * 19.0)))) ) * 0.6;
  return near(h, vec2(pile, 9.5));
}
vec3 room(vec2 p) { // a restaurant, far out of focus
  vec3 c = mix(vec3(0.03, 0.10, 0.09), vec3(0.055, 0.21, 0.19), smoothstep(-0.9, 0.9, p.y));
  c = mix(c, vec3(0.30, 0.12, 0.05), 0.85 * smoothstep(0.10, -0.06, p.y + 0.12)); // wood up to the shoulder
  c = mix(c, vec3(0.85, 0.42, 0.12), 0.16 * exp(-9.0 * dot(p - vec2(-0.42, 0.72), p - vec2(-0.42, 0.72))));
  vec2 w = abs(p - vec2(0.40, 0.50)) - vec2(0.17, 0.24); // a picture on the wall
  c = mix(c, vec3(0.42, 0.24, 0.09), smoothstep(0.03, -0.03, max(w.x, w.y)));
  c = mix(c, mix(vec3(0.75, 0.35, 0.22), vec3(0.25, 0.42, 0.55), smoothstep(0.4, 0.62, p.y)), smoothstep(0.03, -0.03, max(w.x, w.y) + 0.045));
  for (int i = 0; i < 7; i++) { // a string of lamps
    float f = float(i), x = -0.60 + 0.2 * f;
    vec2 s = p - vec2(x, 0.84 + 0.35 * x * x + 0.01 * sin(T + f));
    float b = length(s) - 0.052;
    c = mix(c, vec3(1.5, 0.95, 0.42) * (0.75 + 0.15 * sin(T * 1.3 + f * 2.0)), smoothstep(0.018, -0.018, b) * (0.75 + 0.25 * smoothstep(-0.03, 0.0, b)));
    c += vec3(0.5, 0.24, 0.07) * 0.4 * exp(-dot(s, s) * 130.0);
  }
  return c;
}
vec3 pasta(vec3 q, float red) { return mix(vec3(0.98, 0.72, 0.26), vec3(0.86, 0.20, 0.05), red); }
float deep, edge;
float shade_(vec3 p) { // as shadow(), in fewer steps
  float s = 1.0, t = 0.04;
  for (int i = 0; i < 12; i++) { float h = map(p + L * t).x; s = min(s, 9.0 * h / t); t += clamp(h, 0.04, 0.22); if (s < 0.01 || t > 0.7) break; }
  s = clamp(s, 0.0, 1.0); return s * s * (3.0 - 2.0 * s);
}
vec3 shot(vec2 p, float t) {
  deep = 9.0; edge = 1.0;
  vec3 d = ray(p, eye, vec3(0.0, 0.035, 0.0), 4.4);
  vec2 h = march(eye + d * 3.0, d, 2.4);
  if (h.x < 0.0) return room(p);
  h.x += 3.0;
  vec3 q = eye + d * h.x, n = normalAt(q), key = vec3(1.14, 0.98, 0.80), fill = vec3(0.27, 0.32, 0.44);
  deep = h.x; edge = dot(n, -d);
  float lit = shade_(q + n * 0.012), ao = open_(q, n);
  vec3 f = hR * (q - hC) / puff, fn = hR * n, c; float gloss = 0.35;
  vec3 skin = mix(vec3(0.90, 0.49, 0.30), vec3(0.95, 0.42, 0.28), 0.6 * noise(f * 9.0));
  if (h.y < 1.75) {
    vec3 m = vec3(abs(f.x), f.yz);
    if (h.y < 1.25) {
      float red = 0.75 * exp(-70.0 * dot(m - vec3(0.17, -0.06, 0.26), m - vec3(0.17, -0.06, 0.26))) + 0.8 * exp(-160.0 * dot(f - vec3(0.0, -0.01, 0.38), f - vec3(0.0, -0.01, 0.38))) + 0.6 * smoothstep(0.27, 0.31, m.x) * smoothstep(0.15, 0.0, abs(f.y - 0.03));
      c = mix(skin, vec3(0.98, 0.36, 0.27), red * 0.75);
      vec3 u = atMouth(f); vec2 r = vec2(mW, mH), e = u.xy / r; float k = length(e), ring = -melt(-k * (k - 1.0) / max(length(e / r), 1e-3), mW - abs(u.x), 0.03);
      float lip = smoothstep(0.030, 0.016, abs(ring)) * step(0.15, f.z);
      c = mix(c, vec3(0.82, 0.28, 0.25), 0.8 * lip);
      ring = length(vec2(max(abs(u.x) - mW, 0.0), max(abs(u.y) - mH, 0.0)));
      float mess = smoothstep(0.085, 0.02, ring) * smoothstep(0.42, 0.62, noise(f * 34.0) + 0.25 * lip) * step(0.1, f.z) * sauce;
      c = mix(c, vec3(0.80, 0.11, 0.03), mess); gloss = mix(0.35, 0.9, max(mess, 0.6 * lip));
      c = mix(c, vec3(0.20, 0.02, 0.03), smoothstep(1.06, 0.92, k) * step(0.1, f.z) * smoothstep(0.012, -0.004, u.z));
      c *= 1.0 - 0.18 * smoothstep(0.24, 0.33, f.y) * 0.0;
    } else c = skin * 0.92;
    c = mix(c, c * vec3(1.0, 0.72, 0.66), 0.7 * (1.0 - ao));
  } else if (h.y < 2.5) {
    float s = f.x < 0.0 ? -1.0 : 1.0;
    vec3 o = normalize(f - vec3(0.114 * s, 0.108, 0.218));
    vec2 g = gaze.xy; g.x = g.x * 0.62 - s * gaze.z * 0.62;
    vec3 look = normalize(vec3(g, 1.0));
    float a = acos(clamp(dot(o, look), -1.0, 1.0));
    c = mix(vec3(0.97, 0.95, 0.93), vec3(0.95, 0.72, 0.68), smoothstep(0.75, 1.3, a) * 0.6);
    vec3 iris = mix(vec3(0.16, 0.42, 0.30), vec3(0.45, 0.70, 0.35), smoothstep(0.30, 0.52, a));
    c = mix(c, iris, smoothstep(0.60, 0.56, a)); c = mix(c, vec3(0.03, 0.07, 0.06), smoothstep(0.05, 0.0, abs(a - 0.58)) * 0.8);
    c = mix(c, vec3(0.012), smoothstep(0.36, 0.31, a));
    c *= mix(0.45, 1.0, smoothstep(lid + 0.03, lid - 0.02, o.y * 0.081)); // the shadow of the lid
    c = shade(c, n, d, L, 0.5 + 0.5 * lit, ao, 0.4, key, fill);
    vec3 hi = normalize(look + vec3(-0.28, 0.30, 0.0));
    return c + 1.6 * smoothstep(0.17, 0.12, acos(clamp(dot(o, hi), -1.0, 1.0))) + 0.5 * smoothstep(0.10, 0.06, acos(clamp(dot(o, normalize(look + vec3(0.25, -0.24, 0.0))), -1.0, 1.0)));
  } else if (h.y < 4.5) {
    vec3 hair = mix(vec3(0.60, 0.22, 0.05), vec3(0.30, 0.09, 0.02), noise(f * vec3(40.0, 120.0, 60.0)));
    if (h.y > 3.5) { vec2 w = vec2(abs(f.x - 0.55 * mouth.x), f.y); float comb = 2.0 * noise(vec2(w.x * 22.0, (w.y + 0.9 * w.x * w.x - 0.25 * w.x) * 210.0)) - 1.0; hair = mix(vec3(0.52, 0.19, 0.045), vec3(0.20, 0.06, 0.015), 0.5 + 0.5 * comb); n = normalize(n + 0.5 * comb * vec3(0.1, 1.0, 0.0) * (1.0 - tash)); }
    c = h.y > 3.5 ? mix(hair, pasta(q, 0.12), smoothstep(0.1, 0.8, tash)) : hair; gloss = h.y > 3.5 ? mix(0.3, 0.75, tash) : 0.25;
  } else if (h.y < 5.5) { c = vec3(0.90, 0.34, 0.33); gloss = 0.7; }
  else if (h.y < 6.5) { c = vec3(0.98, 0.95, 0.86); gloss = 0.8; }
  else if (h.y < 7.5) { c = pasta(q, 0.16 + 0.2 * smoothstep(0.5, 0.7, noise(q * 22.0))); gloss = 0.75; }
  else if (h.y < 8.5) {
    vec3 k = q - fork; k.xy *= fR;
    float g = smoothstep(0.0, 1.0, soft * 2.1 - (k.x + 0.42) * 2.4), isFork = smoothstep(0.018, 0.010, length(k.yz)) + step(-0.215, k.x);
    isFork = clamp(isFork, 0.0, 1.0) * step(-0.24 - 0.0, k.x);
    vec3 r = reflect(d, n);
    vec3 steel = vec3(0.50, 0.53, 0.58) * (0.4 + 0.8 * smoothstep(-0.4, 0.7, r.y)) + vec3(1.0, 0.85, 0.6) * smoothstep(0.55, 0.8, dot(r, normalize(vec3(-0.6, 0.6, 0.5)))) ;
    c = mix(skin, vec3(0.98, 0.45, 0.36), 0.35 * (1.0 - ao));
    float gap = 0.041, i = clamp(floor(k.y / gap), -2.0, 1.0) + 0.5;
    float nail = smoothstep(0.003, -0.002, length((k.xy - vec2(-0.030 - 0.020 * abs(i), i * gap)) * vec2(0.75, 1.0)) - 0.011) * step(0.0, k.z) * smoothstep(0.75, 0.95, soft);
    c = mix(c, vec3(1.0, 0.80, 0.76), nail); gloss = 0.35 + 0.5 * nail;
    float m = isFork * (1.0 - smoothstep(0.35, 0.65, g + 0.25 * (noise(q * 40.0) - 0.5)));
    float cuff = smoothstep(-0.52, -0.54, k.x);
    c = mix(c, mix(vec3(0.90, 0.88, 0.82), vec3(0.13, 0.25, 0.46), smoothstep(0.40, 0.52, abs(fract(k.y * 13.0) - 0.5) * 2.0) * smoothstep(-0.56, -0.565, k.x)), cuff);
    c = shade(c, n, d, L, lit, ao, gloss, key, fill);
    return mix(c, steel * (0.55 + 0.45 * lit), m);
  } else if (h.y < 9.75) { float r = noise(q * 13.0) + (h.y > 9.25 ? 0.45 * smoothstep(-0.72, -0.62, q.y) : 0.1); c = pasta(q, 0.12 + 0.8 * smoothstep(0.5, 0.75, r)); gloss = 0.8; }
  else if (h.y < 10.5) { c = mix(vec3(0.90, 0.88, 0.82), vec3(0.13, 0.25, 0.46), smoothstep(0.42, 0.5, abs(fract(q.x * 9.0 + 0.4 * q.y * q.x) - 0.5) * 2.0)); gloss = 0.05; }
  else if (h.y < 11.5) { vec2 g = abs(fract(q.xy * 8.5 + vec2(0.0, 0.2)) - 0.5) * 2.0; float a = smoothstep(0.45, 0.55, g.x), b = smoothstep(0.45, 0.55, g.y); c = mix(vec3(0.95, 0.92, 0.86), vec3(0.80, 0.07, 0.06), 0.5 * (a + b)); gloss = 0.05; }
  else { c = vec3(0.93, 0.93, 0.92); gloss = 0.8; }
  if (h.y < 1.75) fill = vec3(0.34, 0.27, 0.27);
  c = shade(c, n, d, L, lit, ao, gloss, key, fill);
  float back = pow(1.0 - max(dot(n, -d), 0.0), 2.5) * smoothstep(0.1, 0.8, dot(n, normalize(vec3(0.9, 0.25, -0.25))));
  return c + vec3(1.0, 0.52, 0.2) * 0.9 * back * ao; // the lamp behind him
}
vec3 film(vec2 p, float t) {
  pose();
  L = normalize(vec3(-0.55, 0.62, 0.78));
  eye = vec3(0.05 * sin(t * PI * 0.4), 0.04, 4.2);
  vec3 c = shot(p, t);
  float jump = fwidth(deep); // once more where something ends, so that the edges are smooth
  if (jump > 0.04 || edge < 0.2) c = mix(c, shot(p + vec2(0.0011, 0.0011), t), 0.5);
  return c;
}`,
};
