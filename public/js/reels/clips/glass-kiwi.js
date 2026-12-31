// A kiwi made of glass is cut by a knife. Then the knife is cut by the kiwi. The knife was kiwi all along.
export default {
  id: 'glass-kiwi',
  user: 'glass.fruit.asmr.4k',
  caption: 'Cutting a GLASS kiwi 🥝🔪 wait for the end (the knife did not)',
  sound: 'Original audio · tink (slowed)',
  likes: '2.8M',
  comments: [
    ['knife_official', 'I would like to report this video'],
    ['sleepy.steve.88', 'I fell asleep and now my teeth are glass'],
    ['chef.model.v3', 'As a chef this is how we cut kiwi at home'],
    ['count.with.carl', 'is it holding the knife with a foot'],
    ['vitamin.c.facts', 'one glass kiwi has 0 percent of your daily vitamins'],
    ['mum_of_4_bots', 'ordered it for the kids. they love it 😍'],
  ],
  seconds: 9,
  words: [[0.15, 0.95, 'glass kiwi'], [1.25, 2.4, 'so satisfying'], [3.7, 4.6, 'one more'], [5.45, 6.2, 'huh'], [6.75, 8.3, 'also kiwi']],
  glsl: /* glsl */`
const vec3 A = vec3(0.33, 0.33, 0.42); // half of the kiwi, longest towards us
const float CUT = 0.12, SNAP = -0.13;  // where the kiwi is cut (its z), where the blade is (its x)
float lin(float a, float b) { return clamp((T - a) / (b - a), 0.0, 1.0); }
float S(float a, float b) { return smoothstep(a, b, T); }
// Where everything is now. Worked out once for each picture's pixel, not in map().
vec3 knife, body, disc, tip; float look_, rock, lean, thick, swell, shake; mat3 discR, tipR; bool isCut, isSnapped, isFree; float mode_;
vec3 L; vec3 eye, vf, vr, vu;
mat3 turn(float yaw, float roll, float spin) { // world to thing
  float a = cos(yaw), b = sin(yaw), c = cos(roll), d = sin(roll), e = cos(spin), f = sin(spin);
  mat3 Y = mat3(a, 0, b, 0, 1, 0, -b, 0, a), X = mat3(1, 0, 0, 0, c, -d, 0, d, c), Z = mat3(e, f, 0, -f, e, 0, 0, 0, 1);
  return Z * X * Y;
}
void pose() {
  float f, y = mix(2.0, 0.86, 1.0 - pow(1.0 - lin(0.0, 0.55), 3.0));
  y += 0.12 * S(0.5, 0.88);
  f = lin(0.9, 1.08); y = mix(y, 0.645, f * f);
  f = lin(1.15, 2.28); y = mix(y, 0.12, f * (0.75 + 0.25 * f)) + 0.006 * sin(T * 42.0) * f * step(T, 2.3);
  f = lin(2.28, 2.38); y = mix(y, 0.0, f * f);
  y = mix(y, 1.02, S(2.75, 3.5));
  y = mix(y, 0.67, S(3.75, 4.5));
  y += 0.09 * S(5.0, 5.4);
  y += 0.16 * S(6.15, 6.3);
  f = lin(7.0, 7.55); y = mix(y, 2.1, f * f);
  float panic = S(6.2, 6.35) * (1.0 - S(6.9, 7.2));
  knife = vec3(0.02 * sin(T * 9.0) * S(1.1, 1.3) * (1.0 - S(2.2, 2.4)) + 0.018 * sin(T * 51.0) * panic, y, mix(0.02, 0.46, S(2.95, 3.6)));
  rock = 0.07 * sin(T * 5.0) * S(1.1, 1.4) * (1.0 - S(2.1, 2.35)) - 0.05 * S(0.5, 0.88) * (1.0 - S(0.9, 1.08)) - 0.10 * S(3.0, 3.5) * (1.0 - S(4.0, 4.5)) + 0.05 * sin(T * 43.0) * panic - 0.12 * S(6.15, 6.35);
  look_ = 0.95 * S(6.35, 6.65); knife.x -= 0.13 * S(6.3, 6.6); knife.y -= 0.02 * S(6.4, 6.6);
  isCut = T > 1.08 && T < 7.62;
  // the body: takes the hits
  float hit = exp(-5.0 * max(T - 1.08, 0.0)) * step(1.08, T) * sin((T - 1.08) * 26.0) + 1.3 * exp(-5.0 * max(T - 7.62, 0.0)) * step(7.62, T) * sin((T - 7.62) * 24.0);
  lean = 0.035 * hit - 0.05 * lin(1.2, 2.4) * (1.0 - S(2.4, 2.9)) ;
  body = vec3(0.0, 0.33 - 0.012 * abs(hit), -0.1);
  // the slice: leans, rolls over its round side, rocks, stands up, saws
  f = lin(2.42, 3.02);
  float a = T - 3.02, roll = mix(0.09 * lin(1.2, 2.35), PI * 0.5 + 0.3, f * f), yaw = 0.0, spin = 0.0;
  if (a > 0.0) { roll = PI * 0.5 + 0.3 * exp(-2.6 * a) * cos(9.5 * a); yaw = 0.16 * exp(-2.0 * a) * sin(12.0 * a); }
  float low = length(vec2(A.y * cos(roll), A.z * sin(roll)));
  thick = 0.34;
  vec3 c = vec3(0.0, low, -0.1 + 0.36 * roll + 0.035 * lin(1.1, 2.3));
  c.x += 0.05 * yaw;
  discR = turn(yaw, roll, 0.0);
  disc = c;
  if (T > 4.35) {
    float crouch = S(4.35, 4.6) * (1.0 - S(4.6, 4.7));
    roll += 0.28 * sin(T * 38.0) * crouch * 0.35;
    float up = lin(4.6, 4.88);
    roll = mix(roll, 2.0 * PI, S(4.66, 5.05)); yaw = mix(yaw, -1.02, S(4.66, 5.05)); spin = 15.0 * max(T - 4.66, 0.0);
    float back = S(7.05, 7.62); back *= back;
    thick = mix(mix(0.34, 0.085, S(4.62, 5.0)), 0.34, back);
    vec3 m = vec3(0.0, 0.15 - 0.02 * crouch, 0.46);
    m.y = mix(m.y, 0.37, 1.0 - (1.0 - up) * (1.0 - up));
    m.y = mix(m.y, 1.17, S(4.98, 5.45)) + 0.02 * sin(T * 5.0) * S(5.3, 5.6);
    m.x = SNAP * S(4.7, 5.0) - 0.17 * S(5.6, 6.2);
    yaw *= 1.0 - back; spin = mix(spin, 6.0 * PI * 2.0, back);
    m = mix(m, vec3(0.0, 0.33, -0.1 + CUT + 0.15), back);
    discR = turn(yaw, roll, spin);
    disc = m - vec3(0.0, 0.0, CUT + min(thick, 0.3) * 0.5) * discR;
  }
  isSnapped = T > 5.08 && T < 8.75; isFree = T > 6.15;
  swell = S(6.1, 6.4);
  tip = knife; tipR = turn(0.0, 0.0, -rock);
  if (isFree) {
    f = lin(6.15, 6.62); float g = f * f, land = lin(6.62, 6.8), b2 = max(T - 6.62, 0.0);
    vec3 from = vec3(-0.33, 0.90, 0.46), to = vec3(-0.47, 0.08, 0.24);
    vec3 m = mix(from, to, g); m.y += 0.10 * abs(sin(b2 * 11.0)) * exp(-6.0 * b2) * step(0.001, b2);
    m.y -= 0.11 * S(7.7, 8.6);
    tipR = turn(-1.75 * g, PI * 0.5 * (0.55 * g + 0.45 * land) + 0.16 * exp(-4.0 * b2) * sin(b2 * 22.0), 0.0);
    tip = m - vec3(-0.33, 0.14, 0.0) * tipR;
  }
  shake = exp(-9.0 * max(T - 2.38, 0.0)) * step(2.38, T) + 0.7 * exp(-9.0 * max(T - 6.62, 0.0)) * step(6.62, T);
}
vec3 held(vec3 p) { p -= knife; p.x -= 0.3 * step(6.15, T); p.xz *= rot(look_); p.x += 0.3 * step(6.15, T); p.xy *= rot(rock); return p; }
float both(float a, float b, float k) { return -melt(-a, -b, k); }
float bladeShape(vec2 k) {
  float u = clamp((-k.x - 0.1) / 0.46, 0.0, 1.0), u2 = u * u;
  return max(max(0.145 * u2 * u - k.y, k.y - 0.235 + 0.09 * u2 * u), max(k.x - 0.27, -0.558 - k.x)) * 0.86;
}
float blade(vec3 k, float fat) { // fat: how much of it is kiwi already
  float d = max(bladeShape(k.xy), abs(k.z) - mix(0.003, 0.018, clamp(k.y / 0.2, 0.0, 1.0))) - 0.003;
  if (fat > 0.001) { vec3 q = vec3(max(abs(k.x - SNAP) - 0.05, 0.0) * 0.8, k.y - 0.118, k.z); d = melt(d, ellipsoid(q, vec3(0.1, 0.125, 0.082) * fat), 0.05); }
  return d;
}
vec2 fruit(vec3 p) {
  vec3 q = p - body; q.yz *= rot(lean);
  float d = ellipsoid(q, A);
  if (!isCut) return vec2(d, 2.0);
  d = both(d, q.z - CUT, 0.022);
  vec3 s = discR * (p - disc);
  float e = length(s) - 0.45;
  if (e < 0.12) e = both(both(ellipsoid(s, A), CUT - s.z, 0.022), s.z - CUT - thick, 0.022);
  return near(vec2(d, 2.0), vec2(e, 3.0));
}
vec2 steel(vec3 p) {
  vec3 k = held(p);
  vec2 r = vec2(1e3, 4.0);
  float far = length(k - vec3(0.1, 0.15, 0.0)) - 0.95;
  if (far > 0.2) r.x = far;
  else {
    float b = blade(k, swell);
    if (isSnapped) b = isFree ? max(b, SNAP - k.x) : max(b, 0.004 - abs(k.x - SNAP));
    b = min(b, box(k - vec3(0.285, 0.165, 0.0), vec3(0.022, 0.062, 0.028), 0.012));
    r = near(r, vec2(b, 4.0));
    r = near(r, vec2(box(k - vec3(0.5, 0.175, 0.0), vec3(0.2, 0.045, 0.03), 0.028), 5.0));
    // six fingers around the handle, all the same one
    float i = clamp(floor((k.x - 0.355) / 0.062 + 0.5), 0.0, 5.0);
    vec3 f = k - vec3(0.355 + 0.062 * i, 0.0, 0.0);
    float curl = 0.012 * sin(i * 2.1 + T * 3.0);
    float hand = melt(limb(f, vec3(0.0, 0.245, 0.03), vec3(0.0, 0.2, 0.072), 0.031, 0.032), limb(f, vec3(0.0, 0.2, 0.072), vec3(0.0, 0.115 + curl, 0.056), 0.032, 0.027), 0.02);
    hand = melt(hand, ellipsoid(k - vec3(0.52, 0.255, -0.02), vec3(0.2, 0.065, 0.07)), 0.03);
    hand = melt(hand, limb(k, vec3(0.42, 0.26, 0.0), vec3(0.27, 0.262, 0.012), 0.04, 0.03), 0.04);
    hand = melt(hand, limb(k, vec3(0.62, 0.27, -0.04), vec3(1.15, 0.8, -0.25), 0.075, 0.12), 0.08);
    r = near(r, vec2(hand, 6.0));
  }
  if (isFree && isSnapped) { vec3 t = tipR * (p - tip); float e = length(t - vec3(-0.33, 0.14, 0.0)) - 0.27; if (e < 0.1) e = max(blade(t, swell), t.x - SNAP); r = near(r, vec2(e, 7.0)); }
  return r;
}
vec2 map(vec3 p) {
  vec2 r = steel(p);
  vec2 b = vec2(box(p - vec3(0.0, -0.06, 0.12), vec3(0.72, 0.06, 0.78), 0.03), 1.0);
  r = T > 7.65 ? meltIn(b, r, 0.10 * S(7.65, 7.9)) : near(r, b); // the end of the knife melts into the board
  if (mode_ < 0.5) r = near(r, fruit(p));
  return r;
}
float pane(vec3 d, vec3 b, vec2 size, float soft) { // a bright window in direction b
  float k = dot(d, b); if (k < 0.05) return 0.0;
  vec3 r = normalize(cross(b, vec3(0, 1, 0))), u = cross(r, b);
  vec2 q = abs(vec2(dot(d, r), dot(d, u)) / k);
  vec2 e = smoothstep(size + soft, size - soft, q);
  return e.x * e.y * smoothstep(0.012, 0.012 + soft * 0.6, q.x);
}
vec3 env(vec3 d) {
  vec3 c = mix(vec3(0.24, 0.13, 0.07), vec3(0.1, 0.17, 0.24), smoothstep(-0.35, 0.15, d.y));
  c += vec3(0.05, 0.09, 0.14) * smoothstep(0.0, 1.0, d.y);
  c += vec3(3.6, 3.3, 2.9) * pane(d, normalize(vec3(-0.80, 0.72, 0.22)), vec2(0.36, 0.44), 0.05);
  c += vec3(2.6, 1.7, 0.9) * pane(d, normalize(vec3(-0.5, 0.45, -0.75)), vec2(0.5, 0.42), 0.16);
  c += vec3(0.5, 0.9, 1.5) * pane(d, normalize(vec3(0.95, 0.25, 0.1)), vec2(0.12, 0.6), 0.06);
  return c;
}
/** The inside of a kiwi. u: 1 is the skin. w: how much there is (seeds and all). */
vec4 flesh(vec2 u) {
  float r = length(u), a = atan(u.y, u.x), n = 23.0;
  vec3 c = mix(vec3(0.62, 0.95, 0.10), vec3(0.16, 0.56, 0.02), smoothstep(0.3, 0.95, r));
  float ray_ = 0.5 + 0.5 * cos(a * n);
  c = mix(c, vec3(0.86, 1.0, 0.42), 0.55 * ray_ * ray_ * smoothstep(0.22, 0.36, r) * smoothstep(0.86, 0.5, r));
  c = mix(c, vec3(0.80, 0.80, 0.36), smoothstep(0.27, 0.17, r + 0.018 * sin(a * 7.0)));
  float k = a * n / (2.0 * PI) + 0.5, id = floor(k), h = hash(id + 3.0);
  vec2 s = vec2((fract(k) - 0.5) * 2.0 * PI / n * r, r - 0.43 - 0.09 * (h - 0.5));
  float seed_ = smoothstep(0.012, -0.012, length(s * vec2(1.75, 0.85)) - 0.036);
  c = mix(c, vec3(0.03, 0.015, 0.02), seed_);
  c += 0.7 * smoothstep(0.013, 0.0, length(s - vec2(-0.006, 0.016)));
  c = mix(c, vec3(0.8, 1.0, 0.3), smoothstep(0.9, 0.94, r) * 0.6);
  c = mix(c, vec3(0.42, 0.22, 0.06), smoothstep(0.945, 0.975, r));
  return vec4(c, seed_);
}
vec3 glass(vec3 q, vec3 n, vec3 d, mat3 R, vec3 at_, float lo, float hi, float which) {
  vec3 o = R * (q - at_), rd = refract(d, n, 0.72), v = R * rd, m = R * n;
  vec3 a = o / A, b = v / A;
  float aa = dot(b, b), bb = dot(a, b), cc = min(dot(a, a) - 1.0, 0.0);
  float out_ = (-bb + sqrt(max(bb * bb - aa * cc, 0.0))) / aa;
  if (abs(v.z) > 1e-3) out_ = min(out_, max(((v.z > 0.0 ? hi : lo) - o.z) / v.z, 0.0));
  vec3 e = o + v * out_;
  float ndv = max(dot(n, -d), 0.0);
  vec3 through = exp(-out_ * vec3(4.2, 0.9, 7.0));
  vec3 behind = env(normalize(rd + 0.25 * n));
  if (which > 2.5 && lo - e.z > -0.004) { vec3 w = e * R + at_ - knife; behind = mix(behind, vec3(0.75, 0.8, 0.9), smoothstep(0.01, -0.01, bladeShape(w.xy)) * step(T, 3.3)); } // the blade behind the slice
  vec3 c = behind * through * 0.8;
  // the light that got in on the other side
  float focus = pow(clamp(0.5 - 0.5 * dot(n, L), 0.0, 1.0), 2.5);
  c += vec3(0.42, 0.95, 0.06) * (0.10 + 1.1 * focus) * (0.35 + 0.65 * smoothstep(0.0, 0.3, out_));
  // the white core, seen from the side
  float s = clamp(-dot(o.xy, v.xy) / max(dot(v.xy, v.xy), 1e-4), 0.0, out_);
  vec2 x = o.xy + v.xy * s;
  c += vec3(0.95, 0.95, 0.5) * 0.4 * (1.0 - abs(v.z)) * exp(-dot(x, x) * 160.0) * exp(-s * 1.5);
  bool face = m.z > 0.7 && o.z > hi - 0.03 || m.z < -0.7 && o.z < lo + 0.03;
  float rim_ = 0.0;
  if (face) {
    float R2 = sqrt(1.0 - (o.z / A.z) * (o.z / A.z)) * A.x;
    vec2 u = o.xy / R2, deep = v.xy / max(abs(v.z), 0.3) / R2;
    vec4 f = flesh(u), g = flesh(u + deep * 0.05);
    vec3 k = mix(g.rgb * 0.75, f.rgb, 0.55 + 0.45 * f.w); // seeds at two depths
    float r = length(u);
    c = mix(c, k * (0.55 + 0.35 * max(dot(n, L), 0.0) + 0.55 * exp(-2.0 * r * r)), 0.86);
    float run = atan(u.y, u.x) - T * 5.0; // the light that runs along the cut
    rim_ = smoothstep(0.86, 0.95, r) * (0.35 + 3.5 * pow(0.5 + 0.5 * cos(run), 24.0) * step(2.4, T));
  } else {
    // through the skin: the same picture, swimming inside
    float z = (CUT - o.z) / (abs(v.z) < 1e-3 ? 1e-3 : v.z);
    if (z > 0.0 && z < out_ + 0.02) { vec2 u = (o.xy + v.xy * z) / 0.315; vec4 f = flesh(u); c = mix(c, f.rgb * (0.5 + 0.35 * focus + 0.3 * exp(-2.0 * dot(u, u))), 0.72 * exp(-z * 0.9) * smoothstep(1.02, 0.9, length(u))); }
    float skin = smoothstep(0.62, 0.12, ndv);
    float fuzz = noise(o * vec3(70.0, 70.0, 26.0));
    c = mix(c, vec3(0.40, 0.20, 0.05) * (0.6 + 0.6 * fuzz) * (0.5 + 0.8 * focus), 0.72 * skin);
    c += vec3(0.5, 0.36, 0.14) * 0.16 * smoothstep(0.62, 0.9, fuzz) * (0.4 + skin);
  }
  // a ball of glass: a dark line inside the edge, and the light it has caught, low on the far side
  if (!face) {
    c *= 1.0 - 0.45 * smoothstep(0.42, 0.24, ndv) * smoothstep(0.05, 0.2, ndv);
    vec2 g = vec2(dot(n, vr), dot(n, vu));
    float arc = smoothstep(0.10, 0.0, abs(length(g) - 0.80)) * smoothstep(0.55, 0.98, dot(normalize(g + 1e-4), normalize(vec2(0.62, -0.78))));
    c += vec3(0.75, 1.15, 0.22) * 0.95 * arc;
    c += vec3(0.7, 0.9, 0.3) * 0.5 * smoothstep(0.16, 0.0, ndv);
  }
  float fres = 0.05 + 0.95 * pow(1.0 - ndv, 4.5);
  c += env(reflect(d, n)) * min(fres, 0.75) * (face ? 0.7 : 1.0) + env(reflect(d, n)) * 0.12;
  c += vec3(1.3, 1.2, 1.0) * pow(max(dot(n, normalize(L - d)), 0.0), 220.0) * 2.0;
  c += vec3(0.62, 1.0, 0.30) * rim_;
  return c;
}
vec3 wood(vec2 q) {
  float plank = floor(q.y / 0.17), h = hash(plank + 7.0);
  float g = fbm(vec2(q.x * 2.2 + h * 9.0, q.y * 34.0 + 3.0 * noise(vec2(q.x * 2.0, plank))));
  vec3 c = mix(vec3(0.24, 0.11, 0.055), vec3(0.60, 0.32, 0.15), 0.25 + 0.55 * g + 0.35 * (h - 0.5));
  return c * (1.0 - 0.45 * smoothstep(0.008, 0.0, abs(fract(q.y / 0.17) * 0.17 - 0.003)));
}
vec3 underGlass(vec3 q) { // what the glass does to the sun on the board: a green pool with a bright heart
  vec3 c = vec3(1.0);
  for (int i = 0; i < 2; i++) {
    vec3 o, l; float on = 1.0;
    if (i == 0) { o = (q - body) / A; l = L / A; }
    else { if (!isCut) break; vec3 w = q - disc; w = discR * w - vec3(0.0, 0.0, CUT + 0.5 * min(thick, 0.3)); vec3 B = vec3(0.32, 0.32, max(min(thick, 0.3) * 0.62, 0.05)); o = w / B; l = (discR * L) / B; }
    float s = -dot(o, l) / dot(l, l);
    if (s < 0.0) continue;
    float b = length(o + l * s);
    vec3 k = vec3(0.16, 0.34, 0.05) + vec3(1.2, 2.5, 0.3) * exp(-b * b * 7.0) + vec3(0.5, 1.0, 0.2) * exp(-(b - 0.86) * (b - 0.86) * 160.0);
    c *= mix(vec3(1.0), k, smoothstep(1.06, 0.93, b));
  }
  return c;
}
vec3 room(vec2 p, vec3 d) { // a kitchen, far out of focus
  float g = -(eye.y + 0.12) / min(d.y, -1e-3), w = (-2.2 - eye.z) / d.z;
  vec3 q = eye + d * w;
  vec3 c = mix(vec3(0.05, 0.13, 0.17), vec3(0.10, 0.27, 0.32), smoothstep(0.0, 1.8, q.y));
  c = mix(c, vec3(1.0, 0.56, 0.22), 0.8 * exp(-2.6 * dot(q.xy - vec2(-1.0, 1.5), q.xy - vec2(-1.0, 1.5))));
  c = mix(c, vec3(0.32, 0.17, 0.09), 0.8 * smoothstep(0.1, 0.0, abs(q.y - 0.86) - 0.04)); // a shelf
  for (int i = 0; i < 6; i++) { // jars on it
    float f = float(i), hh = 0.13 + 0.07 * hash(f + 4.0);
    vec2 s = abs(q.xy - vec2(-0.98 + 0.36 * f + 0.08 * hash(f), 0.92 + hh)) - vec2(0.085 + 0.03 * hash(f + 8.0), hh);
    vec3 k = f < 1.0 ? vec3(0.62, 0.20, 0.12) : f < 2.0 ? vec3(0.75, 0.58, 0.32) : f < 3.0 ? vec3(0.20, 0.42, 0.22) : f < 4.0 ? vec3(0.78, 0.36, 0.12) : f < 5.0 ? vec3(0.60, 0.62, 0.58) : vec3(0.35, 0.16, 0.22);
    c = mix(c, k * (0.55 + 0.35 * smoothstep(0.06, -0.06, q.x + 0.98 - 0.36 * f)), 0.85 * smoothstep(0.045, -0.045, length(max(s + 0.03, 0.0)) - 0.03));
  }
  for (int i = 0; i < 9; i++) {
    float f = float(i), r = 0.07 + 0.08 * hash(f + 0.7);
    vec2 s = vec2(-1.15 + 0.27 * f + 0.1 * hash(f + 2.3), 0.62 + 0.95 * fract(f * 0.618 + 0.2));
    float b = length(q.xy - s) - r;
    vec3 k = mix(vec3(1.0, 0.62, 0.24), vec3(0.35, 0.8, 0.85), step(0.6, hash(f + 9.4)));
    c = mix(c, k * 1.1, (0.34 + 0.12 * sin(T * 0.7 + f)) * smoothstep(0.03, -0.03, b) * (1.0 + 0.7 * smoothstep(0.05, 0.0, abs(b))));
  }
  if (g < w && g > 0.0) {
    vec3 f = eye + d * g;
    vec3 stone = mix(vec3(0.10, 0.11, 0.13), vec3(0.2, 0.19, 0.2), fbm(f.xz * 5.0)) + vec3(0.30, 0.17, 0.08) * exp(-0.9 * dot(f.xz - vec2(-0.9, -1.6), f.xz - vec2(-0.9, -1.6)));
    stone *= 1.0 - 0.7 * smoothstep(0.3, 0.0, length(max(abs(f.xz - vec2(0.05, 0.16)) - vec2(0.72, 0.78), 0.0)));
    c = mix(stone, c, smoothstep(-1.5, -2.2, f.z));
  }
  return c;
}
float zoom;
vec2 seen(vec3 w) { vec3 v = w - eye; return zoom * vec2(dot(v, vr), dot(v, vu)) / dot(v, vf); }
float star(vec2 v, float s) { v = abs(v); return s < 0.001 ? 0.0 : exp(-dot(v, v) / (s * s * 0.03)) * 1.4 + 0.8 * exp(-v.x / (s * 0.28) - v.y / (s * 0.02)) + 0.8 * exp(-v.y / (s * 0.28) - v.x / (s * 0.02)); }
vec3 shot(vec2 p, float t);
vec3 film(vec2 p, float t) {
  pose();
  L = normalize(vec3(-0.62, 0.95, -0.42));
  p.y += 0.018 * shake * sin(t * 70.0);
  float wide = S(4.5, 5.2) * (1.0 - S(6.9, 7.7));
  vec3 look = vec3(0.0, 0.34 + 0.07 * wide, 0.12);
  zoom = 3.0 - 0.3 * wide;
  float sway = 0.1 * sin(t * 2.0 * PI / 9.0);
  eye = vec3(-0.95 + sway, 1.62, 3.35);
  vf = normalize(look - eye); vr = normalize(cross(vf, vec3(0, 1, 0))); vu = cross(vr, vf);
  vec3 c = 0.5 * (shot(p + vec2(0.0004, 0.0008), t) + shot(p - vec2(0.0004, 0.0008), t));
  // sparkles: along the cut, then off the saw, then a few for the show
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float f = float(i), beat = floor(t * 9.0 + f * 0.37), age = fract(t * 9.0 + f * 0.37), h1 = hash(f * 3.1 + beat), h2 = hash(f * 7.7 + beat * 1.3);
    vec3 w; float s = 0.0;
    if (t > 1.05 && t < 2.4) { float y = clamp((knife.y - 0.33) / 0.33, -0.98, 0.98), r = 0.33 * sqrt(1.0 - y * y); w = vec3((h1 * 2.0 - 1.0) * r, knife.y + 0.03 * h2 + 0.05 * age, 0.06); s = (0.25 + 0.75 * h2) * (1.0 - age) * (1.0 + 1.5 * exp(-8.0 * (t - 1.08))); }
    else if (t > 4.92 && t < 5.5) { w = vec3(SNAP, clamp(disc.y + 0.1, knife.y, knife.y + 0.23), 0.48) + vec3((h1 - 0.5) * 0.7, (h2 - 0.3) * 0.5, 0.1) * age; s = 1.1 * (1.0 - age); }
    else if (t > 7.6 && t < 8.1) { float a = f * PI / 4.0; w = vec3(cos(a) * 0.33, 0.33 + sin(a) * 0.33, 0.05) * vec3(1.0 + (t - 7.6), 1.0, 1.0); s = 1.2 * (1.0 - lin(7.6, 8.1)); }
    else if (i < 3) { float b2 = floor(t * 0.9 + f * 0.33), a2 = fract(t * 0.9 + f * 0.33); w = body + vec3(-0.17 + 0.16 * f, 0.22 - 0.08 * hash(b2 + f), 0.16); s = 0.9 * sin(a2 * PI) * step(0.35, hash(b2 * 3.0 + f)); }
    if (s > 0.01) glow += mix(vec3(1.0, 0.98, 0.85), vec3(0.8, 1.0, 0.5), h1) * star(p - seen(w), 0.16 * s);
  }
  return c + glow;
}
vec3 shot(vec2 p, float t) {
  vec3 d = normalize(p.x * vr + p.y * vu + zoom * vf);
  mode_ = 0.0;
  vec2 h = march(eye, d, 6.5);
  vec3 c;
  if (h.x < 0.0) c = room(p, d);
  else {
    vec3 q = eye + d * h.x, n = normalAt(q), key = vec3(1.35, 1.16, 0.9), fill = vec3(0.3, 0.36, 0.46);
    if (h.y > 1.5 && h.y < 2.5) { float c1 = cos(lean), s1 = sin(lean); c = glass(q, n, d, mat3(1, 0, 0, 0, c1, s1, 0, -s1, c1), body, -1.0, isCut ? CUT : 1.0, 2.0); }
    else if (h.y > 2.5 && h.y < 3.5) c = glass(q, n, d, discR, disc, CUT, CUT + thick, 3.0);
    else {
      mode_ = 1.0;
      float lit = shadow(q + n * 0.012, L, 12.0, 1.6);
      mode_ = 0.0;
      float ao = open_(q, n);
      if (h.y < 1.5) {
        vec3 sun = n.y > 0.5 ? underGlass(q) : vec3(0.6);
        c = wood(q.xz) * (key * sun * lit * max(dot(n, L), 0.0) * 1.05 + fill * (0.35 + 0.65 * ao) * 0.8);
        c += env(reflect(d, n)) * 0.045 * (0.3 + 0.7 * ao);
        c += vec3(0.03, 0.16, 0.0) * max(sun.g - 1.0, 0.0) * lit;
      } else if (h.y > 5.5 && h.y < 6.5) {
        vec3 k = held(q);
        vec3 skin = mix(vec3(0.95, 0.60, 0.45), vec3(1.0, 0.42, 0.34), 0.5 * (1.0 - ao));
        float i = clamp(floor((k.x - 0.355) / 0.062 + 0.5), 0.0, 5.0);
        vec2 nail = vec2(k.x - 0.355 - 0.062 * i, k.y - 0.112);
        float isNail = smoothstep(0.004, -0.002, length(nail * vec2(1.0, 0.75)) - 0.017) * step(0.05, k.z);
        skin = mix(skin, vec3(1.0, 0.72, 0.70), isNail);
        c = shade(skin, n, d, normalize(vec3(-0.6, 0.8, 0.6)), 0.55 + 0.45 * lit, ao, 0.35 + 0.5 * isNail, key * 0.95, fill);
        c = mix(c, vec3(0.13, 0.2, 0.42) * (0.5 + n.y * 0.5 + 0.3 * max(dot(n, L), 0.0)), smoothstep(0.80, 0.81, k.x + 0.6 * (k.y - 0.27))); // a sleeve
      } else if (h.y > 4.5 && h.y < 5.5) {
        c = shade(vec3(0.12, 0.05, 0.035), n, d, normalize(vec3(-0.6, 0.8, 0.6)), 0.5 + 0.5 * lit, ao, 0.8, key, fill);
      } else {
        vec3 k; if (h.y > 6.5) k = tipR * (q - tip); else k = held(q);
        vec3 r = reflect(d, n), nk = h.y > 6.5 ? tipR * n : n; if (h.y < 6.5) { nk.xz *= rot(look_); nk.xy *= rot(rock); }
        float u = clamp((-k.x - 0.1) / 0.46, 0.0, 1.0), up = k.y - 0.145 * u * u * u;
        float brush = noise(vec2(k.x * 240.0, k.y * 7.0));
        float sky = smoothstep(-0.1, 0.22, k.y + 0.3 * k.x + 0.3 * n.x + 0.03 * sin(k.x * 9.0));
        c = mix(vec3(0.16, 0.20, 0.27), vec3(0.74, 0.80, 0.88), sky) * (0.9 + 0.16 * (brush - 0.5)) + env(r) * 0.3;
        c += vec3(0.8, 0.85, 0.95) * (0.9 * exp(-pow((k.x + k.y * 0.6 + 0.62 - 1.0 * fract(t * 0.28)) * 9.0, 2.0)) + 0.45 * smoothstep(0.034, 0.03, up)); // a glint, and the ground edge
        c += vec3(0.25, 0.75, 0.05) * 0.8 * exp(-9.0 * max(fruit(q).x, 0.0)); // the kiwi in the steel
        c *= 0.6 + 0.4 * lit;
        float cut_ = isSnapped ? abs(k.x - SNAP) : 9.0;
        if (t > 5.9) { // it is kiwi inside
          float in_ = smoothstep(0.15, 0.09, cut_ + 0.02 * noise(q * 40.0));
          float fuzz = noise(k * vec3(60.0, 130.0, 130.0));
          vec3 g = vec3(0.50, 0.29, 0.10) * (0.55 + 0.75 * fuzz) + 0.12 * pow(1.0 - max(dot(n, -d), 0.0), 2.0);
          if (abs(nk.x) > 0.75 && cut_ < 0.02) { g = flesh(vec2((k.y - 0.118) / 0.128, k.z / 0.085)).rgb * 1.05; in_ = 1.0; }
          c = mix(c, g * (0.72 + 0.4 * lit), in_ * S(5.9, 6.25));
        } else if (isSnapped) c += vec3(1.0, 1.0, 0.7) * 2.0 * smoothstep(0.012, 0.0, abs(k.x - SNAP));
      }
    }
  }
  return c;
}`,
};
