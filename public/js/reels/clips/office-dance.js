// A man from accounting dances. HR knows. Every bar a different part of him gets it wrong.
export default {
  id: 'office-dance',
  user: 'corporate.moves.ai',
  caption: 'POV: the budget got approved 🕺📊 tag a coworker with 3 arms',
  sound: 'Original audio · synergy (sped up)',
  likes: '2.7M',
  comments: [
    ['linda_from_payroll', 'He has been doing this since Tuesday'],
    ['ergonomic.chad', 'the tie has better rhythm than me'],
    ['real_employee_04', 'I also dance at my workplace with my legs'],
    ['deskplant.daily', 'which one is the original. asking for payroll'],
    ['growth_mindset_bot', 'This is what leadership looks like 💯'],
    ['carpet.reviews', 'nice carpet'],
  ],
  seconds: 8,
  words: [[0.2, 1.9, 'HR approved this dance'], [2.1, 3.9, 'the tie is new here'], [4.1, 5.8, 'mandatory fun'], [6.1, 6.95, 'nobody hired Kevin'], [7.0, 7.85, 'or Kevin']],
  glsl: /* glsl */`
// One pose: hands from the chest (w: does it point), the tie's hand, hips (side, squat, twist, lean), head (turn, tilt) + feet (apart, half turns of the legs)
struct Key { vec4 a, b, c, h, l; };
Key key(int i) {
  vec4 hip = vec4(-0.21, -0.27, 0.13, 0.0);
  if (i < 1)  return Key(vec4(-0.27, -0.40, 0.05, 0), vec4(0.27, -0.40, 0.05, 0), vec4(0), vec4(-0.06, 0.02, 0.0, 0.05), vec4(0.0, 0.08, 0.13, 0));
  if (i < 2)  return Key(vec4(-0.29, -0.38, 0.05, 0), vec4(0.29, -0.38, 0.05, 0), vec4(0), vec4(0.07, 0.03, 0.0, -0.06), vec4(0.0, -0.1, 0.13, 0));
  if (i < 3)  return Key(hip, vec4(0.47, 0.58, 0.14, 1), vec4(0), vec4(-0.12, 0.05, 0.25, -0.12), vec4(0.6, -0.1, 0.2, 0));
  if (i < 4)  return Key(hip, vec4(-0.22, -0.30, 0.3, 1), vec4(0), vec4(0.11, 0.09, -0.3, 0.1), vec4(-0.6, 0.12, 0.2, 0));
  if (i < 5)  return Key(hip, vec4(0.47, 0.58, 0.14, 1), vec4(-0.45, 0.46, 0.26, 1), vec4(-0.12, 0.05, 0.25, -0.1), vec4(0.0, -0.05, 0.2, 0));
  if (i < 6)  return Key(hip, vec4(-0.22, -0.30, 0.3, 1), vec4(0.44, 0.22, 0.32, 1), vec4(0.11, 0.09, -0.3, 0.1), vec4(-0.5, 0.15, 0.2, 0));
  if (i < 7)  return Key(vec4(-0.40, 0.55, 0.1, 0), vec4(0.40, 0.55, 0.1, 0), vec4(0.33, 0.5, 0.36, 0), vec4(-0.09, 0.03, 0.0, 0.05), vec4(0.0, 0.05, 0.17, 0));
  if (i < 8)  return Key(vec4(-0.46, 0.28, 0.12, 0), vec4(0.46, 0.28, 0.12, 0), vec4(-0.33, 0.5, 0.36, 0), vec4(0.09, 0.08, 0.0, -0.05), vec4(0.0, -0.05, 0.17, 0));
  if (i < 9)  return Key(vec4(-0.24, -0.44, 0.34, 0), vec4(0.24, -0.44, 0.34, 0), vec4(-0.3, 0.25, 0.4, 0), vec4(0.0, 0.24, 0.0, 0.0), vec4(0.0, 0.12, 0.27, 0));
  if (i < 10) return Key(vec4(0.24, -0.42, 0.40, 0), vec4(-0.24, -0.42, 0.33, 0), vec4(0.3, 0.25, 0.4, 0), vec4(0.0, 0.24, 0.0, 0.0), vec4(0.0, -0.12, 0.27, 1));
  if (i < 11) return Key(vec4(-0.24, -0.44, 0.34, 0), vec4(0.24, -0.44, 0.34, 0), vec4(-0.3, 0.25, 0.4, 0), vec4(0.0, 0.24, 0.0, 0.0), vec4(0.0, 0.12, 0.27, 2));
  if (i < 12) return Key(vec4(0.24, -0.42, 0.40, 0), vec4(-0.24, -0.42, 0.33, 0), vec4(0.3, 0.25, 0.4, 0), vec4(0.0, 0.24, 0.0, 0.0), vec4(0.0, -0.12, 0.27, 3));
  if (i < 13) return Key(vec4(-0.30, 0.62, 0.14, 1), hip * vec4(-1, 1, 1, 1), vec4(0.12, 0.02, 0.52, 0), vec4(0.08, 0.04, -0.2, 0.1), vec4(-0.4, 0.1, 0.16, 4));
  if (i < 14) return Key(vec4(0.10, -0.32, 0.3, 1), hip * vec4(-1, 1, 1, 1), vec4(0.05, -0.05, 0.5, 0), vec4(-0.08, 0.08, 0.2, -0.1), vec4(0.4, -0.1, 0.16, 4));
  if (i < 15) return Key(vec4(-0.30, 0.38, 0.26, 0), vec4(0.30, -0.16, 0.34, 0), vec4(-0.3, 0.02, 0.46, 0), vec4(0.07, 0.04, 0.0, 0.06), vec4(0.0, 0.14, 0.16, 4));
  return Key(hip, vec4(0.10, 0.12, 0.6, 1), vec4(-0.12, 0.05, 0.56, 1), vec4(-0.08, 0.08, 0.15, -0.05), vec4(0.0, -0.1, 0.2, 4));
}
/** Fast, a little too far, back, and a small breath before the next one. */
float snap(float f) { return 1.0 - exp(-7.5 * f) * cos(12.5 * f) - 0.1 * sin(PI * clamp((f - 0.7) / 0.3, 0.0, 1.0)); }
struct Man { vec3 at, P, C, H, sA, eA, hA, sB, eB, hB, jA, kA, fA, jB, kB, fB, tE, tH, pA, pB, pC, card; float turn, lean, yaw, tilt, tie; };
Man A, B, C; // C stands for everybody in the back
float two = 0.0, crowd = 0.0, rows = 0.0, goo = 0.01; // is there a second one, and how much do they still stick together
vec3 bendAt(vec3 a, inout vec3 b, float la, float lb, vec3 pole) {
  vec3 d = b - a; float L = length(d); d /= max(L, 1e-4); L = clamp(L, 0.06, la + lb - 0.004); b = a + d * L;
  float x = (L * L + la * la - lb * lb) / (2.0 * L);
  vec3 n = normalize(pole - d * dot(pole, d) + 1e-4);
  return a + d * x + n * sqrt(max(la * la - x * x, 0.0));
}
Man pose(float b, vec3 at) {
  b = mod(b, 16.0);
  float i = floor(b), f = b - i, s = snap(f);
  Key u = key(int(i < 0.5 ? 15.0 : i - 1.0)), v = key(int(i));
  if (i < 0.5) u.l.w = 0.0;
  vec4 ha = mix(u.a, v.a, s), hb = mix(u.b, v.b, s), hc = mix(u.c, v.c, s), h = mix(u.h, v.h, s), l = mix(u.l, v.l, s);
  Man m; m.at = at;
  float and_ = sin(PI * clamp((f - 0.36) / 0.4, 0.0, 1.0)); // the half beat: knees, shoulders, a nod
  h.x *= 1.0 - 0.45 * and_; h.y += 0.045 * and_; h.w *= 1.0 - 0.5 * and_;
  ha.y -= 0.05 * and_; hb.y -= 0.05 * and_; hc.x *= 1.0 - 0.25 * and_;
  float dip = 0.045 * exp(-6.0 * f) * sin(min(f * 14.0, PI)) + 0.02 * sin(PI * f);
  float crane = 0.17 * smoothstep(5.0, 5.12, b) * smoothstep(5.75, 5.5, b); // a neck that is too long, for a moment
  m.P = vec3(h.x, 0.95 - h.y - dip, -0.1 * h.y);
  m.C = m.P + vec3(-h.x * 0.75, 0.385 - 0.12 * h.y, 0.32 * h.y);
  m.turn = h.z; m.lean = h.w;
  m.yaw = l.x + 2.0 * PI * smoothstep(7.0, 7.7, b); m.tilt = l.y;
  m.H = m.C + vec3(0.33 * sin(h.w) + 0.12 * l.y, 0.44 + crane - 0.5 * dip, 0.03 + 0.05 * sin(PI * f));
  vec2 side = vec2(cos(h.w), -sin(h.w)) * 0.205;
  float shrug = (0.02 * sin(PI * f) + 0.045 * and_) * (mod(i, 2.0) * 2.0 - 1.0);
  m.sA = m.C + vec3(-side.x, 0.155 - side.y + shrug, -0.205 * sin(h.z));
  m.sB = m.C + vec3(side.x, 0.155 + side.y - shrug, 0.205 * sin(h.z));
  m.hA = m.C + ha.xyz; m.hB = m.C + hb.xyz;
  m.eA = bendAt(m.sA, m.hA, 0.28, 0.27, vec3(-1.0, -0.25, -0.5));
  m.eB = bendAt(m.sB, m.hB, 0.28, 0.27, vec3(1.0, -0.25, -0.5));
  m.pA = normalize(m.hA - m.eA) * (0.04 + 0.09 * ha.w); m.pB = normalize(m.hB - m.eB) * (0.04 + 0.09 * hb.w);
  // the legs go round each other, the hips do not
  float q = PI * l.w; vec2 r = vec2(cos(q), sin(q)) * l.z;
  float lift = 0.1 * sin(PI * clamp(f * 2.2, 0.0, 1.0)), odd = mod(i, 2.0);
  m.jA = m.P + vec3(-0.088, -0.03, 0.0); m.jB = m.P + vec3(0.088, -0.03, 0.0);
  float over = 0.5 - 0.5 * cos(q);
  m.fA = vec3(-r.x, 0.075 + lift * odd, r.y * 0.6 + 0.1 * over); m.fB = vec3(r.x, 0.075 + lift * (1.0 - odd), -r.y * 0.6 - 0.05 * over);
  m.kA = bendAt(m.jA, m.fA, 0.44, 0.43, vec3((-0.25 - 4.0 * h.y) * cos(q), 0.1, 1.0));
  m.kB = bendAt(m.jB, m.fB, 0.44, 0.43, vec3((0.25 + 4.0 * h.y) * cos(q), 0.1, 1.0 - 0.7 * over));
  // the tie hangs, until it does not
  float g = b - 3.9; m.tie = g < 0.0 ? 0.0 : clamp(snap(clamp(g * 0.9, 0.0, 0.7)), 0.0, 1.2) * smoothstep(15.95, 15.5, b);
  float sway = -0.35 * h.x * (1.0 - s) + 0.06 * sin(b * PI);
  vec3 K = vec3(0.0, 0.2, 0.1), hand = m.C + hc.xyz, el = bendAt(m.C + K, hand, 0.27, 0.27, vec3(hc.x > 0.0 ? 0.6 : -0.6, -0.8, 0.8));
  m.tE = mix(m.C + vec3(sway * 0.4, 0.02, 0.125), el, m.tie); m.tH = mix(m.C + vec3(sway, -0.2, 0.13), hand, m.tie);
  m.pC = normalize(m.tH - m.tE + 1e-4) * (0.03 + 0.08 * hc.w);
  m.card = m.C + vec3(0.075 + 1.3 * sway, -0.13 + 0.03 * sin(PI * f), 0.155 + 0.03 * sin(PI * f));
  return m;
}
vec3 inHead(vec3 p, Man m) { vec3 q = p - m.at - m.H; q.xz *= rot(m.yaw); q.xy *= rot(-m.tilt); return q / 1.18; }
vec3 inChest(vec3 p, Man m) { vec3 q = p - m.at - m.C; q.xy *= rot(-m.lean); q.xz *= rot(m.turn); return q; }
float fist(vec3 p, vec3 h, vec3 dir) { return melt(sphere(p - h, 0.052), limb(p, h, h + dir, 0.034, 0.019), 0.03); }
vec2 man(vec3 w, Man m) {
  vec3 p = w - m.at;
  float far = box(p - vec3(0, 1.08, 0.1), vec3(0.62, 1.1, 0.42), 0.1);
  if (far > 0.22) return vec2(far, 0.0);
  vec3 q = inChest(w, m);
  float coat = box(q - vec3(0, 0.0, 0), vec3(0.205, 0.225, 0.115), 0.1);
  coat = melt(coat, box(p - m.P - vec3(0, 0.02, 0), vec3(0.168, 0.14, 0.115), 0.075), 0.14);
  float arms = min(melt(limb(p, m.sA, m.eA, 0.078, 0.06), limb(p, m.eA, m.hA, 0.06, 0.05), 0.02), melt(limb(p, m.sB, m.eB, 0.078, 0.06), limb(p, m.eB, m.hB, 0.06, 0.05), 0.02));
  float legs = melt(melt(limb(p, m.jA, m.kA, 0.095, 0.073), limb(p, m.kA, m.fA, 0.073, 0.058), 0.02), melt(limb(p, m.jB, m.kB, 0.095, 0.073), limb(p, m.kB, m.fB, 0.073, 0.058), 0.02), 0.03);
  vec2 d = near(meltIn(vec2(coat, 1.0), vec2(arms, 2.0), 0.035), vec2(legs, 2.0));
  vec3 a = p - m.fA - vec3(-0.015, -0.03, 0.055), b = p - m.fB - vec3(0.015, -0.03, 0.055);
  a.xz *= rot(-0.3); b.xz *= rot(0.3);
  d = near(d, vec2(min(ellipsoid(a, vec3(0.06, 0.05, 0.14)), ellipsoid(b, vec3(0.06, 0.05, 0.14))), 5.0));
  vec3 cA = normalize(m.hA - m.eA), cB = normalize(m.hB - m.eB);
  d = near(d, vec2(min(capsule(p, m.hA - cA * 0.03, m.hA + cA * 0.004, 0.051), capsule(p, m.hB - cB * 0.03, m.hB + cB * 0.004, 0.051)), 8.0)); // white cuffs
  d = near(d, vec2(min(fist(p, m.hA + cA * 0.045, m.pA), fist(p, m.hB + cB * 0.045, m.pB)), 3.0));
  // the tie
  float fat = clamp(m.tie, 0.0, 1.0);
  vec3 knot = m.C + vec3(0.0, 0.2, 0.1);
  float tie = melt(limb(p, knot, m.tE, mix(0.024, 0.05, fat), mix(0.026, 0.046, fat)), limb(p, m.tE, m.tH, mix(0.026, 0.046, fat), mix(0.036, 0.04, fat)), 0.02);
  d = near(d, vec2(tie, 6.0));
  if (fat > 0.05) d = near(d, vec2(fist(p, m.tH + normalize(m.pC) * 0.045 * fat, m.pC) + 0.05 * (1.0 - fat), 3.0));
  d = near(d, vec2(box(p - m.card, vec3(0.045, 0.06, 0.007), 0.006), 7.0));
  // the head
  d = near(d, vec2(limb(p, m.C + vec3(0, 0.17, 0.0), m.H - vec3(0, 0.08, 0.01), 0.062, 0.055), 3.0));
  vec3 h = inHead(w, m);
  float far2 = length(h) - 0.24;
  if (far2 > 0.12) return near(d, vec2(far2, 0.0));
  float face = melt(ellipsoid(h - vec3(0, 0.035, 0.0), vec3(0.118, 0.142, 0.128)), ellipsoid(h - vec3(0, -0.065, 0.02), vec3(0.088, 0.088, 0.092)), 0.07);
  face = melt(face, ellipsoid(h - vec3(0, -0.012, 0.132), vec3(0.019, 0.032, 0.03)), 0.018);
  vec3 e = vec3(abs(h.x), h.yz);
  face = melt(face, ellipsoid(e - vec3(0.12, 0.0, -0.005), vec3(0.018, 0.038, 0.026)), 0.012);
  float hair = ellipsoid(h - vec3(0, 0.062, -0.018), vec3(0.13, 0.142, 0.136));
  hair = melt(hair, limb(h, vec3(-0.06, 0.165, 0.075), vec3(0.075, 0.17, 0.07), 0.028, 0.045), 0.04); // the parting
  hair = carve(hair, ellipsoid(h - vec3(0.0, -0.02, 0.17), vec3(0.108, 0.135, 0.17)), 0.015);
  hair = max(hair, -0.045 - h.y);
  d = near(d, vec2(face * 1.18, 4.0));
  return near(d, vec2(hair * 1.18, 9.0));
}
/** One man for all of them: left and right of the aisle, row after row. They come up through the carpet. */
vec3 fold(vec3 p) {
  float k = clamp(floor((-p.z - 2.2) / 2.6 + 0.5), 0.0, 3.0), up = clamp(rows - k * 0.22, 0.0, 1.0);
  return vec3(p.x - 1.35 * clamp(floor(p.x / 1.35 + 0.5), -1.0, 1.0), p.y + 2.3 * (1.0 - up) - 0.16 * sin(PI * up) , p.z + 2.2 + 2.6 * k);
}
vec2 map(vec3 p) {
  if (crowd > 0.5) { vec2 d = man(fold(p), C); d.x = max(d.x, -p.y); d.y += 20.0; return d; }
  vec2 d = man(p, A);
  if (two > 0.5) { vec2 e = man(p, B); e.y += 10.0; d = meltIn(d, e, goo); }
  return d;
}
vec3 lamp(float n) { n = mod(n, 3.0); return n < 0.5 ? vec3(1.0, 0.16, 0.14) : n < 1.5 ? vec3(0.16, 0.36, 1.0) : vec3(1.0, 0.58, 0.1); }
/** Where the ray enters and leaves a box. */
vec2 slab(vec3 o, vec3 d, vec3 c, vec3 b) { vec3 m = 1.0 / d, n = m * (o - c), k = abs(m) * b, t1 = -n - k, t2 = -n + k; float a = max(max(t1.x, t1.y), t1.z), z = min(min(t2.x, t2.y), t2.z); return a > z || z < 0.0 ? vec2(-1.0) : vec2(a, z); }
vec3 slabN(vec3 q, vec3 c, vec3 b) { vec3 k = (q - c) / b; vec3 a = abs(k); return a.x > a.y && a.x > a.z ? vec3(sign(k.x), 0, 0) : a.y > a.z ? vec3(0, sign(k.y), 0) : vec3(0, 0, sign(k.z)); }
const float TOP = 2.75, WIDE = 6.5, BACK = -19.0;
vec3 office(vec3 o, vec3 d, float b, vec3 now, float hit, vec3 l) {
  float tF = -o.y / d.y, tC = (TOP - o.y) / d.y, tW = (sign(d.x) * WIDE - o.x) / d.x, tB = (BACK - o.z) / d.z;
  float tY = d.y < 0.0 ? tF : tC, t = min(min(tY, abs(tW)), tB);
  // columns, desks and their screens
  float kind = 0.0; vec3 c0 = vec3(0), b0 = vec3(1);
  for (int i = 0; i < 12; i++) {
    float f = float(i), s = mod(f, 2.0) * 2.0 - 1.0, row = floor(mod(f, 6.0) * 0.5);
    vec3 c = i < 6 ? vec3(s * 2.5, 1.4, -3.2 - 4.6 * row) : vec3(s * 3.9, 0.55, -1.8 - 4.6 * row), e = i < 6 ? vec3(0.24, 1.4, 0.24) : vec3(0.95, 0.55, 0.62);
    vec2 h = slab(o, d, c, e);
    if (h.x > 0.0 && h.x < t) { t = h.x; kind = i < 6 ? 1.0 : 2.0; c0 = c; b0 = e; }
  }
  vec3 q = o + d * t, n, col; float ao = 1.0, glow = exp(-0.55 * (TOP - q.y));
  vec3 white = vec3(0.8, 0.8, 0.82);
  if (kind > 0.5) {
    n = slabN(q, c0, b0);
    col = white * (kind > 1.5 ? 0.86 : 1.0);
    if (kind > 1.5 && q.y > 1.02) col = vec3(0.35, 0.37, 0.42);
    if (kind > 1.5 && n.z > 0.5) { vec2 u = (q - c0).xy; float scr = max(abs(u.x) - 0.34, abs(u.y - 0.12) - 0.22); col = mix(col, mix(vec3(0.08, 0.1, 0.16), vec3(0.35, 0.6, 0.85), step(scr, -0.03) * (0.6 + 0.4 * step(0.5, fract(u.y * 9.0)))), step(scr, 0.0)); }
    ao = 0.55 + 0.45 * smoothstep(0.0, 0.6, q.y);
  } else if (t == tY && d.y < 0.0) {
    n = vec3(0, 1, 0);
    vec2 tile = floor(q.xz / 0.8), u = abs(fract(q.xz / 0.8) - 0.5);
    float fade = exp(-0.12 * t);
    col = vec3(0.08, 0.33, 0.15) * (0.86 + 0.16 * mod(tile.x + tile.y, 2.0)) * (0.8 + 0.4 * mix(0.5, noise(q.xz * 60.0), fade));
    col *= 1.0 - 0.3 * fade * smoothstep(0.485, 0.498, max(u.x, u.y));
    ao = smoothstep(0.0, 0.9, WIDE - abs(q.x)) * 0.4 + 0.6;
    vec3 ca = q - vec3(-2.5 * sign(-q.x), 0, -3.2 - 4.6 * clamp(floor((-q.z - 3.2) / 4.6 + 0.5), 0.0, 2.0));
    ao *= 0.55 + 0.45 * smoothstep(0.2, 0.8, max(abs(ca.x), abs(ca.z)));
    // the man's shadow, soft from all those lamps, and dark right under the shoes
    float lit = 1.0;
    if (length(q.xz - vec2(0.0, -0.4)) < 2.0) {
      vec2 k = slab(q, l, vec3(0.0, 1.1, 0.1), vec3(1.05, 1.15, 0.5));
      if (k.y > 0.0) lit = shadow(q + l * max(k.x, 0.0), l, 5.0, 2.4);
      vec3 s1 = q - A.at - A.fA, s2 = q - A.at - A.fB;
      float under = exp(-26.0 * dot(s1.xz, s1.xz)) * exp(-9.0 * A.fA.y) + exp(-26.0 * dot(s2.xz, s2.xz)) * exp(-9.0 * A.fB.y);
      if (two > 0.5) { s1 = q - B.at - B.fA; s2 = q - B.at - B.fB; under += exp(-26.0 * dot(s1.xz, s1.xz)) * exp(-9.0 * B.fA.y) + exp(-26.0 * dot(s2.xz, s2.xz)) * exp(-9.0 * B.fB.y); }
      ao *= 1.0 - 0.75 * min(under, 1.0);
    }
    if (rows > 0.0) { vec3 u = fold(q); ao *= 1.0 - 0.6 * exp(-6.0 * dot(u.xz, u.xz)) * smoothstep(0.6, 0.0, u.y); }
    float pool = exp(-0.25 * dot(q.xz, q.xz));
    vec3 light = vec3(0.62) + 0.75 * pool * lit * vec3(1.0, 0.97, 0.9) + now * (0.55 + 0.5 * pool) * mix(0.6, 1.0, lit);
    return mix(col * light * ao * mix(0.72, 1.0, lit), white * 0.75 + 0.3 * now, 1.0 - exp(-0.009 * t));
  } else if (t == tY) {
    // the ceiling: every lamp has its turn
    vec2 g = q.xz / vec2(1.5, 1.7), cell = floor(g), u = abs(fract(g) - 0.5) * vec2(1.5, 1.7);
    float panel = max(u.x - 0.5, u.y - 0.42), soft = 0.004 * t;
    float turn = mod(cell.x + cell.y, 2.0);
    vec3 mine = mix(lamp(floor(b) + turn), vec3(1.0), 0.05) * (turn < 0.5 ? hit : 0.55 + 0.25 * hit);
    float line = smoothstep(0.02 + soft, 0.0, abs(panel - 0.05));
    vec3 roof = white * 0.6 * (1.0 - 0.25 * line) + 0.5 * mine * exp(-7.0 * max(panel, 0.0));
    vec3 c = mix(roof, mine * 1.5 + 0.1 * hit, smoothstep(soft, -soft, panel));
    return mix(c, white * 0.75 + 0.35 * now, 1.0 - exp(-0.009 * t));
  } else if (t == tB) {
    n = vec3(0, 0, 1);
    vec2 u = vec2(abs(fract(q.x / 1.6) - 0.5) * 1.6, q.y);
    float glass = step(u.x, 0.7) * step(0.5, u.y) * step(u.y, 2.45);
    return mix(white + 0.4 * now * glow, mix(vec3(0.95, 0.95, 0.95), vec3(0.3, 0.55, 0.95), smoothstep(0.5, 2.4, q.y)), glass);
  } else {
    n = vec3(-sign(d.x), 0, 0);
    float z = fract(q.z / 2.3), door = step(abs(z - 0.5), 0.36) * step(q.y, 2.2);
    col = mix(white, vec3(0.5, 0.66, 0.7) * (0.8 + 0.3 * step(0.0, sin(q.z * 3.0 + q.y * 4.0))), door * 0.7);
    col *= 1.0 - 0.35 * step(abs(abs(z - 0.5) - 0.36), 0.012) * step(q.y, 2.2);
    ao = 0.65 + 0.35 * smoothstep(0.0, 0.7, min(q.y, TOP - q.y));
  }
  vec3 light = vec3(0.86, 0.87, 0.9) * (0.6 + 0.3 * max(dot(n, l), 0.0)) + now * (0.25 + 0.9 * glow);
  return mix(col * light * ao, white * 0.75 + 0.3 * now, 1.0 - exp(-0.009 * t));
}
float ring(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
/** The face is painted on: it always smiles, it does not always mean it. */
vec3 face(vec3 h, vec3 skin, float yaw, float f, float loud, float blink) {
  if (h.z < 0.0) return skin;
  vec2 u = h.xy, e = vec2(abs(u.x) - 0.046, u.y - 0.022);
  float px = 0.0035;
  skin = mix(skin, vec3(0.95, 0.42, 0.34), 0.35 * exp(-900.0 * dot(vec2(abs(u.x) - 0.066, u.y + 0.03), vec2(abs(u.x) - 0.066, u.y + 0.03))));
  float open = mix(0.027, 0.003, blink);
  float eye = ring(e, vec2(0.031, open));
  skin *= 1.0 - 0.3 * smoothstep(0.012, 0.0, eye);
  vec3 look = vec3(0.97);
  vec2 i = u - vec2(sign(u.x) * 0.046 - 0.012 * sin(yaw), 0.022);
  look = mix(look, vec3(0.2, 0.42, 0.5), smoothstep(px, -px, length(i) - 0.0165));
  look = mix(look, vec3(0.01), smoothstep(px, -px, length(i) - 0.0105));
  look = mix(look, vec3(1.6), smoothstep(px, -px, length(i - vec2(0.006, 0.008)) - 0.0048));
  skin = mix(skin, look, smoothstep(px * 0.7, -px * 0.7, eye));
  float brow = abs(u.y - (0.074 + 0.012 * loud - 1.6 * (abs(u.x) - 0.046) * (abs(u.x) - 0.046) * 9.0)) - 0.0065;
  skin = mix(skin, vec3(0.13, 0.07, 0.04), smoothstep(px, -px, max(brow, abs(abs(u.x) - 0.047) - 0.032)));
  // glasses
  float g = abs(box(vec3(abs(u.x) - 0.049, u.y - 0.02, 0.0), vec3(0.043, 0.036, 0.1), 0.018)) - 0.0032;
  g = min(g, max(abs(u.y - 0.026) - 0.003, abs(u.x) - 0.008));
  skin = mix(skin, vec3(0.03, 0.03, 0.04), smoothstep(px * 0.8, -px * 0.8, g));
  // the smile
  float wide = 0.05, y = u.y + 0.072 - 6.0 * u.x * u.x, tall = 0.009 + 0.02 * loud;
  float mouth = max(abs(y + tall * 0.4) - tall * sqrt(max(1.0 - u.x * u.x / (wide * wide), 0.0)), abs(u.x) - wide);
  vec3 in_ = mix(vec3(0.3, 0.03, 0.04), vec3(0.98, 0.97, 0.93), step(-tall * 0.5, y + 0.002));
  in_ = mix(in_, vec3(0.8, 0.3, 0.3), step(y, -tall * 1.05));
  skin = mix(skin, vec3(0.62, 0.22, 0.2), smoothstep(0.007, 0.001, mouth));
  return mix(skin, in_, smoothstep(px * 0.6, -px * 0.6, mouth));
}
vec3 film(vec2 p, float t) {
  float b = t * 2.0, i = floor(b), f = b - i, hit = 0.7 + 0.9 * exp(-4.0 * f);
  float peel = smoothstep(11.9, 12.7, b) * smoothstep(15.95, 15.45, b), out_ = peel * (1.0 + 0.12 * sin(PI * clamp((b - 12.3) * 1.4, 0.0, 1.0)));
  float apart = 0.36 + 0.1 * smoothstep(13.8, 14.3, b);
  A = pose(b, vec3(-apart * out_, 0, 0)); two = b > 11.9 && b < 15.95 ? 1.0 : 0.0;
  if (two > 0.5) B = pose(b - 0.16 * peel, vec3(apart * out_, 0, -0.12 * out_));
  goo = 0.01 + 0.3 * peel * (1.0 - smoothstep(0.55, 0.98, peel));
  vec3 now = lamp(i) * hit * 0.42;
  float close = 3.15 + 0.45 * peel - 0.02 * exp(-6.0 * f) - 0.12 * smoothstep(0.0, 11.0, b) * (1.0 - peel);
  float up = smoothstep(13.7, 14.4, b) * smoothstep(15.95, 15.3, b);
  vec3 eye = vec3(0.16 * sin(t * PI * 0.25), 1.12 + 0.95 * up, close + 0.35 * up);
  vec3 d = ray(p - vec2(0.0, 0.31), eye, vec3(0.0, 1.12, 0.0), 2.0);
  vec3 l = normalize(vec3(-0.5, 1.15, 0.72));
  vec2 k = slab(eye, d, vec3(0.0, 1.12, 0.12), vec3(0.62 + apart * peel, 1.2, 0.55));
  vec2 h = vec2(-1.0);
  if (k.y > 0.0) { h = march(eye + d * k.x, d, k.y - k.x); if (h.x > 0.0) h.x += k.x; }
  rows = clamp((b - 13.85) * 1.6, 0.0, 1.7) * smoothstep(15.95, 15.6, b);
  if (h.x < 0.0 && rows > 0.0) {
    C = pose(b - 0.25, vec3(0.0));
    k = slab(eye, d, vec3(0.0, 1.15, -6.1), vec3(1.95, 1.15, 4.4));
    if (k.y > 0.0) { crowd = 1.0; h = march(eye + d * k.x, d, k.y - k.x); if (h.x > 0.0) h.x += k.x; else crowd = 0.0; }
  }
  if (h.x < 0.0) return office(eye, d, b, now, hit, l);
  vec3 q = eye + d * h.x, n = normalAt(q);
  float lit = shadow(q + n * 0.012, l, 7.0, 1.0), ao = open_(q, n), id = h.y, gloss = 0.12;
  Man m = A; if (id > 19.5) { m = C; id -= 20.0; q = fold(q); } else if (id > 9.5) { m = B; id -= 10.0; }
  vec3 skin = vec3(0.92, 0.55, 0.42), c = vec3(0.075, 0.09, 0.17);
  float loud = exp(-3.0 * f) * (0.4 + 0.6 * step(1.5, b));
  if (id < 1.5) {
    vec3 u = inChest(q, m); float x = abs(u.x);
    if (u.z > 0.03 && x < 0.18 && q.y - m.at.y > m.P.y - 0.1) {
      float v = max(x - 0.56 * (u.y + 0.07), x - 0.115), px = 0.004; // the opening of the jacket
      c = mix(c, vec3(0.13, 0.15, 0.26), smoothstep(px, -px, v - 0.055) * step(-0.05, u.y));
      c *= 1.0 - 0.6 * smoothstep(0.006, 0.0, abs(v - 0.055)) * step(-0.05, u.y);
      c = mix(c, vec3(0.93, 0.94, 0.97), smoothstep(px, -px, v));
      float strap = abs(x - mix(0.02, 0.078, clamp((u.y + 0.06) / 0.27, 0.0, 1.0)) - 0.0) - 0.0095;
      strap = max(strap, -0.07 - u.y); c = mix(c, vec3(1.0, 0.5, 0.06), smoothstep(px, -px, strap));
      c *= 1.0 - 0.5 * smoothstep(0.005, 0.0, x) * step(u.y, -0.07);
      c = mix(c, vec3(0.3, 0.32, 0.42), smoothstep(0.013, 0.009, length(vec2(u.x - 0.02, abs(u.y + 0.14) - 0.045))));
      c = mix(c, vec3(0.95), smoothstep(px, -px, max(abs(u.x - 0.125) - 0.026, abs(u.y - 0.07 - 0.1 * (u.x - 0.125)) - 0.01)));
    }
  } else if (id < 2.5) c = vec3(0.065, 0.078, 0.15);
  else if (id < 3.5) { c = skin; gloss = 0.35; }
  else if (id < 4.5) { gloss = 0.35; c = face(inHead(q, m), skin, m.yaw, f, loud, step(0.86, fract(t * 0.37)) * step(fract(t * 0.37), 0.9)); }
  else if (id < 5.5) { c = vec3(0.045, 0.03, 0.028); gloss = 0.85; }
  else if (id < 6.5) { c = mix(vec3(0.85, 0.07, 0.1), vec3(1.0, 0.72, 0.2), step(0.78, fract(dot(q - m.at - m.C, vec3(9.0, 9.0, 4.0))))); gloss = 0.5; }
  else if (id < 7.5) { vec3 u = q - m.at - m.card; gloss = 0.7; c = vec3(0.95); c = mix(c, vec3(0.2, 0.5, 0.95), step(0.032, u.y)); c = mix(c, vec3(0.9, 0.62, 0.48), step(length(u.xy - vec2(0, 0.006)), 0.017)); c = mix(c, vec3(0.4), step(max(abs(u.x) - 0.028, abs(u.y + 0.032) - 0.006), 0.0)); }
  else if (id < 8.5) c = vec3(0.95, 0.95, 0.98);
  else { c = vec3(0.12, 0.065, 0.035) * (0.8 + 0.5 * noise(inHead(q, m) * vec3(20.0, 60.0, 14.0))); gloss = 0.6; }
  return shade(c, n, d, l, lit, ao, gloss, vec3(1.15, 1.08, 1.0), vec3(0.4, 0.42, 0.48) + now * 0.9) + c * vec3(0.3, 0.4, 0.28) * (0.75 - 0.5 * n.y) * ao;
}`,
};
