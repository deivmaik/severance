// Something large and shy films itself at work. It has a badge, so nobody asks.
export default {
  id: 'bigfoot',
  user: 'forest.guy.corporate.ai',
  caption: 'Office vlog 🌲💼 nobody knows. day 3 of 5',
  sound: 'Original audio · heavy breathing (lofi)',
  likes: '12.4M',
  comments: [
    ['linda.k.1962', 'He is so well spoken. Which department'],
    ['hr_official_notreal', 'please come to room 4. bring the badge'],
    ['growth.hacker.gary', 'eating the roadmap is a strong Q1 move'],
    ['blurry_photo_fan', 'fake. the real one is out of focus'],
    ['steve_from_marketing', 'I sit next to him. great guy. smells like rain'],
    ['human.employee.4', 'wasn\'t that a coffee two seconds ago'],
  ],
  seconds: 10,
  words: [[0.3, 2.1, 'Day 3 in the office.'], [2.5, 4.5, 'They think I am from marketing.'], [4.9, 6.8, 'Someone asked for my roadmap.'], [8.0, 9.8, 'I ate the roadmap.']],
  glsl: /* glsl */`
#define FLOOR -2.9
#define ROOF 1.25
#define WALL 1.75
vec3 H, O, elbow; // the head, what is in the hand, and the arm for that
vec3 turn; // yaw, pitch, roll of the head
vec2 gaze; vec2 gob; // where it looks; how wide and how open the mouth is
float lids, brow, sheet, eaten, puff, scrap, stride, handOut, empty;

float on(float a, float b, float t) { return smoothstep(a, a + 0.2, t) * smoothstep(b + 0.2, b, t); }
void stage(float t) {
  stride = t * PI * 1.6;
  float bob = abs(sin(stride)), sway = sin(stride);
  float back = on(2.75, 3.65, t), side = on(5.0, 5.6, t), glance = on(1.15, 1.75, t);
  float chew = smoothstep(6.95, 7.1, t) * smoothstep(8.55, 8.45, t), bite = abs(sin((t - 6.95) * 13.0)) * chew;
  float gulp = on(8.95, 9.15, t);
  H = vec3(-0.05 + 0.03 * sway, 0.2 + 0.035 * bob, 0.0) + vec3(-0.06, -0.02, -0.05) * back + vec3(0.0, 0.02 * gulp - 0.014 * bite, 0.03 * chew);
  turn = vec3(0.05 * sin(t * 0.9) - 0.85 * back - 0.42 * side + 0.3 * glance + 0.12 * chew, 0.02 + 0.03 * sin(stride * 2.0) + 0.16 * gulp - 0.05 * bite - 0.05 * back, -0.03 * sway + 0.07 * back - 0.1 * on(6.0, 6.75, t));
  float early = on(2.6, 2.95, t) - 1.5 * on(3.1, 3.6, t), dart = on(4.05, 4.25, t) - on(4.4, 4.6, t);
  gaze = vec2(0.03 - 0.5 * early - 0.5 * on(4.85, 5.6, t) + 0.5 * on(5.75, 6.05, t) + 0.45 * on(1.0, 1.65, t) + 0.38 * dart + 0.4 * on(7.05, 7.6, t) - 0.42 * on(7.75, 8.3, t), 0.02 - 0.12 * on(7.05, 7.6, t));
  float blink = max(max(on(0.72, 0.72, t + 0.1), on(2.45, 2.45, t + 0.1)), max(on(4.75, 4.75, t + 0.1), on(9.0, 9.1, t)));
  float wide = max(max(back, side), chew);
  lids = mix(0.62 + 0.22 * wide, -0.75, clamp(blink * 1.6, 0.0, 1.0));
  brow = 0.3 + 0.7 * max(side, max(back, on(6.0, 6.8, t))) - 0.3 * on(9.2, 9.9, t);
  float says = max(max(on(0.35, 1.7, t), on(2.4, 2.65, t) + on(3.95, 4.3, t)), max(on(4.9, 5.1, t) + on(5.7, 5.9, t), 0.0));
  float talk = says * (0.012 + 0.05 * abs(sin(t * 10.0) * sin(t * 6.3 + 1.0)));
  float eek = on(6.05, 6.75, t), grin = on(9.3, 9.8, t);
  gob = vec2(0.115 + 0.055 * eek + 0.05 * grin - 0.02 * says, 0.006 + talk + 0.042 * eek + 0.034 * grin + 0.05 * bite + 0.01 * chew);
  puff = smoothstep(7.2, 8.2, t) * smoothstep(9.1, 8.95, t) * (0.75 + 0.25 * sin(t * 22.0)); 
  sheet = smoothstep(3.0, 3.5, t) * step(t, 9.2); // a coffee, until it is not
  float up = smoothstep(4.6, 5.05, t) * step(t, 9.2), feed = smoothstep(6.7, 7.0, t) * step(t, 9.2), gone = clamp((t - 7.0) / 1.45, 0.0, 1.0);
  vec3 mouth = H + vec3(0.05, -0.2, 0.5);
  O = vec3(0.4, -0.36 + 0.02 * sin(stride * 2.0 + 1.0), 0.8);
  O = mix(O, vec3(0.5, 0.16 + 0.02 * sin(stride * 2.0 + 1.0), 0.62), up);
  O = mix(O, mouth + vec3(mix(0.24, -0.23, floor(gone * 6.0) / 6.0 + smoothstep(0.3, 1.0, fract(gone * 6.0)) / 6.0), 0.0, 0.0), feed);
  handOut = smoothstep(8.45, 8.8, t) * smoothstep(9.95, 9.5, t);
  O += vec3(0.35, -1.0, 0.0) * handOut;
  elbow = vec3(0.78, -0.95, 0.5) + 0.35 * (O - vec3(0.4, -0.36, 0.8)) * vec3(1.0, 1.0, 0.5);
  eaten = feed; empty = step(8.46, t) * step(t, 9.2); scrap = smoothstep(7.5, 7.52, t) * smoothstep(10.0, 9.95, t);
}
vec3 toHead(vec3 p) { p -= H; p.xz *= rot(turn.x); p.yz *= rot(turn.y); p.xy *= rot(turn.z); return p; }
/** 1 where there is a face and not fur. */
float bare(vec3 h) {
  vec2 e = vec2(abs(h.x) - 0.1, h.y - 0.045) / vec2(0.135, 0.125), m = (h.xy - vec2(0.0, -0.15)) / vec2(0.19, 0.16);
  float d = min(length(e), length(m)) ;
  return smoothstep(1.12, 0.86, d) * smoothstep(0.02, 0.14, h.z);
}
float hair(vec3 q) { q.xz += 0.035 * sin(q.yy * vec2(9.0, 7.0) + q.zx * 6.0); return 0.55 * noise(q * vec3(58.0, 9.0, 58.0)) + 0.45 * noise(q * vec3(19.0, 5.0, 19.0) + 5.0); }
vec2 head(vec3 h) {
  vec3 m = vec3(abs(h.x), h.yz);
  float drop = gob.y * 0.9;
  float d = ellipsoid(h - vec3(0.0, 0.07, -0.06), vec3(0.335, 0.37, 0.34));
  d = melt(d, ellipsoid(h - vec3(0.0, 0.36, -0.1), vec3(0.15, 0.17, 0.2)), 0.16); // the point on top
  d = melt(d, ellipsoid(h - vec3(0.0, -0.24 - drop, 0.02), vec3(0.32, 0.24, 0.27)), 0.12); // a beard, all the way round
  d = melt(d, limb(m, vec3(0.035, 0.145 + 0.03 * brow, 0.27), vec3(0.2, 0.135 - 0.02 * brow, 0.2), 0.062, 0.05), 0.05); // brows
  d = melt(d, ellipsoid(m - vec3(0.15 + 0.03 * puff, -0.12, 0.21), vec3(0.1, 0.085, 0.09) * (1.0 + 0.5 * puff)), 0.06); // cheeks
  float face = bare(h);
  if (d < 0.12) d -= 0.085 * (1.0 - face) * hair(h) * (1.0 + 0.5 * smoothstep(0.25, 0.5, h.y));
  d = melt(d, ellipsoid(h - vec3(0.0, -0.15, 0.25), vec3(0.185, 0.115, 0.17)), 0.05); // muzzle
  d = melt(d, ellipsoid(h - vec3(0.0, -0.255 - drop, 0.27), vec3(0.13, 0.06, 0.13)), 0.03); // lower lip
  float smile = 0.035 * smoothstep(0.02, 0.16, m.x);
  vec3 g = h - vec3(0.0, -0.205 + smile - drop * 0.5, 0.42);
  d = carve(d, ellipsoid(g, vec3(gob.x, gob.y, 0.15)), 0.018);
  d = min(d, melt(ellipsoid(h - vec3(0.0, -0.045, 0.4), vec3(0.06, 0.05, 0.055)), ellipsoid(m - vec3(0.05, -0.062, 0.385), vec3(0.042, 0.034, 0.045)), 0.03)); // nose
  d = min(d, ellipsoid(m - vec3(0.4, 0.05, -0.05), vec3(0.055, 0.085, 0.045))); // ears
  vec3 e = m - vec3(0.112, 0.05, 0.245);
  float ball = length(e) - 0.084, lid = length(e) - 0.0935;
  float shut = max(lid, -(e.y * cos(lids) - e.z * sin(lids)));
  shut = min(shut, max(lid, e.y * 0.82 + e.z * 0.57));
  d = min(d, shut);
  vec2 r = near(vec2(d, 1.0), vec2(ball, 3.0));
  if (gob.y > 0.012) {
    float teeth = min(ellipsoid(h - vec3(0.0, -0.165 + smile, 0.27), vec3(0.15, 0.048, 0.125)), ellipsoid(h - vec3(0.0, -0.262 - drop, 0.265), vec3(0.13, 0.035, 0.115)));
    r = near(r, vec2(teeth, 4.0));
  }
  if (scrap > 0.5) { vec3 s = h - vec3(-0.13, -0.33 - drop, 0.33); s.xy *= rot(0.6); s.xz *= rot(-0.35); r = near(r, vec2(box(s, vec3(0.04, 0.028, 0.004), 0.002), 9.0)); }
  return r;
}
/** The hand, and the coffee or the plan that it holds. */
vec2 held(vec3 p) {
  vec3 o = p - O;
  float curl = 0.03 * sin(o.x * 9.0 + T * 3.0) * smoothstep(0.2, -0.1, o.x);
  float paper = box(o - vec3(0.0, 0.0, curl), vec3(0.225, 0.165, 0.005), 0.004) * 0.85;
  if (eaten > 0.5) paper = max(paper, H.x + 0.055 + 0.02 * abs(sin(o.y * 55.0)) - p.x);
  float mug = max(cylinder(o, 0.115, 0.13, 0.02), -cylinder(o - vec3(0.0, 0.1, 0.0), 0.098, 0.12, 0.01));
  mug = min(mug, cylinder(o - vec3(0.0, -0.02, 0.0), 0.1, 0.1, 0.01));
  vec2 r = vec2(mix(mug, paper, sheet) + 9.0 * empty, 8.0);
  float x = mix(0.06, 0.17, sheet), fist = 1e3, z = 0.0;
  for (int i = 0; i < 5; i++) {
    float y = -0.085 + 0.043 * float(i);
    vec3 a = vec3(x + 0.12, y - 0.02, z - 0.02), b = vec3(x + 0.04, y, z + mix(0.12, 0.035, sheet)), c = vec3(x - mix(0.08, 0.03, sheet), y + 0.004, z + mix(0.135, 0.03, sheet));
    fist = min(fist, min(limb(o, a, b, 0.028, 0.026), limb(o, b, c, 0.026, 0.021)));
  }
  r = near(r, vec2(fist, 5.0));
  vec3 w = vec3(x + 0.17, -0.03, z - 0.02);
  float arm = melt(sphere(o - w, 0.085), limb(p, O + w, elbow, 0.08, 0.15), 0.05);
  arm = melt(arm, limb(p, elbow, vec3(0.75, -0.7, -0.1), 0.15, 0.2), 0.08);
  if (arm < 0.1) arm -= 0.07 * hair(o + 9.0);
  return near(r, vec2(arm, 2.0));
}
vec2 map(vec3 p) {
  vec2 r;
  float b = length(p - H) - 0.68;
  if (b > 0.12) r = vec2(b, 0.0); else { r = head(toHead(p)); r.x *= 0.8; }
  // Shoulders, chest, and the arm that holds the phone.
  vec3 q = p; q.x -= 0.02 * sin(stride); q.y -= 0.02 * abs(sin(stride)); q.xy *= rot(0.03 * sin(stride));
  float d = ellipsoid(q - vec3(-0.02, -1.5, -0.12), vec3(0.88, 1.24, 0.47));
  d = melt(d, ellipsoid(q - vec3(-0.03, -0.3, -0.1), vec3(0.34, 0.3, 0.28)), 0.16);
  d = melt(d, limb(q, vec3(-0.7, -0.62, 0.0), vec3(-0.44, -0.36, 1.35), 0.21, 0.125), 0.14);
  if (d < 0.14) d -= 0.1 * hair(q + 3.0);
  r = meltIn(r, vec2(d * 0.8, 2.0), 0.05);
  // The badge.
  vec3 c = q - vec3(0.0, -0.29, 0.38); float swing = 0.12 * sin(stride + 0.6);
  c.xy *= rot(swing); c.y += 0.2; c.yz *= rot(-0.12);
  float s = length(c) - 0.45;
  if (s < 0.1) {
    r = near(r, vec2(box(c, vec3(0.125, 0.155, 0.01), 0.008), 6.0));
    vec3 a = vec3(abs(q.x), q.yz);
    r = near(r, vec2(min(limb(a, vec3(0.0, -0.33, 0.4), vec3(0.2, -0.1, 0.3), 0.014, 0.014), box(c - vec3(0.0, 0.17, 0.0), vec3(0.02, 0.03, 0.014), 0.006)), 7.0));
  } else r.x = min(r.x, s);
  s = min(capsule(p, O + vec3(0.03, 0.0, 0.0), elbow, 0.31), capsule(p, elbow, vec3(0.75, -0.7, -0.1), 0.31));
  if (s < 0.1) { vec2 h = held(p); h.x *= 0.85; r = near(r, h); } else r.x = min(r.x, s);
  return r;
}
/** As march(), and also how close the ray came to anything: that is where loose hair is. */
vec3 trek(vec3 o, vec3 d, float far) {
  float t = 0.75, close = 1.0, at = 0.0;
  for (int i = 0; i < 72; i++) {
    vec2 h = map(o + d * t);
    if (h.x < 0.0012 * t) return vec3(t, h.y, 0.0);
    if (h.x < close && h.y > 0.5 && h.y < 2.5) { close = h.x; at = t; }
    t += h.x; if (t > far) break;
  }
  return vec3(-1.0, at, close);
}
/** A colleague, flat, because he is far away. u in meters from between his feet. */
vec4 colleague(vec2 u, float t) {
  float shock = smoothstep(7.2, 7.4, t), ask = on(5.3, 6.7, t);
  float head = length((u - vec2(-0.02, 1.62)) * vec2(1.0, 0.82)) - 0.105;
  vec2 b = abs(u - vec2(0.0, 1.17)) - vec2(0.15 - 0.03 * (1.17 - u.y), 0.27); float body = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.05;
  vec2 l = abs(vec2(abs(u.x) - 0.09, u.y - 0.45)) - vec2(0.05, 0.45); float legs = length(max(l, 0.0)) + min(max(l.x, l.y), 0.0) - 0.025;
  vec3 v = vec3(u, 0.0);
  vec3 hand = mix(mix(vec3(-0.3, 0.85, 0), vec3(-0.45, 1.56, 0), ask), vec3(-0.17, 1.66, 0), shock);
  float arm = min(capsule(v, vec3(-0.19, 1.38, 0), mix(vec3(-0.27, 1.1, 0), vec3(-0.36, 1.25, 0), max(ask, shock)), 0.05), capsule(v, mix(vec3(-0.27, 1.1, 0), vec3(-0.36, 1.25, 0), max(ask, shock)), hand, 0.042));
  float other = min(capsule(v, vec3(0.19, 1.38, 0), vec3(0.28, 1.12, 0), 0.05), capsule(v, vec3(0.28, 1.12, 0), mix(vec3(0.2, 0.9, 0), vec3(0.15, 1.66, 0), shock), 0.042));
  float round_ = 0.72 + 0.4 * smoothstep(0.2, -0.2, u.x);
  vec4 c = vec4(0.0);
  c = mix(c, vec4(vec3(0.13, 0.16, 0.24) * round_, 1.0), smoothstep(0.012, -0.004, legs));
  c = mix(c, vec4(vec3(0.2, 0.42, 0.78) * round_, 1.0), smoothstep(0.012, -0.004, min(body, min(arm, other))));
  vec3 skin = vec3(0.86, 0.6, 0.47) * round_;
  c = mix(c, vec4(skin, 1.0), smoothstep(0.012, -0.004, min(min(length(v - hand) - 0.055, length(v - mix(vec3(0.2, 0.9, 0), vec3(0.15, 1.66, 0), shock)) - 0.055), min(head, capsule(v, vec3(0, 1.4, 0), vec3(0, 1.56, 0), 0.05)))));
  vec3 inner = vec3(0.24, 0.13, 0.08) * round_;
  c = mix(c, vec4(inner, 1.0), smoothstep(0.012, -0.004, max(length((u - vec2(-0.01, 1.655)) * vec2(1.0, 0.9)) - 0.122, 1.665 + 0.25 * abs(u.x + 0.03) - u.y)));
  float eyes = length(vec2(abs(u.x + 0.03) - 0.04, u.y - 1.635)) - 0.014 - 0.006 * shock;
  c.rgb = mix(c.rgb, vec3(0.05), smoothstep(0.008, 0.0, eyes) * c.a);
  c.rgb = mix(c.rgb, vec3(0.25, 0.05, 0.05), smoothstep(0.008, 0.0, length((u - vec2(-0.03, 1.565)) * vec2(1.0, 0.7)) - 0.004 - 0.022 * shock) * c.a);
  return c;
}
/** The corridor behind: a long box with lights in the roof, worked out and not searched for. */
vec3 corridor(vec3 o, vec3 d, float t) {
  vec3 w = (vec3(WALL * sign(d.x), d.y > 0.0 ? ROOF : FLOOR, -19.0) - o) / d;
  if (d.z > -0.02) w.z = 1e3;
  float k = min(w.x, min(w.y, w.z)); vec3 q = o + d * k;
  float z = q.z + 1.44 * t; // walls that stay where they are while he walks
  float lamp = 0.5 + 0.5 * cos((z - 1.2) * 2.0 * PI / 2.4);
  vec3 c;
  float corner = min(q.y - FLOOR, ROOF - q.y), side_ = WALL - abs(q.x);
  if (k == w.y && d.y > 0.0) {
    vec2 tile = vec2(q.x + 0.6, z) / 1.2; vec2 g = abs(fract(tile) - 0.5);
    c = vec3(0.72, 0.75, 0.74) * (0.75 + 0.25 * lamp) * (1.0 - 0.25 * smoothstep(0.485, 0.495, max(g.x, g.y)));
    float strip = max(abs(q.x) - 0.26, abs(mod(z, 2.4) - 1.2) - 0.98);
    c += vec3(0.5, 0.52, 0.5) * exp(-5.0 * max(strip, 0.0));
    c = mix(c, vec3(2.9, 3.0, 2.9), smoothstep(0.015, -0.015, strip));
    c *= mix(0.6, 1.0, smoothstep(0.0, 0.3, side_));
  } else if (k == w.y) {
    float pile = noise(q.xz * vec2(60.0, 40.0) + vec2(0.0, 57.6 * t)) * 0.5 + noise(vec2(q.x, z) * 9.0) * 0.3;
    c = mix(vec3(0.06, 0.27, 0.15), vec3(0.13, 0.46, 0.26), pile) * (0.85 + 0.35 * lamp);
    c *= mix(0.45, 1.0, smoothstep(0.0, 0.5, side_));
  } else if (k == w.z) {
    c = vec3(0.86, 0.9, 0.9);
    vec2 g = abs(q.xy - vec2(0.0, -0.7)) - vec2(1.0, 1.3); c = mix(c, vec3(1.9, 2.15, 2.3), step(max(g.x, g.y), 0.0) * step(0.05, abs(q.x)));
  } else {
    float s = sign(d.x), at = mod(z + (s > 0.0 ? 0.0 : 2.4), 4.8), id = floor((z + (s > 0.0 ? 0.0 : 2.4)) / 4.8);
    c = vec3(0.86, 0.87, 0.85) * (0.78 + 0.22 * lamp * smoothstep(-2.5, 1.2, q.y));
    float door = max(abs(at - 1.3) - 0.62, q.y - 0.55), frame = door - 0.09;
    c = mix(c, vec3(0.5, 0.53, 0.53), smoothstep(0.02, 0.0, frame));
    vec3 wood = mix(vec3(0.62, 0.42, 0.25), vec3(0.72, 0.5, 0.31), noise(vec2(at * 22.0, q.y * 1.5)));
    float glass = max(abs(at - 1.55) - 0.13, abs(q.y + 0.35) - 0.6);
    wood = mix(wood, vec3(0.75, 0.95, 1.0) + 0.5 * step(0.5, fract(q.y * 1.2 + at * 1.4)), smoothstep(0.01, -0.01, glass));
    wood = mix(wood, vec3(0.9), smoothstep(0.02, 0.0, max(abs(at - 0.82) - 0.03, abs(q.y + 1.1) - 0.16)));
    c = mix(c, wood, smoothstep(0.01, -0.01, door));
    vec2 f = abs(vec2(at - 3.4, q.y + 0.35)) - vec2(0.62, 0.5); float art = max(f.x, f.y); // a poster of a graph that goes up
    c *= 1.0 - 0.3 * smoothstep(0.12, 0.0, max(f.x, f.y + 0.02)) ;
    c = mix(c, vec3(0.12), smoothstep(0.02, 0.0, art));
    vec3 print_ = s > 0.0 ? vec3(0.96, 0.8, 0.36) : vec3(0.95, 0.55, 0.45);
    float rise = q.y + 0.75 - 0.55 * (at - 2.85) - 0.1 * sin(at * 14.0);
    print_ = mix(print_, vec3(1.0), smoothstep(0.05, 0.03, abs(rise)));
    c = mix(c, print_, smoothstep(0.01, -0.01, art + 0.06));
    c = mix(c, vec3(0.42, 0.45, 0.45), step(q.y, FLOOR + 0.22));
    c *= mix(0.62, 1.0, smoothstep(0.0, 0.5, corner));
    c = mix(c, vec3(0.45, 0.8, 0.55) * dot(c, vec3(0.33)), 0.35 * smoothstep(-1.4, FLOOR, q.y)); // the carpet on the wall
  }
  c = mix(c, vec3(0.93, 1.0, 1.0), 1.0 - exp(-0.0011 * k * k));
  // He comes out of a door, stands, sees it, and leaves without using his legs.
  float seen = smoothstep(4.6, 5.3, t) * smoothstep(8.8, 8.45, t);
  if (seen > 0.0) {
    float far = -6.2 - 1.5 * smoothstep(8.4, 8.8, t), kk = (far - o.z) / d.z;
    if (kk > 0.0 && kk < k + 1.0) {
      vec3 u = o + d * kk; float x = mix(-2.9, -0.72, seen);
      float foot = length((vec2(q.x, q.z) - vec2(x, far)) * vec2(1.0, 0.8));
      if (k == w.y && d.y < 0.0) c *= mix(0.45, 1.0, smoothstep(0.1, 0.75, foot));
      vec2 at = vec2(u.x - x, u.y - FLOOR - 0.03 * abs(sin(t * 9.0)) * smoothstep(5.3, 5.2, t)) / 1.72;
      if (abs(at.x) < 0.6 && at.y < 1.9 && abs(u.x) < WALL) { vec4 man = colleague(at * vec2(-1.0, 1.0), t); c = mix(c, man.rgb * 1.15 + 0.05, man.a); }
    }
  }
  return c;
}
vec3 film(vec2 p, float t) {
  stage(t);
  vec2 hold = vec2(0.012 * sin(stride + 0.5) + 0.006 * sin(t * 5.3), 0.016 * abs(sin(stride + 0.3)) + 0.005 * sin(t * 7.1)); // a phone in a large hand
  float jolt = on(2.7, 2.8, t) + on(5.0, 5.1, t); hold += 0.02 * jolt * sin(t * vec2(40.0, 33.0));
  p += hold; p.xy *= rot(0.025 * sin(stride + 0.9) - 0.03);
  p *= 0.96 + 0.1 * dot(p, p);
  vec3 eye = vec3(0.0, 0.3, 2.5), d = ray(p, eye, vec3(0.0, -0.27, 0.0), 1.6), l = normalize(vec3(-0.5, 0.95, 0.62));
  vec3 dc = d; dc.xz *= rot(0.2 + 0.02 * sin(t * 0.8) - 0.05 * on(2.75, 3.75, t));
  vec3 room = corridor(eye, dc, t);
  vec3 h = trek(eye, d, 4.6);
  vec3 col = room;
  if (h.x > 0.0) {
    vec3 q = eye + d * h.x, n = normalAt(q), u = toHead(q);
    float ao = open_(q, n), lit = shadow(q + n * 0.02, l, 7.0, 1.4);
    float gloss = 0.3; vec3 c = vec3(0.5), more = vec3(0.0);
    float face = h.y < 1.5 ? bare(u + 0.03 * (noise(u * vec3(60.0, 14.0, 60.0)) - 0.5)) : 0.0;
    if (h.y < 2.5) {
      vec3 s = h.y < 1.5 ? u : q + 3.0;
      float deep = hair(s), strand = noise(s * vec3(95.0, 13.0, 95.0)), lock = noise(s * vec3(38.0, 6.0, 38.0) + 2.0);
      vec3 fur = mix(vec3(0.2, 0.115, 0.07), vec3(0.4, 0.245, 0.15), smoothstep(0.25, 0.7, deep));
      fur = mix(fur, vec3(0.64, 0.45, 0.3), 0.6 * smoothstep(0.45, 0.95, strand * 0.6 + lock * 0.5) * smoothstep(0.3, 0.7, deep));
      fur *= 0.72 + 0.5 * strand;
      n = normalize(n + 0.6 * smoothstep(0.0, 0.4, dot(n, -d)) * (vec3(strand, 0.5, noise(s * vec3(95.0, 13.0, 95.0) + 31.0)) - 0.5));
      vec3 tangent = normalize(vec3(0.25 * n.x, -1.0, 0.1) - n * dot(n, vec3(0.25 * n.x, -1.0, 0.1))), hv = normalize(l - d);
      float th = dot(tangent, hv) + 0.25 * (strand - 0.5);
      more = vec3(1.0, 0.75, 0.5) * 0.12 * pow(max(1.0 - th * th, 0.0), 14.0) * lit * strand;
      more += vec3(1.0, 0.95, 0.85) * pow(1.0 - max(dot(n, -d), 0.0), 2.6) * (0.25 + 0.75 * max(n.y, 0.0)) * (0.35 + strand) * 0.3 * smoothstep(0.0, 0.25, dot(n, -d)); // the lights behind him
      vec3 skin = mix(vec3(0.66, 0.42, 0.31), vec3(0.76, 0.47, 0.36), fbm(u * 9.0));
      float ax = abs(u.x);
      skin = mix(skin, vec3(0.42, 0.24, 0.19), 0.6 * smoothstep(0.14, 0.08, length((vec2(ax, u.y) - vec2(0.112, 0.05)) * vec2(0.9, 1.0)))); // tired
      skin = mix(skin, vec3(0.86, 0.4, 0.34), 0.45 * smoothstep(0.09, 0.02, length(vec2(ax - 0.16, u.y + 0.1))));
      skin = mix(skin, vec3(0.5, 0.2, 0.17), smoothstep(gob.y + 0.028, gob.y + 0.012, abs(u.y + 0.205 - 0.035 * smoothstep(0.02, 0.16, ax) + gob.y * 0.45)) * smoothstep(gob.x + 0.03, gob.x, ax) * step(0.3, u.z) * 0.8);
      float nose = smoothstep(0.1, 0.085, length((vec2(ax, u.y) - vec2(0.0, -0.055)) * vec2(1.0, 1.5))) * step(0.36, u.z);
      skin = mix(skin, vec3(0.2, 0.1, 0.09), nose);
      skin = mix(skin, vec3(0.03, 0.01, 0.01), smoothstep(0.02, 0.012, length((vec2(ax, u.y) - vec2(0.036, -0.075)) * vec2(1.0, 1.4))) * step(0.36, u.z));
      vec3 gum = (u - vec3(0.0, -0.205 + 0.035 * smoothstep(0.02, 0.16, ax) - gob.y * 0.45, 0.0)) / vec3(gob.x, gob.y, 1.0);
      float inside = smoothstep(1.0, 0.85, length(gum.xy)) * step(0.2, u.z) * smoothstep(0.42, 0.36, u.z) * step(0.012, gob.y);
      skin = mix(skin, mix(vec3(0.1, 0.012, 0.015), vec3(0.75, 0.26, 0.25), smoothstep(-0.1, -0.8, gum.y)), inside);
      if (ax > 0.36 && u.y > -0.05 && u.y < 0.15) face = max(face, 0.8);
      c = mix(fur, skin, face); more *= 1.0 - face; gloss = mix(0.02, 0.35 + 0.45 * nose, face);
    } else if (h.y < 3.5) {
      vec3 e = u - vec3(sign(u.x) * 0.112, 0.05, 0.245); e = normalize(e);
      vec3 g = normalize(vec3(gaze.x - turn.x * 0.35 * step(abs(turn.x), 0.5), gaze.y - 0.1, 1.0)); float a = acos(clamp(dot(e, g), -1.0, 1.0));
      c = mix(vec3(0.96, 0.92, 0.86), vec3(0.85, 0.6, 0.52), smoothstep(0.75, 1.3, acos(e.z)));
      vec3 iris = mix(vec3(0.85, 0.5, 0.12), vec3(0.3, 0.13, 0.03), smoothstep(0.24, 0.47, a) + 0.25 * noise(vec2(atan(e.y - g.y, e.x - g.x) * 9.0, 1.0)));
      c = mix(c, iris, smoothstep(0.49, 0.455, a)); c = mix(c, vec3(0.012), smoothstep(0.26, 0.235, a));
      more = vec3(1.7) * smoothstep(0.13, 0.09, length(e.xy - g.xy - vec2(-0.13, 0.17))) + 0.5 * smoothstep(0.07, 0.04, length(e.xy - g.xy - vec2(0.12, -0.13)));
      gloss = 0.9; ao = 0.5 + 0.5 * ao;
    } else if (h.y < 4.5) { c = mix(vec3(0.95, 0.87, 0.68), vec3(0.4, 0.22, 0.12), smoothstep(0.09, 0.03, abs(fract(u.x * 21.0) - 0.5)) * 0.6); gloss = 0.7; more = c * (0.62 + 0.3 * smoothstep(-0.3, -0.18, u.y)); ao = 0.6 + 0.4 * ao; }
    else if (h.y < 5.5) { c = mix(vec3(0.52, 0.32, 0.24), vec3(0.62, 0.39, 0.3), noise(q * 30.0)); gloss = 0.4; }
    else if (h.y < 6.5) {
      vec3 w = q; w.x -= 0.02 * sin(stride); w.y -= 0.02 * abs(sin(stride)); w.xy *= rot(0.03 * sin(stride));
      w -= vec3(0.0, -0.29, 0.38); w.xy *= rot(0.12 * sin(stride + 0.6)); w.y += 0.2;
      c = vec3(0.95); c = mix(c, vec3(0.05, 0.5, 0.4), step(0.095, w.y));
      vec2 f = w.xy - vec2(0.0, 0.015); // his photo, from a good day
      if (max(abs(f.x), abs(f.y)) < 0.066) { c = vec3(0.62, 0.82, 0.95); float hd = length(f * vec2(1.0, 0.85) - vec2(0.0, 0.004)) - 0.04; hd = min(hd, length((f - vec2(0.0, -0.075)) * vec2(0.8, 1.0)) - 0.042); c = mix(c, vec3(0.36, 0.18, 0.08), smoothstep(0.004, 0.0, hd)); c = mix(c, vec3(0.8, 0.55, 0.42), smoothstep(0.004, 0.0, length((f - vec2(0.0, 0.0)) * vec2(1.0, 0.95)) - 0.024)); c = mix(c, vec3(0.02), smoothstep(0.003, 0.0, length(vec2(abs(f.x) - 0.01, f.y - 0.006)) - 0.004)); }
      c = mix(c, vec3(0.12), step(abs(w.y + 0.077), 0.011) * step(abs(w.x), 0.08)); c = mix(c, vec3(0.6), step(abs(w.y + 0.112), 0.006) * step(abs(w.x), 0.055));
      gloss = 0.75;
    } else if (h.y < 7.5) { c = vec3(0.04, 0.5, 0.4); gloss = 0.3; }
    else if (h.y < 8.5) {
      vec3 o = q - O;
      vec3 cup = mix(vec3(0.95), vec3(0.05, 0.55, 0.42), smoothstep(0.045, 0.04, length(o.xy - vec2(-0.03, 0.0))) * step(0.0, o.z));
      if (o.y > 0.06 && length(o.xz) < 0.098) cup = vec3(0.2, 0.09, 0.04);
      vec3 plan = vec3(0.98); float row = floor((o.y + 0.15) / 0.05), f = fract((o.y + 0.15) / 0.05); // bars that go to the right, as on all of them
      float from = -0.19 + 0.045 * (5.0 - row) , len = 0.1 + 0.08 * hash(row + 3.0);
      vec3 ink = row < 1.0 ? vec3(0.95, 0.4, 0.35) : row < 2.0 ? vec3(0.98, 0.72, 0.2) : row < 3.0 ? vec3(0.2, 0.7, 0.5) : row < 4.0 ? vec3(0.3, 0.55, 0.95) : vec3(0.65, 0.4, 0.9);
      if (row > 4.5) { from = -0.19; len = 0.22; ink = vec3(0.1); f = 0.5 + (f - 0.5) * 1.5; }
      plan = mix(plan, ink, step(abs(f - 0.5), 0.3) * step(from, o.x) * step(o.x, from + len));
      c = mix(cup, plan, sheet); gloss = mix(0.8, 0.1, sheet); more = vec3(0.12) * sheet;
    } else { c = mix(vec3(0.98), vec3(0.3, 0.55, 0.95), step(abs(u.y + 0.335 + (u.x + 0.13) * 0.7), 0.01)); gloss = 0.1; }
    vec3 key = vec3(1.2, 1.17, 1.08), fill = mix(vec3(0.36, 0.47, 0.38), vec3(0.72, 0.77, 0.8), 0.5 + 0.5 * n.y);
    col = shade(c, n, d, l, lit, ao, gloss, key, fill) + more * (0.4 + 0.6 * ao);
  } else if (h.z < 0.05) { // loose hair over the lights
    vec3 s = eye + d * h.y; if (length(s - H) < 0.8) s = toHead(s); 
    float wisp = noise(s * vec3(80.0, 26.0, 80.0)), a = smoothstep(0.05, 0.0, h.z + 0.045 * (1.0 - wisp));
    col = mix(col, mix(vec3(0.3, 0.16, 0.08), vec3(1.05, 0.8, 0.55), 0.55), 0.85 * a);
  }
  // What falls when paper is eaten.
  float chew = smoothstep(7.0, 7.05, t) * smoothstep(8.9, 8.7, t);
  if (chew > 0.0) for (int i = 0; i < 7; i++) {
    float f = float(i), w = fract((t - 7.0) * 1.5 + hash(f) ), k = floor((t - 7.0) * 1.5 + hash(f));
    vec2 o = p - vec2(0.0, 0.17) - vec2((hash(f + k * 7.0) - 0.35) * 0.55 * w, 0.22 * w - 0.75 * w * w); o *= rot(w * 9.0 + f);
    float s = 0.007 + 0.007 * hash(f + 2.0);
    col = mix(col, hash(f + 5.0) > 0.6 ? vec3(0.35, 0.6, 1.0) : vec3(1.1), chew * step(0.0, (t - 7.0) * 1.5 + hash(f)) * smoothstep(0.004, 0.0, max(abs(o.x) - s, abs(o.y) - s * 0.7)) * smoothstep(1.0, 0.8, w));
  }
  return col * 1.02;
}`,
};
