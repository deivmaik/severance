// Two videos in one, because one is not enough to stay awake. Above: somebody and an agent. Below: a ball that has to go on.
export default {
  id: 'split-story',
  user: 'storytime.autoplay.ai',
  caption: 'Part 1 of 212 😳 watch until the end (there is no end)',
  sound: 'Original audio · calm voice, fast ball',
  likes: '912K',
  comments: [
    ['always_allow_andy', 'you guys read them?'],
    ['ball.enjoyer', 'I did not read a word. did the ball make it'],
    ['agent_smithereens', 'May I reply to this comment?'],
    ['real_reader_12', 'As a reader I finished this story with my eyes'],
    ['the_same_file', 'hi. it was me'],
    ['knees.weekly', 'since when does the ball have legs'],
  ],
  seconds: 10,
  words: [[0.2, 1.25, 'My agent asked for'], [1.25, 2.6, 'permission 41 times.'], [2.7, 4.6, 'I said yes 41 times.'], [4.8, 6.8, 'It was the same file.'], [7.3, 9.6, 'Am I the problem?']],
  glsl: /* glsl */`
#define CUT 0.12
float show = 0.0; // what map() shows: 0 the ball and its road, 1 the agent, 2 only its hands
// ---------------------------------------------------------------- the lower video
const float V = 7.0, P = 17.5, C = 1.5909, R = 0.5; // speed, from gap to gap, from coin to coin, the ball
float laneAt(float w) { float a = w * 2.0 * PI / 70.0; return 0.52 * sin(a * 4.0) + 0.14 * sin(a * 7.0 + 1.0); }
float hop(float w) { float x = mod(w, P) - P * 0.5, a = 1.0 - pow(x / 2.75, 2.0), b = 1.0 - pow((x - 3.45) / 0.7, 2.0); return 1.55 * max(a, 0.0) + 0.17 * max(b, 0.0); }
float W, bx, by, roll, legs, squash, bend, neon, hoop;
vec3 fA, fB, ice;
vec2 road(vec3 p) {
  p.y += 0.006 * p.z * p.z * step(0.0, p.z); p.x -= bend * p.z * p.z;
  float w = p.z + W, g = abs(mod(w, P) - P * 0.5) - 1.55; // more than 0: there is a road here
  float side = abs(p.x) - 1.12;
  vec3 q = vec3(max(side, 0.0), max(abs(p.y + 0.09) - 0.09, 0.0), max(-g, 0.0));
  vec2 d = vec2(length(q) - 0.02, 1.0);
  neon = length(vec3(side - 0.03, p.y - 0.02, max(-g, 0.0))) - 0.045;
  d = near(d, vec2(neon, 2.0));
  float z = mod(w, P) - P * 0.5;
  hoop = length(vec2(length(p.xy - vec2(laneAt(W - p.z + z) * 0.0, 1.85)) - 1.75, z)) - 0.07;
  d = near(d, vec2(hoop, 3.0));
  float i = floor(w / C), at = (i + 0.5) * C;
  vec3 c = vec3(p.x - laneAt(at), p.y - 0.06 - R - hop(at), w - at);
  if (at - W > 0.25) { c.xz *= rot(T * 5.0 + i); d = near(d, vec2(cylinder(c.xzy, 0.27, 0.05, 0.03), 4.0)); } else d.x = min(d.x, 0.8);
  float cell = floor(w / 8.75), sgn = mod(cell, 2.0) * 2.0 - 1.0; // things that fly beside the road. Nobody asked for them
  vec3 o = vec3(p.x - sgn * (3.1 + 0.5 * sin(cell * 2.3)), p.y - 0.7 - 0.7 * sin(cell * 1.7), mod(w, 8.75) - 4.375);
  float ofar = length(o) - 1.15;
  if (ofar > 0.4) d.x = min(d.x, ofar); else { o.yz *= rot(1.1 + 0.25 * sin(T * 1.9 + cell)); o.xy *= rot(0.4 * sgn); d = near(d, vec2(torus(o, 0.62, 0.33), 8.0)); ice = o; }
  float bank = mod(floor(w / 7.0), 10.0) + (p.x < 0.0 ? 0.0 : 20.0), hh = hash(bank + 0.7); // and real clouds, of cotton
  vec3 u = vec3(abs(p.x) - 4.7 - 1.8 * hh, p.y + 2.7 - 1.3 * hash(bank + 4.2), mod(w, 7.0) - 3.5);
  float cotton = length(u) - 3.2;
  if (cotton < 0.5) cotton = melt(melt(sphere(u, 1.75), sphere(u - vec3(0.5, -0.4, 1.7), 1.15), 0.7), melt(sphere(u - vec3(-1.4, -0.5, -0.9), 1.1), sphere(u - vec3(-1.3, -0.7, 0.9), 0.9), 0.6), 0.6); else cotton -= 0.3;
  d = near(d, vec2(cotton, 9.0));
  vec3 b = p - vec3(bx, by, 0.0);
  float far = length(b) - 1.6;
  if (far > 0.3) return near(d, vec2(far, 0.0));
  float s = squash; d = near(d, vec2(ellipsoid(b, vec3(R * (1.0 - 0.5 * s), R * (1.0 + s), R * (1.0 - 0.5 * s))), 5.0));
  if (legs > 0.02) for (int k = 0; k < 2; k++) {
    vec3 f = k == 0 ? fA : fB, h = vec3(bx + (k == 0 ? -0.2 : 0.2), by - R * 0.84, 0.0), n = (h + f) * 0.5 + vec3(0, 0.04, 0.2 * legs);
    d = near(d, vec2(melt(limb(p, h, n, 0.115, 0.085), limb(p, n, f, 0.09, 0.06), 0.03), 6.0));
    vec3 e = p - f - vec3(0, -0.02, 0.07); e.yz *= rot(-0.9 * (f.y - 0.12));
    d = near(d, vec2(ellipsoid(e, vec3(0.12, 0.105, 0.23)), 7.0));
  }
  return d;
}
/** Clouds that come back after a while, so that the end fits the start. */
float puff(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.y, n), b = mod(i.y + 1.0, n); return mix(mix(hash(vec2(i.x, a)), hash(vec2(i.x + 1.0, a)), f.x), mix(hash(vec2(i.x, b)), hash(vec2(i.x + 1.0, b)), f.x), f.y); }
float clouds(vec2 p) { return 0.5 * puff(p, 14.0) + 0.27 * puff(p * 2.0 + vec2(7.0, 0), 28.0) + 0.14 * puff(p * 4.0 + vec2(3.0, 0), 56.0) + 0.07 * puff(p * 8.0, 112.0); }
vec3 sky(vec3 d) {
  float y = d.y;
  vec3 c = mix(vec3(1.0, 0.36, 0.3), vec3(0.2, 0.12, 0.58), smoothstep(-0.02, 0.24, y));
  float sun = dot(d, normalize(vec3(-0.25, 0.1, 1.0)));
  c += vec3(1.0, 0.5, 0.16) * (0.9 * smoothstep(0.9965, 0.998, sun) + 0.3 * pow(max(sun, 0.0), 60.0));
  if (y > 0.0) return c;
  vec2 q = d.xz * (-3.6 / min(y, -0.004)); float far = length(q);
  q = vec2(q.x, q.y + W * 0.5) * 0.2 * vec2(1.0, 2.0);  // 35 units on, times 0.4: 14 cells
  float a = clouds(q), b = clouds(q + vec2(-0.22, 0.2));
  vec3 deep = mix(vec3(0.03, 0.07, 0.36), vec3(0.16, 0.05, 0.4), 0.5 + 0.5 * d.x);
  vec3 cloud = mix(vec3(0.3, 0.12, 0.5), vec3(0.98, 0.5, 0.5), clamp(0.5 + 4.2 * (a - b), 0.0, 1.0));
  return mix(mix(deep, cloud, smoothstep(0.36, 0.56, a)), c, 1.0 - exp(-0.022 * far));
}
vec3 ballColor(vec3 u, out float gloss) {
  u.yz *= rot(-roll); gloss = 0.9;
  float a = atan(u.x, u.y * 0.0 + length(u.yz)) , s = atan(u.z, u.y);
  vec3 c = mix(vec3(1.0, 0.2, 0.28), vec3(1.0, 0.86, 0.72), step(0.5, fract(s * 3.0 / PI + 0.25)));
  c = mix(c, vec3(0.2, 0.55, 1.0), step(0.62, abs(u.x) / R));
  if (u.z < 0.0) { // the face
    vec2 f = u.xy / R - vec2(0.0, 0.2), e = vec2(abs(f.x) - 0.24, f.y - 0.1);
    c = mix(c, vec3(1.0, 0.74, 0.2), smoothstep(0.66, 0.63, length(f)));
    float eye = length(e / vec2(1.0, 1.25)) - 0.17;
    c = mix(c, vec3(1.0), smoothstep(0.015, -0.015, eye));
    c = mix(c, vec3(0.02), smoothstep(0.015, -0.015, length(e - vec2(-0.02 * sign(f.x), 0.0)) - 0.095));
    c = mix(c, vec3(1.5), smoothstep(0.012, -0.012, length(e - vec2(0.03, 0.045)) - 0.034));
    float m = max(length(f - vec2(0.0, -0.12)) - 0.3, f.y + 0.2);
    c = mix(c, vec3(0.35, 0.02, 0.05), smoothstep(0.015, -0.015, m));
    c = mix(c, vec3(1.0), smoothstep(0.015, -0.015, max(m, -f.y - 0.27)));
  }
  return c;
}
vec3 runner(vec2 p, float t) {
  W = V * t; bend = 0.006 * sin(t * 2.0 * PI / 5.0);
  bx = laneAt(W); float up = hop(W), x = mod(W, P) - P * 0.5;
  legs = smoothstep(6.8, 7.1, t) * smoothstep(9.5, 9.25, t);
  float turn = 2.0 * PI * R / V; // it stops rolling when its face is at the back, and goes on from there
  roll = t < 15.0 * turn ? W / R : t > 10.0 - turn ? (t - 10.0) * V / R : 0.12 * sin(t * 9.0);
  squash = 0.16 * smoothstep(-2.9, -2.4, x) * smoothstep(0.0, -1.6, x) - 0.24 * exp(-22.0 * pow(x - 2.8, 2.0)) - 0.16 * exp(-26.0 * pow(x + 3.05, 2.0));
  float step_ = t * 2.0 * PI * 3.0, air = min(up * 2.0, 1.0);
  by = 0.02 + R * (1.0 + squash) + up + legs * (0.6 - 0.22 * air + 0.06 * abs(sin(step_)) * (1.0 - air));
  float ground = 0.12 + up * 0.92;
  fA = vec3(bx - 0.2, mix(by - R * 0.8, ground + 0.34 * max(sin(step_), 0.0) * (1.0 - air), legs), mix(0.46 * cos(step_), 0.5, air) * legs);
  fB = vec3(bx + 0.2, mix(by - R * 0.8, ground + 0.34 * max(-sin(step_), 0.0) * (1.0 - air) + 0.3 * air, legs), mix(-0.46 * cos(step_), -0.55, air) * legs);
  vec3 eye = vec3(bx * 0.35, 1.9 + 0.55 * up + 0.2 * legs, -4.7), at = vec3(bx * 0.4, 0.95 + 0.62 * up + 0.3 * legs, 3.0);
  vec3 d = ray(p - vec2(0.0, -0.035), eye, at, 1.06);
  d.xy *= rot(-0.05 * cos(t * 2.0 * PI / 5.0));
  vec3 back = sky(d), l = normalize(vec3(-0.5, 0.9, -0.25)), c = back;
  float s = 0.6, id = 0.0, gn = 0.0, gh = 0.0;
  for (int i = 0; i < 64; i++) {
    vec2 h = road(eye + d * s);
    gn += 0.0016 / (0.003 + neon * neon) * min(h.x, 0.2); gh += 0.0022 / (0.005 + hoop * hoop) * min(h.x, 0.2);
    if (h.x < 0.001 * s) { id = h.y; break; }
    s += h.x * 0.92; if (s > 46.0) break;
  }
  vec3 cyan = vec3(0.1, 0.85, 1.0), pink = vec3(1.0, 0.07, 0.5);
  if (id > 0.5) {
    vec3 q = eye + d * s;
    if (id > 8.5) { // cotton
      vec3 n = normalAt(q); n = normalize(n + 0.5 * (vec3(noise(vec3(q.xy, q.z + W) * 2.2), noise(vec3(q.xy, q.z + W) * 2.2 + 9.0), noise(vec3(q.xy, q.z + W) * 2.2 + 21.0)) - 0.5));
      float w = max(dot(n, l) * 0.6 + 0.4, 0.0);
      c = mix(vec3(0.26, 0.12, 0.5), vec3(1.05, 0.62, 0.58), w * w + 0.08) + vec3(0.9, 0.35, 0.3) * 0.5 * pow(1.0 - max(dot(n, -d), 0.0), 2.5);
      c = mix(c, back, smoothstep(14.0, 40.0, s));
    } else if (id > 1.5 && id < 2.5) c = cyan * 1.25 + 0.12;
    else if (id > 2.5 && id < 3.5) c = pink * 1.25 + 0.05;
    else {
      vec3 n = normalAt(q);
      if (id < 1.5) {
        float w = q.z + W, x1 = q.x - bend * q.z * q.z, soft = 0.02 + 0.006 * s;
        c = mix(vec3(0.025, 0.018, 0.1), vec3(0.075, 0.03, 0.2), step(0.5, fract(w / 3.5)));
        float v = abs(fract((w - abs(x1) * 0.9) / 3.5) - 0.5) - 0.07;
        c = mix(c, vec3(0.2, 0.3, 1.1), smoothstep(soft, -soft, max(v, abs(x1) - 0.62)) * exp(-0.05 * s));
        c += cyan * 0.5 * exp(-6.0 * abs(abs(x1) - 1.1));
        c *= 1.0 - 0.75 * exp(-3.2 * dot(q.xz - vec2(bx, 0.0), q.xz - vec2(bx, 0.0))) * exp(-0.9 * up);
        vec3 r = reflect(d, n), o = q - vec3(bx, by, 0.0);
        float bb = dot(o, r), dd = bb * bb - dot(o, o) + R * R, fr = 0.12 + 0.6 * pow(1.0 - max(-dot(d, n), 0.0), 3.0);
        vec3 seen = mix(vec3(1.0, 0.36, 0.3), vec3(0.2, 0.12, 0.58), smoothstep(0.0, 0.5, r.y));
        if (dd > 0.0 && bb < 0.0 && n.y > 0.5) { float gg; seen = ballColor(o + r * (-bb - sqrt(dd)), gg) * 0.9; fr = max(fr, 0.35); }
        c = mix(c, seen, fr * step(0.5, n.y));
        c = mix(c, back, smoothstep(22.0, 46.0, s));
      } else {
        float gloss = 0.8; vec3 u = q - vec3(bx, by, 0.0), m;
        if (id < 4.5) { float at_ = (floor((q.z + W) / C) + 0.5) * C; float rr = length(vec3(q.x - laneAt(at_) - bend * q.z * q.z, q.y + 0.006 * q.z * q.z - 0.06 - R - hop(at_), q.z + W - at_)); m = mix(vec3(1.0, 0.55, 0.04), vec3(0.75, 0.3, 0.02), smoothstep(0.03, 0.0, abs(rr - 0.18))); }
        else if (id < 5.5) m = ballColor(u, gloss);
        else if (id > 7.5) { road(q); vec3 v = ice; float edge = v.y + 0.05 * sin(atan(v.x, v.z) * 7.0); m = mix(vec3(0.85, 0.5, 0.2), vec3(1.0, 0.32, 0.6), smoothstep(-0.02, 0.02, edge)); vec2 sp = vec2(atan(v.x, v.z) * 6.0, length(v.xz) * 9.0); vec2 sc = floor(sp), sf = fract(sp) - 0.5; sf *= rot(hash(sc) * 6.0); m = mix(m, 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + 6.3 * hash(sc + 3.0)), step(0.1, edge) * smoothstep(0.03, -0.03, max(abs(sf.x) - 0.09, abs(sf.y) - 0.3))); gloss = 0.7; }
        else if (id < 6.5) { m = vec3(0.95, 0.6, 0.45); gloss = 0.3; }
        else { m = mix(vec3(0.95), vec3(0.15, 0.75, 0.45), step(0.05, q.y - (u.x < 0.0 ? fA.y : fB.y))); gloss = 0.4; }
        c = shade(m, n, d, l, 1.0, 1.0, gloss, vec3(1.15, 0.95, 0.8), vec3(0.42, 0.3, 0.62));
        c = mix(c, back, smoothstep(26.0, 46.0, s));
        c += m * vec3(0.3, 0.3, 0.5) * (0.5 - 0.5 * n.y) + (id < 4.5 ? vec3(0.3, 0.14, 0.0) : vec3(0.0));
        if (id > 4.5) c += cyan * 0.35 * pow(max(-n.y, 0.0), 2.0) + pink * 0.6 * exp(-0.5 * x * x) * pow(1.0 - max(dot(n, -d), 0.0), 2.0);
      }
    }
  }
  c += cyan * min(gn, 1.0) * 0.32 + pink * min(gh, 1.0) * 0.26;
  // a coin is gone: a flash and a few sparks
  float since = mod(W - 0.5 * C, C) / V;
  vec3 f = normalize(at - eye), r = normalize(cross(f, vec3(0, 1, 0))), k = vec3(bx, by, 0.0) - eye;
  vec2 b = p - vec2(0.0, -0.035) - vec2(dot(k, r), dot(k, cross(r, f))) / dot(k, f) * 1.06;
  float ang = atan(b.y, b.x) * 9.0 / (2.0 * PI) + floor((W - 0.5 * C) / C) * 0.37, len = length(b), far = 0.15 + 1.1 * since;
  float spark = smoothstep(0.012, 0.0, abs(fract(ang) - 0.5) * len * 0.7) * smoothstep(0.045, 0.0, abs(len - far)) * exp(-13.0 * since);
  return c + vec3(1.0, 0.8, 0.3) * (1.8 * spark + 0.16 * exp(-26.0 * since) * exp(-60.0 * len * len));
}
// ---------------------------------------------------------------- the upper video
float botY, botTilt, ask, glad, sad, lid; vec2 look;
vec2 bot(vec3 p) {
  vec3 h = vec3(abs(p.x) - 0.31, p.y - 0.585, p.z - 0.05); // the hands hold the card. One has more fingers
  float n = p.x < 0.0 ? 1.0 : 2.0; h.x += 0.018 * (n - 1.0);
  h.x -= 0.043 * (clamp(floor(h.x / 0.043 + 0.5), -1.0, n));
  vec2 d = vec2(capsule(h, vec3(0, 0.025, -0.05), vec3(0, -0.055, 0.0), 0.022), 1.0);
  if (show > 1.5) return d;
  p -= vec3(0.0, 0.748 + botY, -0.2); p.y += 0.12; p.xy *= rot(botTilt); p.y -= 0.12;
  float head = box(p, vec3(0.215, 0.155, 0.15), 0.12);
  vec3 a = vec3(abs(p.x), p.yz);
  float plate = box(p - vec3(0, -0.005, 0.1), vec3(0.17, 0.115, 0.07), 0.06);
  head = carve(head, box(p - vec3(0, -0.005, 0.16), vec3(0.172, 0.117, 0.03), 0.03), 0.015);
  d = near(d, vec2(head, 1.0));
  d = near(d, vec2(plate, 2.0));
  d = near(d, vec2(ellipsoid(a - vec3(0.078, 0.022, 0.165), vec3(0.056, 0.062, 0.03)), 3.0));
  d = near(d, vec2(cylinder((a - vec3(0.222, 0.0, 0.0)).yxz, 0.05, 0.022, 0.012), 4.0));
  d = near(d, vec2(capsule(p, vec3(0, 0.14, 0), vec3(0.02 * sin(T * 9.0), 0.205, 0), 0.009), 5.0));
  d = near(d, vec2(sphere(p - vec3(0.02 * sin(T * 9.0), 0.215, 0), 0.03), 4.0));
  vec3 e = a - vec3(0.078, 0.108 + 0.012 * ask, 0.172); e.xy *= rot(0.42 * sad - 0.12 * glad);
  return near(d, vec2(box(e, vec3(0.04, 0.0095, 0.012), 0.009), 5.0));
}
vec2 map(vec3 p) { return show < 0.5 ? road(p) : bot(p); }
float flat_(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float line(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
void ink(inout vec3 c, vec3 k, float d) { c = mix(c, k, smoothstep(0.0024, -0.0024, d)); }
/** A digit, about 1 wide and 2 high. */
float digit(vec2 p, int n) {
  int on = n == 0 ? 119 : n == 1 ? 36 : n == 2 ? 93 : n == 3 ? 109 : n == 4 ? 46 : n == 5 ? 107 : n == 6 ? 123 : n == 7 ? 37 : n == 8 ? 127 : 111;
  float d = 9.0; vec2 a = vec2(-0.5, 1.0), b = vec2(0.5, 1.0), e = vec2(-0.5, 0.0), f = vec2(0.5, 0.0), g = vec2(-0.5, -1.0), h = vec2(0.5, -1.0);
  if ((on & 1) > 0) d = min(d, line(p, a, b)); if ((on & 2) > 0) d = min(d, line(p, a, e)); if ((on & 4) > 0) d = min(d, line(p, b, f)); if ((on & 8) > 0) d = min(d, line(p, e, f));
  if ((on & 16) > 0) d = min(d, line(p, e, g)); if ((on & 32) > 0) d = min(d, line(p, f, h)); if ((on & 64) > 0) d = min(d, line(p, g, h));
  return d - 0.2;
}
void badge(inout vec3 c, vec2 p, vec3 k, float n, float pop) {
  p /= pop; if (length(p) > 0.2) return;
  float d = flat_(p, vec2(0.105, 0.078), 0.078);
  c *= 1.0 - 0.4 * smoothstep(0.05, -0.02, flat_(p + vec2(-0.004, 0.018), vec2(0.105, 0.078), 0.078));
  ink(c, vec3(1.0), d); ink(c, k * (1.0 + 0.9 * p.y / 0.078 * 0.3), d + 0.011);
  float s = 0.036; int i = int(n + 0.5), tens = i / 10;
  float w = tens > 0 ? digit((p - vec2(-0.037, 0.0)) / s, tens) : 9.0;
  ink(c, vec3(1.0), min(w, digit((p - vec2(tens > 0 ? 0.037 : 0.0, 0.0)) / s, i - tens * 10)) * s);
}
/** The file. It knows. */
void file(inout vec3 c, vec2 p, float s, float awake) {
  p /= s; if (abs(p.x) > 1.4 || abs(p.y) > 1.6) return;
  float d = max(flat_(p, vec2(0.76, 1.0), 0.16), (p.x + p.y - 1.28) * 0.7071);
  c *= 1.0 - 0.35 * smoothstep(0.35, -0.1, d + 0.12 * p.y + 0.05);
  ink(c, mix(vec3(0.26, 0.08, 0.72), vec3(0.45, 0.2, 0.95), 0.5 + 0.5 * p.y), d * s);
  ink(c, vec3(0.86, 0.76, 1.0), max(max(-(p.x + p.y - 1.28) * 0.7071 - 0.36, d), flat_(p - vec2(0.6, 0.84), vec2(0.34, 0.34), 0.06)) * s);
  vec2 e = vec2(abs(p.x) - 0.27, p.y - 0.12);
  if (awake < 0.5) ink(c, vec3(0.14, 0.05, 0.34), (line(e, vec2(-0.15, 0.0), vec2(0.15, 0.0)) - 0.035) * s);
  else { ink(c, vec3(1.0), (length(e) - 0.2) * s); ink(c, vec3(0.05, 0.02, 0.12), (length(e - vec2(0.04 * sign(p.x), 0.04)) - 0.11) * s); ink(c, vec3(1.0), (length(e - vec2(0.04 * sign(p.x) + 0.03, 0.085)) - 0.04) * s); }
  ink(c, vec3(0.14, 0.05, 0.34), (abs(length(p - vec2(0.0, -0.12)) - 0.26) - 0.045 + 9.0 * step(-0.24, p.y)) * s);
}
void popup(inout vec3 c, vec2 p, float turn, float s, float press) {
  p *= rot(turn); p /= max(s, 0.01);
  float d = flat_(p, vec2(0.335, 0.175), 0.045);
  if (d > 0.12) return;
  c *= 1.0 - 0.38 * smoothstep(0.09, -0.03, flat_(p + vec2(-0.006, 0.03), vec2(0.335, 0.175), 0.045));
  ink(c, vec3(0.5, 0.52, 0.64), d); ink(c, mix(vec3(1.0, 1.0, 1.05), vec3(1.25), 0.5 + p.y * 3.0), d + 0.005);
  file(c, p - vec2(-0.235, 0.062), 0.068, 1.0);
  ink(c, vec3(0.16, 0.17, 0.24), flat_(p - vec2(0.05, 0.105), vec2(0.17, 0.017), 0.017));
  ink(c, vec3(0.55, 0.57, 0.66), flat_(p - vec2(0.075, 0.052), vec2(0.195, 0.012), 0.012));
  ink(c, vec3(0.55, 0.57, 0.66), flat_(p - vec2(0.01, 0.014), vec2(0.13, 0.012), 0.012));
  vec2 a = p - vec2(-0.155, -0.092), b = (p - vec2(0.155, -0.092)) / (1.0 - 0.1 * press);
  ink(c, vec3(0.68, 0.7, 0.78), flat_(a, vec2(0.14, 0.05), 0.05));
  ink(c, vec3(0.25, 0.26, 0.33), line(vec2(abs(a.x), abs(a.y)), vec2(0.0), vec2(0.019)) - 0.007);
  ink(c, mix(vec3(0.02, 0.56, 0.2), vec3(0.01, 0.3, 0.1), press) * (1.0 + 2.0 * b.y), flat_(b, vec2(0.14, 0.05), 0.05));
  ink(c, vec3(1.0), min(line(b, vec2(-0.028, -0.002), vec2(-0.008, -0.022)), line(b, vec2(-0.008, -0.022), vec2(0.03, 0.022))) - 0.008);
}
void arrow(inout vec3 c, vec2 p, float s) {
  p /= s; if (length(p) > 0.3) return;
  vec2 q = p; float d = max(max(-q.x, dot(q, vec2(0.7071, 0.7071))), dot(q - vec2(0.0, -0.148), vec2(0.38, -0.925)));
  d = min(d, line(p, vec2(0.04, -0.09), vec2(0.082, -0.185)) - 0.0165);
  c *= 1.0 - 0.3 * smoothstep(0.05, 0.0, d + 0.4 * p.y + 0.05) * step(d, 0.05);
  ink(c, vec3(1.0), d - 0.014); ink(c, vec3(0.05, 0.05, 0.09), d);
}
float back_(float x) { x = clamp(x, 0.0, 1.0) - 1.0; return 1.0 + 2.9 * x * x * x + 1.9 * x * x; }
vec3 seat(float n) { return vec3(0.26 * (hash(n * 3.1 + 1.0) - 0.5), 0.02 + 0.13 * (hash(n * 5.7 + 2.0) - 0.5), 0.36 * (hash(n * 1.7 + 3.0) - 0.5)); }
vec2 yes(vec3 s) { return vec2(0.0, 0.36) + s.xy + vec2(0.215, -0.112) * transpose(rot(s.z)) ; }
vec3 story(vec2 p, float t) {
  // what happens when
  float on = clamp((t - 0.1) * 8.0, 0.0, 20.999), off = (t - 2.65) * 10.6, last = clamp((t - 7.35) * 2.2, 0.0, 1.0), bye = clamp((t - 9.3) * 4.0, 0.0, 1.0);
  float beat = t < 2.6 ? fract(on) * step(0.1, t) : 1.0;
  ask = t < 2.6 ? exp(-3.0 * beat) : exp(-3.0 * max(t - 7.5, 0.0)) * step(7.5, t) + exp(-5.0 * max(t - 8.3, 0.0)) * step(8.3, t);
  glad = smoothstep(2.6, 2.8, t) * smoothstep(6.6, 6.3, t) + smoothstep(9.3, 9.4, t); sad = smoothstep(0.0, 0.2, t) * smoothstep(2.8, 2.6, t) + smoothstep(6.8, 7.2, t) * smoothstep(9.4, 9.3, t);
  botY = (t < 2.6 ? 0.03 * sin(PI * min(beat * 1.6, 1.0)) : 0.0) + 0.02 * abs(sin((t - 2.6) * PI * 5.3)) * smoothstep(2.6, 2.8, t) * smoothstep(4.6, 4.4, t)
    - 0.42 * smoothstep(6.55, 6.8, t) * (1.0 - 0.72 * smoothstep(7.1, 7.6, t) - 0.28 * back_((t - 9.3) * 3.5)) + 0.06 * sin(PI * clamp((t - 9.3) * 2.2, 0.0, 1.0));
  botTilt = 0.1 * sin(t * 2.2) + (t < 2.6 ? 0.1 * (hash(floor(on)) - 0.5) : 0.0);
  lid = step(fract(t * 0.61 + 0.2), 0.06);
  // the wall: colors out of focus
  vec2 m = vec2(sin(t * PI * 0.2), cos(t * PI * 0.2));
  vec3 c = mix(vec3(0.14, 0.3, 0.88), vec3(0.42, 0.18, 0.78), smoothstep(0.1, 1.0, p.y + 0.35 * p.x + 0.1 * m.x));
  c = mix(c, vec3(1.0, 0.4, 0.45), 0.85 * exp(-5.0 * dot(p - vec2(0.42, 0.85) - 0.1 * m, p - vec2(0.42, 0.85) - 0.1 * m)));
  c = mix(c, vec3(0.1, 0.72, 0.74), 0.75 * exp(-6.0 * dot(p - vec2(-0.45, 0.35) + 0.1 * m.yx, p - vec2(-0.45, 0.35) + 0.1 * m.yx)));
  // the mouse goes from yes to yes
  vec2 mouse; float press = 0.0, click = 0.0, g = clamp(off, 0.0, 20.999), nn = 20.0 - floor(g), fr = fract(g);
  if (t < 2.6) mouse = mix(vec2(0.45, 0.32), yes(seat(max(floor(on) - 1.0, 0.0))) + vec2(0.05, -0.04), smoothstep(0.2, 1.0, t)) + 0.012 * vec2(sin(t * 31.0), cos(t * 27.0));
  else if (off < 21.0) { mouse = mix(yes(seat(nn + 1.0)), yes(seat(nn)), smoothstep(0.0, 0.3, fr)); press = smoothstep(0.25, 0.4, fr) * smoothstep(0.75, 0.55, fr); }
  else { mouse = mix(yes(seat(0.0)), vec2(0.44, 0.33), smoothstep(4.6, 5.0, t)); mouse = mix(mouse, vec2(0.215, 0.25) + 0.006 * vec2(sin(t * 47.0), cos(t * 39.0)) * smoothstep(9.1, 8.9, t), smoothstep(7.9, 8.6, t)); press = smoothstep(9.15, 9.2, t) * smoothstep(9.4, 9.3, t); }
  look = clamp((mouse - vec2(0.0, 0.8)) * vec2(1.2, 0.6), -0.6, 0.6); if (t > 6.9 && t < 9.2) look = vec2(0.0, 0.05); if (t > 4.7 && t < 6.5) look = vec2(0.35 * sin(t * 4.0), -0.5);
  vec2 q = p - vec2(0.0, 0.375);
  float card = flat_(q, vec2(0.475, 0.215), 0.04);
  // the agent looks over the card
  vec3 eye = vec3(0.0, 0.6, 4.0), d = normalize(vec3(p, 0.0) - eye), l = normalize(vec3(-0.5, 0.8, 0.75));
  vec2 h = vec2(-1.0);
  bool holds = p.y > 0.49 && p.y < 0.66 && abs(abs(p.x) - 0.33) < 0.14;
  show = card < 0.0 ? 2.0 : 1.0;
  if (card > 0.0 && abs(p.x) < 0.31 && p.y > 0.55 || holds) { h = march(eye + d * 3.3, d, 1.1); if (h.x > 0.0) h.x += 3.3; }
  vec3 b = vec3(0); float seen = 0.0;
  if (h.x > 0.0) {
    seen = 1.0;
    vec3 w = eye + d * h.x, n = normalAt(w), k = vec3(1.0, 0.72, 0.12); float gloss = 0.75, ao = open_(w, n), lit = show > 1.5 ? 1.0 : shadow(w + n * 0.01, l, 8.0, 0.6);
    if (h.y > 4.5) k = vec3(0.16, 0.12, 0.2);
    else if (h.y > 3.5) k = vec3(0.98, 0.32, 0.3);
    else if (h.y > 1.5) {
      { vec3 u = w - vec3(0.0, 0.748 + botY, -0.2); u.y += 0.12; u.xy *= rot(botTilt); u.y -= 0.12;
      k = vec3(1.0, 0.93, 0.82);
      k = mix(k, vec3(1.0, 0.55, 0.5), 0.6 * exp(-900.0 * dot(vec2(abs(u.x) - 0.128, u.y + 0.045), vec2(abs(u.x) - 0.128, u.y + 0.045))));
      
      }
      if (h.y < 2.5) { vec3 u = w - vec3(0.0, 0.748 + botY, -0.2); u.y += 0.12; u.xy *= rot(botTilt); u.y -= 0.12; float mo = 0.007 + 0.03 * ask + 0.045 * glad; vec2 v = (u.xy - vec2(0.0, -0.07 + 0.025 * glad)) / vec2(0.03 + 0.03 * glad, mo); float in_ = (max(length(v) - 1.0, v.y - mix(1.0, 0.1, glad))) * mo; if (u.z > 0.0) { k = mix(k, mix(vec3(0.95, 0.24, 0.28), vec3(0.24, 0.015, 0.04), smoothstep(-0.62, -0.5, v.y)), smoothstep(0.002, -0.002, in_)); if (in_ < 0.0) gloss = 0.3; } }
      else {
        vec3 u = w - vec3(0.0, 0.748 + botY, -0.2); u.y += 0.12; u.xy *= rot(botTilt); u.y -= 0.12;
        vec2 e = vec2(u.x - sign(u.x) * 0.078, u.y - 0.022), o = e - look * vec2(0.03, 0.036);
        gloss = 0.95; k = vec3(1.0);
        float big = 0.034 + 0.008 * sad;
        k = mix(k, vec3(0.02, 0.015, 0.04), smoothstep(0.002, -0.002, length(o) - big));
        k = mix(k, vec3(1.7), smoothstep(0.002, -0.002, min(length(o - vec2(0.012, 0.014)) - 0.0115, length(o - vec2(-0.012, -0.014)) - 0.0055 * (1.0 + sad))));
        if (lid > 0.5) { k = mix(vec3(0.98, 0.62, 0.3), vec3(0.12, 0.05, 0.08), smoothstep(0.008, 0.004, abs(e.y + 0.012 - 4.0 * e.x * e.x))); gloss = 0.4; }
      }
    }
    b = shade(k, n, d, l, lit, ao, gloss, vec3(1.15, 1.08, 1.0), vec3(0.5, 0.48, 0.66)) + k * vec3(0.3, 0.26, 0.34) * (0.5 - 0.5 * n.y);
    if (show < 1.5) { b *= 1.0 - 0.45 * smoothstep(0.1, 0.0, p.y - 0.59); c = b; }
  }
  // the story, on paper
  if (show < 1.5) c *= 1.0 - 0.4 * smoothstep(0.1, -0.02, flat_(q + vec2(-0.008, 0.03), vec2(0.475, 0.215), 0.04)) * (1.0 - 0.7 * seen);
  ink(c, mix(vec3(1.0, 0.98, 0.99), vec3(1.2, 1.18, 1.15), 0.5 + 2.2 * q.y), card);
  if (card < 0.0) {
    ink(c, vec3(1.0, 0.72, 0.12), length(q - vec2(-0.4, 0.145)) - 0.037); ink(c, vec3(0.12), length(vec2(abs(q.x + 0.4) - 0.013, q.y - 0.15)) - 0.007);
    ink(c, vec3(0.32, 0.34, 0.4), flat_(q - vec2(-0.24, 0.16), vec2(0.1, 0.015), 0.015)); ink(c, vec3(0.6, 0.62, 0.7), flat_(q - vec2(-0.265, 0.123), vec2(0.075, 0.01), 0.01));
    for (int i = 0; i < 4; i++) { float f = float(i), y = 0.062 - 0.058 * f, full = f < 0.5 ? 0.86 : f < 1.5 ? 0.78 : f < 2.5 ? 0.82 : 0.5; ink(c, vec3(0.6, 0.62, 0.7), max(flat_(q - vec2(-0.435 + full * 0.5, y), vec2(full * 0.5, 0.0145), 0.0145), 0.0)); }
  }
  if (show > 1.5) { c *= 1.0 - 0.0 * seen; if (seen > 0.5) c = b; }
  // may I? may I? may I?
  if (off < 21.0) {
    for (int j = 3; j >= 0; j--) {
      float n = t < 2.6 ? floor(on) - float(j) : nn - float(j), away = 0.0, s = 1.0;
      if (n < 0.0 || t < 0.1) continue;
      vec3 a = seat(n);
      if (j == 0 && t < 2.6 && on < 20.5) s = back_(fract(on) * 2.2);
      if (j == 0 && t > 2.6) away = pow(clamp((fr - 0.45) / 0.55, 0.0, 1.0), 2.0);
      float sidew = mod(n, 2.0) * 2.0 - 1.0;
      popup(c, p - vec2(0.0, 0.36) - a.xy - vec2(1.0 * sidew, 0.25) * away, a.z + 1.2 * sidew * away, s, j == 0 ? press : 0.0);
    }
  } else if (t < 7.3) { // all of them were this one
    float one = smoothstep(5.85, 6.1, t), gone = smoothstep(6.95, 7.2, t), awake = step(0.07, abs(fract(t * 0.9) - 0.5));
    for (int i = 0; i < 3; i++) { float f = float(i) - 1.0; float s = back_((t - 4.75 - 0.22 * float(i)) * 4.0) * (1.0 - gone); if (s > 0.02 && !(one > 0.99 && i != 1)) file(c, p - vec2(0.3 * f * (1.0 - one * one), 0.36 + 0.02 * abs(sin(t * 6.0))), 0.125 * s * (1.0 + 0.3 * back_((t - 6.05) * 5.0) * step(6.05, t)), awake); }
  }
  if (last > 0.0 && bye < 1.0) popup(c, p - vec2(0.0, 0.36 - 0.05 * (1.0 - last)) - vec2(1.1, 0.3) * bye * bye, 0.03 * sin(t * 2.0) - 1.2 * bye * bye, back_(last), press);
  // how often it asked, how often somebody said yes
  float asked = t < 2.6 ? max(1.0, floor(1.0 + 40.0 * clamp((t - 0.1) / 2.3, 0.0, 1.0))) : t < 7.5 ? 41.0 : 42.0, said = floor(clamp((t - 2.65) / 1.9, 0.0, 1.0) * 41.0) + step(9.2, t);
  float jump = t < 2.4 ? 0.16 * exp(-4.0 * beat) : 0.35 * exp(-7.0 * max(t - 7.5, 0.0)) * step(7.5, t);
  badge(c, p - vec2(0.415, 0.595), vec3(0.88, 0.05, 0.08), asked, 1.0 + jump);
  if (said > 0.5) badge(c, p - vec2(-0.415, 0.595), vec3(0.02, 0.5, 0.18), said, back_((t - 2.7) * 5.0) + 0.14 * press);
  if (t > 0.2) arrow(c, p - mouse, 1.0 - 0.18 * press);
  return c;
}
vec3 film(vec2 p, float t) {
  vec3 c;
  if (p.y > CUT) c = story(p, t); else { show = 0.0; c = runner(p, t); }
  return c * (1.0 - 0.5 * exp(-160.0 * abs(p.y - CUT)));
}`,
};
