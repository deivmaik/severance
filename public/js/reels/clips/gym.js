// Arm day. Every repetition adds an arm, and the arms add up.
export default {
  id: 'gym',
  user: 'gains.generated.fit',
  caption: '5 arms in 9 seconds 💪 trainers hate this 🔥 comment ARM for my plan',
  sound: 'Original audio · bar noises',
  likes: '2.9M',
  comments: [
    ['armando.real.guy', 'what about leg day. he has the same two legs'],
    ['protein_bot_3000', 'Great form! Great form! Great form!'],
    ['shirts_by_dana', 'I can do five sleeves, call me'],
    ['physio.pete.ai', 'I counted the elbows and went home'],
    ['spotter_404', 'I was spotting him. where did he go'],
    ['aunt_carol_1958', 'Very strong boy. Is he eating enough for all of them'],
  ],
  seconds: 9,
  words: [[0.5, 1.9, 'arm day'], [2.2, 3.7, 'one more arm'], [4.1, 5.5, 'ok one more'], [5.8, 6.4, 'never skip'], [6.4, 7.0, 'arm day'], [7.3, 7.9, 'arm day'], [7.9, 8.8, 'skips you']],
  glsl: /* glsl */`
vec3 HIP, HEAD;        // the middle of the hips and of the head
vec3 S[5], E[5], H[5]; // shoulders, elbows, hands
float ON[5];           // how much of each arm is there already
vec4 BAR;              // height, bend, depth, tilt
vec4 FACE;             // mouth open, squint, brows, look up
float PUMP, EXTRA, LEAN, WAVE;

float span(float t, float a, float b) { return clamp((t - a) / (b - a), 0.0, 1.0); }
float ease(float x) { return x * x * (3.0 - 2.0 * x); }
float ring(float t, float at, float speed, float die) { float x = max(t - at, 0.0); return sin(x * speed) * exp(-x * die) * step(at, t); }
float pop(float t, float at) { float x = max(t - at, 0.0); return step(at, t) * (1.0 - exp(-x * 9.0) * cos(x * 17.0)); } // comes out too far, then settles

float barAt(float x) { return BAR.x - BAR.y * x * x + BAR.w * x; }
/** The elbow between a shoulder and a hand, on the side it points to. */
vec3 elbow(vec3 s, vec3 h, float len, vec3 side) {
  vec3 d = h - s; float l = length(d); d /= max(l, 1e-3);
  vec3 out_ = normalize(side - d * dot(side, d));
  return (s + h) * 0.5 + out_ * sqrt(max(len * len - l * l * 0.25, 0.0004));
}
#define BIG 1.2
vec2 face(vec3 q) {
  q /= BIG;
  float r = length(q) - 0.235;
  if (r > 0.06) return vec2(r * BIG, 0.0);
  vec3 s = vec3(abs(q.x), q.yz);
  float open = FACE.x;
  float d = ellipsoid(q - vec3(0.0, 0.04, -0.01), vec3(0.108, 0.13, 0.125));
  d = melt(d, box(q - vec3(0.0, -0.07 - open * 0.012, 0.022), vec3(0.082, 0.056, 0.076), 0.05), 0.05); // a jaw like a drawer
  d = melt(d, sphere(s - vec3(0.022, -0.128 - open * 0.022, 0.082), 0.02), 0.03);
  d = melt(d, sphere(s - vec3(0.06, -0.012, 0.075), 0.028), 0.04);
  d = carve(d, sphere(s - vec3(0.045, 0.03, 0.137), 0.024), 0.03);
  d = melt(d, limb(q, vec3(0.0, 0.04, 0.112), vec3(0.0, -0.014, 0.142), 0.009, 0.017), 0.022);
  d = melt(d, ellipsoid(s - vec3(0.112, 0.015, -0.01), vec3(0.016, 0.032, 0.02)), 0.01);
  float bump = clamp(EXTRA - 2.0, 0.0, 1.3); // the last muscle found no other place
  d = melt(d, sphere(s - vec3(0.03, 0.1, 0.098), 0.034 * bump), 0.012);
  vec2 h = vec2(d, 1.0);
  vec3 e = s - vec3(0.044, 0.028, 0.097);
  float ball = length(e), wide = FACE.y;
  h.x = melt(h.x, max(ball - 0.0288, min(mix(0.018, -0.006, wide) - e.y - e.x * 0.2, e.y + mix(0.02, 0.004, wide))), 0.008);
  h = near(h, vec2(ball - 0.0265, 2.0));
  h = near(h, vec2(limb(s, vec3(0.018, 0.062 + FACE.z * 0.022, 0.124), vec3(0.074, 0.066 + FACE.z * 0.012, 0.1), 0.0085, 0.005), 3.0));
  vec3 m = q - vec3(0.0, -0.072 - 0.012 * open, 0.106);
  m.y -= m.x * m.x * mix(9.0, 0.0, open);
  m.z += m.x * m.x * 5.0;
  vec2 size = vec2(0.05 - 0.014 * open, 0.013 + 0.024 * open);
  float k = length(m.xy / size), hole = k * (k - 1.0) / max(length(m.xy / (size * size)), 0.5);
  h.x = max(h.x, -max(hole, abs(m.z) - 0.035));
  h = near(h, vec2(length(vec2(hole - 0.003, m.z)) - 0.0062, 5.0));
  h = near(h, vec2(max(max(abs(m.z + 0.014) - 0.006, hole), mix(-0.014, 0.014, open) - m.y), 4.0));
  float hair = max(ellipsoid(q - vec3(0.0, 0.05, -0.02), vec3(0.116, 0.136, 0.128)), dot(q, vec3(0.0, -0.8, 0.6)) + 0.008);
  hair = melt(hair, ellipsoid(q - vec3(0.0, 0.165, 0.02), vec3(0.075, 0.04, 0.09)) + 0.004 * sin(q.z * 90.0), 0.03);
  h = near(h, vec2(hair, 3.0));
  float bandY = q.y - 0.125 + q.z * 0.12;
  h = near(h, vec2(max(ellipsoid(q - vec3(0.0, 0.045, -0.014), vec3(0.12, 0.139, 0.137)), abs(bandY) - 0.013), 6.0));
  return vec2(h.x * BIG, h.y);
}
vec2 torso(vec3 p) {
  p -= HIP;
  vec3 s = vec3(abs(p.x), p.yz);
  float b = length(p - vec3(0.0, 0.3, 0.0)) - 0.62;
  float g = PUMP;
  float d = ellipsoid(p - vec3(0.0, 0.42, -0.02), vec3(0.24, 0.24, 0.14)); // the ribs
  d = melt(d, limb(p, vec3(0.0, 0.32, -0.02), vec3(0.0, 0.0, -0.01), 0.15, 0.125), 0.1);
  d = melt(d, limb(s, vec3(0.13, 0.5, -0.05), vec3(0.11, 0.2, -0.05), 0.12, 0.05), 0.06); // the wings of the back
  d = melt(d, limb(s, vec3(0.02, 0.68, -0.04), vec3(0.2, 0.57, -0.03), 0.055 + 0.02 * g, 0.065), 0.05); // up to the neck
  d = melt(d, limb(p, vec3(0.0, 0.6, -0.02), HEAD - HIP - vec3(0.0, 0.05, 0.02), 0.085, 0.078), 0.05);
  d = min(d, melt(d, ellipsoid(s - vec3(0.108, 0.475, 0.09), vec3(0.108, 0.082 + 0.01 * g, 0.066 + 0.02 * g)), 0.018)); // the chest
  float third = clamp(EXTRA - 1.0, 0.0, 1.3);
  if (third > 0.0) d = melt(d, ellipsoid(p - vec3(0.0, 0.59, 0.085), vec3(0.085, 0.06, 0.05) * third), 0.012); // and one more
  // the stomach: boxes in two rows, one row more each time
  vec3 a = s - vec3(0.052, 0.335, 0.135);
  float row = clamp(floor(-a.y / 0.078 + 0.5), 0.0, 3.0);
  a.y += row * 0.078;
  a.z += row * 0.004;
  d = melt(d, box(a, vec3(0.046, 0.034, 0.03), 0.028), 0.014);
  // the shorts
  float legs = limb(s, vec3(0.085, -0.03, 0.0), vec3(0.11, -0.27, 0.02), 0.13, 0.12);
  float shorts = melt(max(ellipsoid(p - vec3(0.0, -0.01, 0.0), vec3(0.165, 0.13, 0.14)), p.y - 0.04), legs, 0.05);
  shorts = max(shorts, -0.27 - p.y + 0.01 * sin(p.x * 40.0));
  return near(vec2(d, 1.0), vec2(shorts, 7.0));
}
vec2 legs(vec3 p) {
  p -= HIP;
  float kick = LEAN;
  float w = p.x < 0.0 ? 1.0 : -1.0;
  vec3 s = vec3(abs(p.x), p.yz);
  float r = length(vec3(max(s.x - 0.15, 0.0), max(abs(p.y + 0.6) - 0.35, 0.0), p.z)) - 0.3;
  if (r > 0.1) return vec2(r, 0.0);
  float a = kick * sin(T * 13.0) * w;
  vec3 knee = vec3(0.13, -0.5 + 0.06 * abs(a), 0.03 + 0.16 * a), foot = knee + vec3(0.02, -0.4, -0.05 - 0.16 * max(-a, 0.0) - 0.06 * kick);
  float d = limb(s, vec3(0.1, -0.2, 0.0), knee, 0.05, 0.036);
  d = melt(d, limb(s, knee, foot, 0.036, 0.024), 0.03);
  d = melt(d, ellipsoid(s - mix(knee, foot, 0.3) - vec3(0.0, 0.0, -0.03), vec3(0.034, 0.09, 0.034)), 0.03);
  float shoe = ellipsoid(s - foot - vec3(0.0, -0.05, 0.05), vec3(0.055, 0.05, 0.12));
  return near(vec2(d, 1.0), vec2(shoe, 8.0));
}
vec2 arms(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < 5; i++) {
    if (ON[i] < 0.02) continue;
    float k = ON[i];
    vec3 s = S[i], e = E[i], h = H[i];
    float u = limb(p, s, e, 0.07 * k, 0.05 * k), f = limb(p, e, h, 0.052 * k, 0.032 * k);
    float a = min(u, f);
    if (a < 0.16) {
      vec3 up = normalize(e - s);
      float l = length(e - s), x = dot(p - s, up);
      a = melt(u, f, 0.02);
      a = melt(a, ellipsoid(p - s, vec3(0.092, 0.092, 0.09) * k), 0.02); // the shoulder
      vec3 belly = mix(s, e, 0.58) + vec3(0.0, 0.0, 0.03);
      a = melt(a, sphere(p - belly, (0.058 + 0.022 * PUMP) * k), 0.022);
      if (EXTRA > 0.0) a = melt(a, sphere(p - mix(s, e, 0.98) - vec3(0.0, 0.0, 0.03), 0.05 * min(EXTRA, 1.2) * k), 0.012);
      a = melt(a, sphere(p - mix(e, h, 0.26), 0.055 * k), 0.03);
      if (i < 4) a = melt(a, box(p - h - vec3(0.0, 0.0, 0.012), vec3(0.046, 0.036, 0.036) * k, 0.028 * k), 0.015); // a fist
    }
    d = d > 1e2 ? a : melt(d, a, 0.02);
  }
  if (ON[4] > 0.02) { // the fifth hand has nothing to hold, so it says hello, and later goodbye
    vec3 q = p - H[4];
    float r = length(q - vec3(0.0, 0.08, 0.0)) - 0.17;
    if (r > 0.04) d = min(d, r);
    else {
      q.xy *= rot(WAVE);
      q /= ON[4];
      float a = box(q - vec3(0.0, 0.055, 0.012), vec3(0.052, 0.052, 0.022), 0.022);
      for (int i = 0; i < 4; i++) {
        float k = float(i) / 3.0 - 0.5;
        vec3 from = vec3(k * 0.082, 0.085, 0.012), way = vec3(sin(k * 1.1), cos(k * 1.1), 0.0);
        a = melt(a, limb(q, from, from + way * (0.1 - 0.05 * k * k), 0.0155, 0.0135), 0.01);
      }
      a = melt(a, limb(q, vec3(0.035, 0.035, 0.015), vec3(0.1, 0.085, 0.025), 0.02, 0.015), 0.015);
      d = melt(d, a * ON[4], 0.02);
    }
  }
  return vec2(d, 1.0);
}
vec2 bar(vec3 p) {
  float x = clamp(p.x, -0.64, 0.64);
  float slope = -2.0 * BAR.y * x + BAR.w;
  vec3 q = vec3(p.x, (p.y - barAt(x)) / sqrt(1.0 + slope * slope), p.z - BAR.z);
  float rod = max(length(q.yz) - 0.0155, abs(p.x) - 0.66);
  // the plates sit on the ends and turn with them
  float side = sign(p.x), px = 0.47;
  float ps = -2.0 * BAR.y * px * side + BAR.w, an = atan(ps);
  vec3 w = p - vec3(px * side, barAt(px * side), BAR.z);
  w.xy *= rot(an);
  float big = cylinder(w.yxz, 0.2, 0.026, 0.02), small = cylinder(w.yxz - vec3(0.0, 0.055 * side, 0.0), 0.15, 0.022, 0.018);
  big = max(big, 0.05 - length(w.yz));
  vec2 h = near(vec2(rod, 9.0), vec2(big, 10.0));
  return near(h, vec2(small, 11.0));
}
vec2 map(vec3 p) {
  vec2 h = face(p - HEAD);
  h = near(h, torso(p));
  h = near(h, legs(p));
  vec2 a = arms(p);
  h = h.y == 1.0 ? meltIn(h, a, 0.03) : near(h, a);
  h = near(h, bar(p));
  h.x *= 0.92;
  return h;
}

/** Six-sided lights, the kind every garage gym has. x: the tubes, y: their glow. */
vec2 hex(vec2 q) {
  vec2 g = q * vec2(1.15, 1.0), r = vec2(1.0, 1.732), a = mod(g, r) - r * 0.5, b = mod(g - r * 0.5, r) - r * 0.5;
  vec2 v = abs(dot(a, a) < dot(b, b) ? a : b);
  float e = 0.5 - max(v.x, dot(v, vec2(0.5, 0.866)));
  return vec2(smoothstep(0.045, 0.02, e), exp(-e * 9.0));
}
/** The room: a mirror behind him, lights on the ceiling, a black floor. */
vec3 room(vec3 o, vec3 d) {
  vec3 c;
  float tx = ((d.x > 0.0 ? 1.7 : -1.7) - o.x) / d.x, ty = ((d.y > 0.0 ? 1.55 : -1.08) - o.y) / d.y, tz = ((d.z > 0.0 ? 7.0 : -1.2) - o.z) / d.z;
  float t = min(tx, min(ty, tz));
  vec3 q = o + d * t;
  vec3 teal = vec3(0.1, 0.75, 0.8), pink = vec3(0.95, 0.25, 0.5);
  if (t == ty) {
    if (d.y > 0.0) { vec2 e = hex(q.xz); c = vec3(0.07, 0.07, 0.1) + vec3(1.0, 1.05, 1.15) * (1.7 * e.x + 0.3 * e.y); }
    else { // black rubber with crumbs in it, wet with light
      vec2 e = hex(q.xz + d.xz / abs(d.y) * 2.63);
      c = vec3(0.13, 0.13, 0.17) * (0.7 + 0.6 * step(0.9, hash(floor(q.xz * 45.0))) * exp(-0.4 * t)) + vec3(0.5, 0.55, 0.65) * (0.35 * e.x + 0.3 * e.y) + 0.22 * teal * exp(-1.2 * abs(q.x + 1.7)) + 0.26 * pink * exp(-1.2 * abs(q.x - 1.7));
    }
  } else if (t == tx) {
    vec3 lamp = d.x < 0.0 ? teal : pink;
    c = lamp * (0.16 + 0.55 * exp(-2.2 * abs(q.y - 0.95))) + 0.05;
    if (q.y < 0.35 && q.y > -0.98) { // a rack with weights that nobody ever moved
      vec2 g = vec2(q.z * 2.6, (q.y + 1.0) * 2.25), f = fract(g) - vec2(0.5, 0.42);
      float bell = length(f * vec2(1.0, 1.15));
      vec3 kind = mod(floor(g.x) + floor(g.y) * 2.0, 3.0) < 0.5 ? vec3(0.95, 0.7, 0.15) : mod(floor(g.x) + floor(g.y), 2.0) < 0.5 ? vec3(0.2, 0.75, 0.7) : vec3(0.85, 0.25, 0.4);
      c = mix(c * 0.45, kind * (0.35 + 0.5 * f.y + 0.3), smoothstep(0.38, 0.35, bell));
      c = mix(c, vec3(0.5), smoothstep(0.13, 0.1, bell));
      c = mix(c, vec3(0.32, 0.33, 0.4), smoothstep(0.43, 0.46, abs(fract(g.y) - 0.5)));
    }
    c += lamp * 1.5 * smoothstep(0.05, 0.02, abs(q.y - 0.95));
  } else c = vec3(0.12, 0.11, 0.2) + pink * (0.25 * exp(-1.6 * (q.y + 1.0)) + 1.3 * smoothstep(0.06, 0.03, abs(abs(q.x) - 0.95)) + 0.3 * exp(-5.0 * abs(abs(q.x) - 0.95)));
  return c / (1.0 + 0.02 * t * t);
}

vec3 film(vec2 p, float t) {
  // He falls in, lifts three times, and then the bar has had enough.
  float land = 0.32;
  float fly = pow(span(t, 7.15, 8.95), 2.4);
  float drop = pow(1.0 - span(t, 0.0, land), 1.0) * (t < land ? 1.0 : 0.0);
  // one repetition: down slowly, wait, up hard
  float up = 0.0, dip = 0.0, strain = 0.0, kick = 0.0;
  for (int i = 0; i < 3; i++) {
    float a = 0.75 + 1.8 * float(i), go = a + 0.72;
    float rise = ease(span(t, go, go + 0.42)), fall = ease(span(t, a + 1.45, a + 1.8)) * (i < 2 ? 1.0 : 0.0);
    up += rise - fall;
    dip += ease(span(t, a + 0.35, go)) * (1.0 - ease(span(t, go, go + 0.18)));
    strain += smoothstep(go - 0.35, go - 0.05, t) * smoothstep(go + 0.5, go + 0.35, t);
    kick += ring(t, go + 0.38, 19.0, 4.5) * 0.55 + 0.75 * smoothstep(go, go + 0.1, t) * smoothstep(go + 0.42, go + 0.2, t);
  }
  float g1 = pop(t, 2.3), g2 = pop(t, 4.1), g3 = pop(t, 5.9);
  EXTRA = g1 + g2 + g3 > 2.0 && t > 5.9 ? 2.0 + g3 : t > 4.1 ? 1.0 + g2 : g1;
  PUMP = clamp(0.35 + strain * 0.8 + 0.4 * up, 0.0, 1.2);
  float air = smoothstep(7.1, 7.5, t);
  WAVE = 0.42 * sin(t * mix(9.0, 15.0, step(7.1, t)));
  LEAN = max(air, step(t, land));
  float squash = 0.09 * (ring(t, land, 13.0, 6.0) + dip);
  HIP = vec3(0.0, -0.5 - squash + 1.6 * drop + 2.3 * fly, 0.0);
  float bend = 0.26 + 0.95 * kick - 1.1 * ring(t, land, 15.0, 4.0) * 0.6 + 0.3 * dip;
  bend = mix(bend, -0.9 + 0.25 * sin(t * 15.0), smoothstep(6.75, 7.2, t)); // now the bar bends the other way: it pulls
  float height = mix(0.16, 0.66, up) - squash * 0.6 + 0.12 * smoothstep(6.8, 7.2, t);
  BAR = vec4(HIP.y + 0.5 + height, bend, mix(0.2, 0.08, up), 0.05 * sin(t * 2.3) + 0.1 * ring(t, 1.9, 9.0, 3.0));
  HEAD = HIP + vec3(0.012 * sin(t * 3.0), 0.86 - 0.03 * dip, 0.03 + 0.03 * dip);
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    ON[i] = i < 2 ? 1.0 : i == 2 ? g1 : i == 3 ? g2 : g3;
    float x = i == 0 ? -0.35 : i == 1 ? 0.35 : i == 2 ? 0.19 : -0.19;
    S[i] = HIP + (i == 0 ? vec3(-0.27, 0.54, -0.02) : i == 1 ? vec3(0.27, 0.54, -0.02) : i == 2 ? vec3(0.17, 0.45, 0.1) : i == 3 ? vec3(-0.17, 0.45, 0.1) : vec3(-0.17, 0.27, 0.04));
    vec3 h = vec3(x, barAt(x), BAR.z);
    vec3 rest = S[i] + vec3(sign(S[i].x) * 0.12, -0.1, 0.25);
    if (i == 4) h = HIP + vec3(-0.42 - 0.05 * WAVE, 0.3 + 0.05 * air, 0.2);
    H[i] = mix(rest, h, clamp(ON[i], 0.0, 1.0));
    E[i] = elbow(S[i], H[i], i < 2 ? 0.27 : i < 4 ? 0.29 : 0.2, vec3(sign(S[i].x), -0.7, i < 2 ? 0.1 : 0.5));
  }
  FACE = vec4(clamp(0.1 + 0.15 * strain + 1.0 * air + step(t, land), 0.0, 1.0), clamp(strain - air, 0.0, 1.0), -0.9 * strain + 0.3 * up + 1.4 * air, air);

  vec3 eye = vec3(-0.75 + 0.05 * t, -0.12, 3.55), look = vec3(-0.05, 0.07 + 0.05 * fly, 0.0);
  eye.y += 0.035 * ring(t, land, 40.0, 7.0); // the phone shakes when he lands
  vec3 d = ray(p, eye, look, 3.0);
  vec3 l = normalize(vec3(-0.5, 0.75, 0.75));
  vec2 h = march(eye, d, 5.2);
  if (h.x < 0.0) {
    vec3 c = room(eye, d);
    float tz = (-1.2 - eye.z) / d.z; vec3 q = eye + d * tz;
    if (q.y > -0.95 && q.y < 1.5 && abs(q.x) < 1.6) {
      vec3 b = reflect(d, vec3(0.0, 0.0, 1.0)), m = q + b * (1.2 / b.z);
      c = room(q, b);
      if (abs(m.x) < 0.75) {
        ON[2] = ON[3] = ON[4] = 0.0; // the mirror still believes in two
        vec2 k = march(q, b, 2.2);
        if (k.x > 0.0) {
          vec3 w = q + b * k.x, n = normalAt(w);
          vec3 s = k.y < 2.0 ? vec3(0.8, 0.43, 0.27) : k.y < 3.5 ? vec3(0.1, 0.06, 0.05) : k.y < 6.5 ? vec3(1.0, 0.3, 0.45) : k.y < 7.5 ? vec3(0.12, 0.85, 0.7) : k.y < 8.5 ? vec3(1.0, 0.35, 0.5) : k.y < 9.5 ? vec3(0.6) : k.y < 10.5 ? vec3(0.95, 0.2, 0.35) : vec3(1.0, 0.56, 0.12);
          c = s * (vec3(0.3, 0.36, 0.45) * (0.6 + 0.4 * n.y) + vec3(0.8, 0.85, 0.95) * max(n.y, 0.0) * 0.7 + vec3(0.1, 0.4, 0.45) * max(-n.x, 0.0) + vec3(0.5, 0.15, 0.3) * max(n.x, 0.0));
        }
      }
      c = c * vec3(0.8, 0.88, 0.92) + 0.015;
      c *= 0.35 + 0.65 * smoothstep(0.0, 0.03, abs(abs(q.x) - 0.75));
    }
    return c;
  }
  vec3 q = eye + d * h.x, n = normalAt(q);
  float lit = shadow(q + n * 0.01 + l * 0.015 * hash(p * 311.0), l, 6.0, 0.9), ao = open_(q, n);
  float id = h.y, gloss = 0.4;
  vec3 v = (q - HEAD) / BIG, c;
  vec3 skin = vec3(0.8, 0.43, 0.27);
  if (id < 1.5) {
    c = mix(skin, skin * vec3(1.0, 0.72, 0.65), 1.0 - ao);
    float inFace = smoothstep(0.2, 0.17, length(v));
    c = mix(c, vec3(1.0, 0.4, 0.3), inFace * (0.15 + 0.5 * FACE.y) * smoothstep(0.06, 0.02, length(vec2(abs(v.x) - 0.06, v.y + 0.015))));
    vec3 m = v - vec3(0.0, -0.072 - 0.012 * FACE.x, 0.106);
    m.y -= m.x * m.x * mix(9.0, 0.0, FACE.x);
    c = mix(c, vec3(0.2, 0.02, 0.03), smoothstep(1.15, 1.0, length(m.xy / vec2(0.05 - 0.014 * FACE.x, 0.013 + 0.024 * FACE.x))) * step(m.z + m.x * m.x * 5.0, 0.0) * step(0.05, v.z));
    gloss = 0.62; // oil
  } else if (id < 2.5) {
    vec3 e = normalize(v - vec3(sign(v.x) * 0.044, 0.028, 0.097));
    vec2 gaze = vec2(0.0, 0.35 * FACE.w - 0.02);
    float a = length(e.xy - gaze);
    c = mix(vec3(0.97), vec3(0.3, 0.16, 0.08), smoothstep(0.52, 0.46, a));
    c = mix(c, vec3(0.01), smoothstep(0.3, 0.25, a)) + 1.5 * smoothstep(0.15, 0.1, length(e.xy - gaze - vec2(-0.16, 0.18)));
    gloss = 0.95;
  } else if (id < 3.5) { c = vec3(0.1, 0.06, 0.05); gloss = 0.4; }
  else if (id < 4.5) { c = vec3(1.2) * (1.0 - 0.3 * smoothstep(0.38, 0.5, abs(fract(v.x * 85.0) - 0.5))); ao = 0.5 + 0.5 * ao; lit = 0.5 + 0.5 * lit; gloss = 0.95; }
  else if (id < 5.5) { c = skin * vec3(0.95, 0.62, 0.62); gloss = 0.5; }
  else if (id < 6.5) { c = vec3(1.0, 0.3, 0.45); gloss = 0.1; }
  else if (id < 7.5) { c = vec3(0.12, 0.85, 0.7); gloss = 0.35; if (abs(abs(q.x - HIP.x) - 0.2) < 0.012) c = vec3(1.0); }
  else if (id < 8.5) { c = vec3(1.0, 0.35, 0.5); gloss = 0.5; }
  else if (id < 9.5) { c = vec3(0.6, 0.62, 0.68); gloss = 0.95; }
  else if (id < 10.5) { c = vec3(0.95, 0.2, 0.35); gloss = 0.5; }
  else { c = vec3(1.0, 0.56, 0.12); gloss = 0.5; }
  vec3 o = shade(c, n, d, l, lit, ao, gloss, vec3(1.3, 1.18, 1.05), vec3(0.3, 0.33, 0.42));
  float edge = pow(1.0 - max(dot(n, -d), 0.0), 2.4);
  o += (0.2 + c) * edge * ao * (id > 9.5 ? 0.35 : 1.0) * (vec3(0.1, 1.0, 1.1) * max(dot(n, normalize(vec3(-0.9, 0.2, -0.4))), 0.0) + vec3(1.3, 0.3, 0.7) * max(dot(n, normalize(vec3(0.9, 0.2, -0.4))), 0.0));
  return o;
}`,
};
