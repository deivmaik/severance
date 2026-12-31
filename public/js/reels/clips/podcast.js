// Two founders in a podcast studio agree with each other. They nod until the heads no longer know whose they are.
export default {
  id: 'podcast',
  user: 'founder.mindset.daily.ai',
  caption: 'He has not slept since the pre-seed 🧠 save this before they delete it',
  sound: 'Original audio · two men agreeing',
  likes: '1.8M',
  comments: [
    ['ceo_of_mornings', 'I wake up at 2. we are not the same'],
    ['growth.greg.4471', 'wrote this down. then my notebook nodded'],
    ['mum_of_a_founder', 'Please call me back'],
    ['nodding_bot_12', 'yes. yes. yes. yes. yes'],
    ['sleep_free_trial', 'your 7 nights are over, please upgrade'],
    ['real_listener_88', 'which one was the guest'],
    ['agent_of_kyle', 'I am the agent. I am so tired'],
  ],
  seconds: 10,
  words: [
    [0.2, 0.45, 'I'], [0.45, 0.7, 'I wake'], [0.7, 1.05, 'I wake up'], [1.05, 1.25, 'at'], [1.25, 2.1, 'at 3 AM.'],
    [2.2, 2.45, 'Then'], [2.45, 2.65, 'Then I'], [2.65, 3.05, 'wake up'], [3.05, 3.5, 'AGAIN'], [3.5, 4.5, 'at 4.'],
    [4.7, 5.0, 'Sleep'], [5.0, 5.25, 'Sleep is'], [5.25, 6.4, 'a subscription.'],
    [7.7, 7.9, 'My'], [7.9, 8.3, 'My agent'], [8.3, 8.75, 'sleeps'], [8.75, 9.0, 'sleeps for'], [9.0, 9.8, 'for me.'],
  ],
  glsl: /* glsl */`
// Where everything is in this picture. film() works it out once, map() only reads it.
vec3 C0, C1, N0, N1; // the middles of the heads, the tops of the necks
mat3 M0, M1;         // how the heads are turned
vec4 F0, F1;         // the faces: how far the mouth is open, the lids, the brows, where the eyes look
vec3 MIC0, MIC1;     // how far the microphones were pushed
vec4 HAND;           // the hand, and how many fingers it shows

#define BIG 1.14
mat3 turned(float yaw, float pitch, float roll) {
  float a = cos(yaw), b = sin(yaw), c = cos(pitch), s = sin(pitch), e = cos(roll), f = sin(roll);
  return mat3(a, 0, -b, 0, 1, 0, b, 0, a) * mat3(1, 0, 0, 0, c, s, 0, -s, c) * mat3(e, f, 0, -f, e, 0, 0, 0, 1);
}
float span(float t, float a, float b) { return clamp((t - a) / (b - a), 0.0, 1.0); }
float ease(float x) { return x * x * (3.0 - 2.0 * x); }
float ring(float t, float at, float speed, float die) { float x = max(t - at, 0.0); return sin(x * speed) * exp(-x * die) * step(at, t); } // what is left of a hit
float says(float t, float a, float b) { return smoothstep(a, a + 0.06, t) * smoothstep(b, b - 0.1, t) * (0.22 + 0.78 * pow(abs(sin(t * 12.6 + 0.8 * sin(t * 5.0))), 0.7)); }

/** A head around 0 that looks along z. who: 0 has the hair, 1 has the beard. */
vec2 head(vec3 q, float who, vec4 f) {
  q /= BIG;
  float r = length(q - vec3(0.0, 0.0, 0.01)) - 0.345;
  if (r > 0.08) return vec2(r * BIG, 0.0);
  vec3 s = vec3(abs(q.x), q.yz);
  float open = f.x, drop = open * 0.04;
  float d = ellipsoid(q - vec3(0.0, 0.055, -0.02), vec3(0.165, 0.195, 0.19));
  d = melt(d, ellipsoid(q - vec3(0.0, -0.09 - drop * 0.5, 0.03), vec3(0.132, 0.135, 0.135)), 0.08);
  d = melt(d, ellipsoid(s - vec3(0.022, -0.195 - drop, 0.112), vec3(0.04, 0.035, 0.038)), 0.06);
  d = melt(d, sphere(s - vec3(0.092, -0.025, 0.108), 0.045), 0.06);
  d = carve(d, sphere(s - vec3(0.068, 0.038, 0.205), 0.034), 0.05);
  d = melt(d, limb(q, vec3(0.0, 0.055, 0.172), vec3(0.0, -0.03, 0.222), 0.013, 0.025), 0.035);
  d = melt(d, sphere(s - vec3(0.024, -0.04, 0.198), 0.017), 0.02);
  vec2 h = vec2(d, 1.0);
  // eyes and lids
  vec3 e = s - vec3(0.067, 0.036, 0.146);
  float ball = length(e);
  float lids = max(ball - 0.0415, min(mix(0.02, -0.028, f.y) - e.y - e.x * 0.12, e.y + 0.026));
  h.x = melt(h.x, lids, 0.012);
  h = near(h, vec2(ball - 0.0375, 2.0));
  h = near(h, vec2(limb(s, vec3(0.03, 0.091 + f.z * 0.024, 0.184), vec3(0.108, 0.086 + f.z * 0.024, 0.146), 0.0125, 0.008), 3.0));
  // the mouth: an ellipse on the front of the face with a smile in it, lips around it, teeth in it
  vec3 m = q - vec3(0.0, -0.112 - 0.022 * open, 0.17);
  m.y -= m.x * m.x * mix(9.0, 3.0, open);
  m.z += m.x * m.x * 6.0;
  vec2 size = vec2(0.07 - 0.022 * open, 0.011 + 0.036 * open);
  float k = length(m.xy / size), hole = k * (k - 1.0) / max(length(m.xy / (size * size)), 0.5);
  h.x = max(h.x, -max(hole, abs(m.z) - 0.05));
  h = near(h, vec2(length(vec2(hole - 0.004, m.z - 0.001)) - 0.0088, 5.0));
  h = near(h, vec2(max(max(abs(m.z + 0.02) - 0.008, hole), size.y - 0.03 - m.y), 4.0));
  // hair or beard
  if (who < 0.5) {
    float hair = max(ellipsoid(q - vec3(0.0, 0.065, -0.03), vec3(0.176, 0.2, 0.196)), dot(q, vec3(0.0, -0.78, 0.62)) + 0.012);
    float wave = 0.006 * sin(q.x * 60.0 + q.z * 25.0);
    hair = melt(hair, limb(q, vec3(0.1, 0.205, 0.09), vec3(-0.09, 0.265, 0.1), 0.052, 0.072) + wave, 0.06);
    hair = melt(hair, limb(q, vec3(0.06, 0.23, -0.06), vec3(-0.06, 0.25, 0.0), 0.06, 0.07) + wave, 0.06);
    h = near(h, vec2(hair, 3.0));
  } else {
    float b = ellipsoid(q - vec3(0.0, -0.125 - drop * 0.6, 0.03), vec3(0.15, 0.135, 0.148));
    b = melt(b, ellipsoid(q - vec3(0.0, -0.225 - drop, 0.105), vec3(0.095, 0.105, 0.07)), 0.08);
    b = max(b, q.y + 0.03 - s.x * 0.5);
    b = carve(b, max(hole - 0.014, -m.z - 0.03), 0.015);
    b = min(b, limb(s, vec3(0.012, -0.072, 0.188), vec3(0.085, -0.1, 0.142), 0.018, 0.011));
    b += 0.0022 * sin(q.x * 90.0 + q.y * 22.0);
    h = near(h, vec2(b, 3.0));
  }
  // headphones
  float band = max(length(vec2(length(q.xy - vec2(0.0, 0.05)) - (who < 0.5 ? 0.222 : 0.212), max(abs(q.z + 0.03) - 0.02, 0.0))) - 0.013, 0.02 - q.y);
  vec3 c = s - vec3(0.195, 0.02, -0.02);
  band = min(band, cylinder(c.yxz, 0.078, 0.034, 0.02));
  h = near(h, vec2(band, 6.0));
  return vec2(h.x * BIG, h.y);
}
/** What they wear: 0 a hoodie, 1 a gilet over a shirt. */
vec2 body(vec3 p, float who) {
  p.x -= who < 0.5 ? -0.31 : 0.31;
  p.y += 0.006 * sin(T * 2.0 + who * 2.0);
  vec3 s = vec3(abs(p.x), p.yz);
  float torso = ellipsoid(p - vec3(0.0, -0.62, -0.03), vec3(0.235, 0.46, 0.2));
  torso = melt(torso, limb(s, vec3(0.0, -0.22, -0.03), vec3(0.17, -0.285, -0.03), 0.09, 0.095), 0.1);
  float arm = limb(s, vec3(0.2, -0.31, -0.02), vec3(0.23, -0.8, 0.05), 0.092, 0.085);
  if (who < 0.5) {
    float cloth = melt(torso, arm, 0.05);
    vec3 h = p - vec3(0.0, -0.165, -0.03);
    h.yz *= rot(-0.35);
    cloth = melt(cloth, torus(h * vec3(1.0, 0.8, 1.0), 0.125, 0.048), 0.03);
    float cords = limb(s, vec3(0.05, -0.23, 0.128), vec3(0.06, -0.42, 0.2), 0.009, 0.009);
    return near(vec2(cloth, 7.0), vec2(cords, 9.0));
  }
  float puff = abs(sin(p.y * 27.0 + 0.6));
  float vest = torso - 0.012 - 0.018 * sqrt(puff);
  vest = max(vest, s.x - 0.215);
  vest = melt(vest, torus((p - vec3(0.0, -0.17, -0.03)) * vec3(1.0, 0.6, 1.0), 0.115, 0.036), 0.03);
  return near(vec2(vest, 8.0), vec2(arm, 11.0));
}
vec2 mic(vec3 p, float side, vec3 push) {
  p.x *= side;
  vec3 a = vec3(-0.185, -0.085, 0.36) + push * vec3(1.0, 1.0, 1.0), b = vec3(-0.075, -0.33, 0.44) + push * 0.4;
  float r = length(p - (a + b) * 0.5) - 0.23;
  if (r > 0.08) return vec2(r, 0.0);
  vec3 dir = normalize(b - a);
  float foam = capsule(p, a, a + dir * 0.075, 0.066);
  float neck = capsule(p, a + dir * 0.12, a + dir * 0.23, 0.047);
  float stand = capsule(p, a + dir * 0.23, b + dir * 0.4, 0.02);
  return near(vec2(foam, 9.5), vec2(min(neck, stand), 10.0));
}
/** The hand that says how many. It never has that many. */
vec2 hand(vec3 p) {
  p = (p - HAND.xyz) / 1.3;
  float r = length(p - vec3(0.0, 0.01, 0.0)) - 0.2;
  if (r > 0.06) return vec2(r * 1.3, 0.0);
  p.xy *= rot(0.12 * sin(T * 7.0));
  p.xz *= rot(-0.25);
  float d = box(p, vec3(0.066, 0.066, 0.026), 0.026);
  for (int i = 0; i < 6; i++) {
    float f = float(i), on = clamp(HAND.w - f, 0.0, 1.0);
    if (on <= 0.0) break;
    float k = f / max(HAND.w - 1.0, 1.0) - 0.5;
    vec3 a = vec3(k * 0.11, 0.05, 0.0), way = vec3(sin(k * 1.45), cos(k * 1.45), 0.0);
    d = melt(d, limb(p, a, a + way * (0.115 - 0.05 * k * k) * on, 0.018, 0.0155), 0.012);
  }
  d = melt(d, limb(p, vec3(0.05, -0.03, 0.02), vec3(-0.02, 0.0, 0.05), 0.023, 0.018), 0.02); // the thumb holds the others
  vec2 h = near(vec2(d, 14.0), vec2(limb(p, vec3(0.0, -0.1, 0.0), vec3(0.0, -0.5, -0.05), 0.045, 0.065), 7.0));
  return vec2(h.x * 1.3, h.y);
}
vec2 map(vec3 p) {
  vec2 a = head((p - C0) * M0, 0.0, F0), b = head((p - C1) * M1, 1.0, F1);
  b.y += 20.0;
  vec2 h = near(a, b);
  h = near(h, body(p, step(0.0, p.x)));
  h.x = min(h.x, abs(p.x) + 0.05); // the body on the other side
  h = near(h, vec2(min(limb(p, vec3(-0.31, -0.26, -0.03), N0, 0.085, 0.078), limb(p, vec3(0.31, -0.26, -0.03), N1, 0.085, 0.08)), 12.0));
  h = near(h, vec2(box(p - vec3(0.0, -0.92, 0.45), vec3(1.3, 0.05, 0.4), 0.02), 13.0)); // the table
  h = near(h, hand(p));
  h = near(h, mic(p, 1.0, MIC0));
  h = near(h, mic(p, -1.0, MIC1));
  return h;
}

float line(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
/** A letter of the neon sign: 0 G, 1 R, 2 I, 3 N, 4 D. p: 0..1, 0..1.4 */
float letter(vec2 p, float k) {
  if (k < 0.5) return min(min(min(line(p, vec2(0.9, 1.15), vec2(0.6, 1.4)), line(p, vec2(0.6, 1.4), vec2(0.1, 1.05))), min(line(p, vec2(0.1, 1.05), vec2(0.1, 0.35)), line(p, vec2(0.1, 0.35), vec2(0.5, 0.0)))), min(min(line(p, vec2(0.5, 0.0), vec2(0.9, 0.2)), line(p, vec2(0.9, 0.2), vec2(0.9, 0.7))), line(p, vec2(0.9, 0.7), vec2(0.55, 0.7))));
  if (k < 1.5) return min(min(min(line(p, vec2(0.12, 0.0), vec2(0.12, 1.4)), line(p, vec2(0.12, 1.4), vec2(0.7, 1.35))), min(line(p, vec2(0.7, 1.35), vec2(0.88, 1.05)), line(p, vec2(0.88, 1.05), vec2(0.65, 0.7)))), min(line(p, vec2(0.65, 0.7), vec2(0.12, 0.65)), line(p, vec2(0.5, 0.68), vec2(0.92, 0.0))));
  if (k < 2.5) return line(p, vec2(0.5, 0.0), vec2(0.5, 1.4));
  if (k < 3.5) return min(min(line(p, vec2(0.1, 0.0), vec2(0.1, 1.4)), line(p, vec2(0.1, 1.4), vec2(0.9, 0.0))), line(p, vec2(0.9, 0.0), vec2(0.9, 1.4)));
  return min(min(min(line(p, vec2(0.12, 0.0), vec2(0.12, 1.4)), line(p, vec2(0.12, 1.4), vec2(0.6, 1.35))), min(line(p, vec2(0.6, 1.35), vec2(0.9, 1.0)), line(p, vec2(0.9, 1.0), vec2(0.9, 0.4)))), min(line(p, vec2(0.9, 0.4), vec2(0.6, 0.03)), line(p, vec2(0.6, 0.03), vec2(0.12, 0.0))));
}
/** The wall behind them: foam, and a sign that is spelled differently after every cut. */
vec3 wall(vec2 w, float shot) {
  vec2 g = w * 3.4, i = floor(g), f = fract(g) - 0.5;
  bool turn = mod(i.x + i.y, 2.0) > 0.5;
  float ridge = sin((turn ? f.x : f.y) * PI * 6.0), edge = smoothstep(0.5, 0.42, max(abs(f.x), abs(f.y)));
  vec2 sign = w - vec2(0.0, 1.02);
  float pink = 1.0 / (1.0 + 5.0 * dot(sign * vec2(0.8, 1.2), sign * vec2(0.8, 1.2)));
  float blue = 1.0 / (1.0 + 2.6 * dot(w - vec2(1.0, -0.1), w - vec2(1.0, -0.1)));
  float up = turn ? ridge * sign.x : -ridge * sign.y;
  vec3 c = vec3(0.05, 0.035, 0.09) + vec3(0.62, 0.1, 0.36) * pink * (0.55 + 0.5 * up) * (0.5 + 0.5 * edge) + vec3(0.03, 0.2, 0.42) * blue * (0.5 + 0.3 * ridge) * (0.5 + 0.5 * edge);
  vec2 l = (sign + vec2(0.62, 0.17)) / 0.25;
  float cell = floor(l.x);
  if (cell >= 0.0 && cell < 5.0 && abs(sign.y) < 0.3) {
    float k = cell;
    if (shot > 0.5 && shot < 1.5) k = cell < 1.5 ? cell : cell < 2.5 ? 3.0 : cell < 3.5 ? 2.0 : 4.0;
    if (shot > 1.5 && shot < 2.5) k = cell < 1.5 ? 1.0 - cell : cell;
    if (shot > 2.5) k = cell < 2.5 ? cell : cell < 3.5 ? 2.0 : 3.0;
    float n = letter(vec2((fract(l.x) - 0.12) / 0.76, l.y), k) * 0.25;
    float hum = 0.92 + 0.08 * sin(T * 40.0) * step(0.96, sin(T * 3.1 + cell));
    c += hum * (vec3(1.0, 0.3, 0.55) * 0.8 * pow(max(1.0 - n / 0.11, 0.0), 2.0) + vec3(1.0, 0.85, 0.85) * 1.6 * smoothstep(0.02, 0.008, n));
  }
  return c;
}

vec3 film(vec2 p, float t) {
  // A cut on every line, as if there were three cameras.
  float shot = step(2.2, t) + step(4.62, t) + step(6.55, t);
  float swap = ease(span(t, 6.95, 7.55)), away = sin(PI * span(t, 6.95, 7.55));

  // Both nod, always. The answers are nods that go too far.
  float yes0 = 0.13 * sin(t * 8.2) + 0.05, yes1 = 0.15 * sin(t * 7.1 + 1.0) + 0.05;
  float deep = ease(span(t, 3.25, 3.6)) * (1.0 - ease(span(t, 3.95, 4.2)));
  yes1 += -0.35 * ease(span(t, 3.0, 3.22)) * (1.0 - span(t, 3.22, 3.4)) + 2.5 * deep + 0.1 * ring(t, 3.6, 30.0, 8.0) - 0.6 * ring(t, 4.17, 14.0, 5.0);
  float doze = ease(span(t, 8.2, 9.0)) * (1.0 - ease(span(t, 9.72, 9.85)));
  yes1 = mix(yes1, 0.42 + 0.1 * sin(t * 3.0), doze);
  float round_ = ease(span(t, 5.45, 6.0));
  yes0 += -0.4 * ease(span(t, 5.15, 5.4)) * (1.0 - span(t, 5.4, 5.6)) + 2.0 * PI * round_ + 0.35 * ring(t, 6.0, 16.0, 5.0);

  float dip = -0.05 * ease(span(t, 6.7, 6.9)) * (1.0 - span(t, 6.93, 7.0)) - 0.06 * ring(t, 7.53, 20.0, 6.0);
  vec3 A = vec3(-0.31, -0.06, -0.01), B = vec3(0.31, -0.06, -0.01);
  M0 = turned(mix(0.34, -0.34, swap) + 0.06 * sin(t * 1.3), yes0, 0.05 * sin(t * 1.9) - 2.0 * PI * swap);
  M1 = turned(mix(-0.34, 0.34, swap) + 0.06 * sin(t * 1.1 + 2.0) + 2.0 * PI * swap, yes1, 0.05 * sin(t * 1.6 + 1.0));
  vec3 off0 = vec3(0.0, 0.26, 0.02);
  C0 = mix(A, B, swap) + mix(M0 * off0, off0, max(sin(PI * round_), away)) + vec3(0.0, dip + 0.42 * away, -0.12 * away);
  C1 = mix(B, A, swap) + vec3(0.0, 0.06, 0.2) * deep + mix(M1 * off0, off0, away) * (1.0 + 0.25 * deep) + vec3(0.0, dip - 0.0 * away, 0.14 * away);
  N0 = A + vec3(0.0, dip, 0.0);
  N1 = B + vec3(0.0, dip, 0.0) + vec3(0.0, 0.06, 0.2) * deep;
  float talk0 = says(t, 0.2, 1.9) + says(t, 2.2, 4.0) + says(t, 7.7, 9.5), talk1 = says(t, 4.7, 6.2);
  float blink0 = pow(abs(sin(t * 1.25 + 0.4)), 260.0), blink1 = pow(abs(sin(t * 1.05 + 1.3)), 260.0);
  float wow = away + smoothstep(6.6, 6.9, t) * smoothstep(7.2, 6.9, t);
  F0 = vec4(clamp(max(max(0.16, talk0), 0.8 * wow), 0.0, 1.0), blink0, 0.4 + talk0 * 0.8 + wow, mix(0.18, -0.18, swap));
  F1 = vec4(clamp(max(max(0.16, talk1), 0.8 * wow), 0.0, 1.0), max(blink1, doze), 0.3 + talk1 * 0.8 + wow, mix(-0.18, 0.18, swap));
  float too = smoothstep(7.6, 8.0, t); // by now the microphones agree as well
  MIC0 = vec3(0.0, 0.004 * sin(t * 8.0) + 0.035 * too * sin(t * 8.2), 0.03 * too * sin(t * 8.2 + 1.0));
  MIC1 = vec3(0.12, -0.1, 0.1) * deep + vec3(0.02, 0.03, 0.0) * ring(t, 4.0, 22.0, 4.0) + vec3(0.0, 0.035, 0.03) * too * sin(t * 8.2 + 2.0);

  float three = ease(span(t, 1.0, 1.25)) * (1.0 - ease(span(t, 1.9, 2.15))), four = ease(span(t, 3.3, 3.5)) * (1.0 - ease(span(t, 4.35, 4.6)));
  HAND = vec4(mix(-0.4, -0.36, step(2.2, t)), -1.1 + 0.85 * three + 0.79 * four + 0.03 * ring(t, 1.25, 20.0, 6.0) + 0.03 * ring(t, 3.5, 20.0, 6.0), 0.3, t < 2.2 ? 4.0 : 5.0 + ease(span(t, 3.75, 3.95)));

  vec3 eye = vec3(-0.1 + 0.03 * t, 0.12, 3.5 - 0.06 * t), look = vec3(0.0, 0.05, 0.0);
  float zoom = 3.0;
  if (shot > 0.5 && shot < 1.5) { eye = vec3(0.35, 0.05, 3.3 - 0.05 * (t - 2.2)); look = vec3(-0.01, 0.02, 0.0); zoom = 2.95; }
  if (shot > 1.5 && shot < 2.5) { eye = vec3(-0.5 + 0.05 * (t - 4.6), 0.2, 3.3); look = vec3(-0.03, 0.05, 0.0); zoom = 3.05; }
  if (shot > 2.5) { eye = vec3(0.1, 0.1, 3.7 - 0.08 * (t - 6.55)); look = vec3(0.0, 0.1, 0.0); }
  vec3 d = ray(p, eye, look, zoom);

  vec3 at = eye + d * ((-1.3 - eye.z) / d.z);
  vec2 h = march(eye, d, 4.6);
  if (h.x < 0.0) return wall(at.xy, shot);
  vec3 q = eye + d * h.x, n = normalAt(q);
  vec3 l = normalize(vec3(-0.45, 0.65, 0.8));
  float lit = shadow(q + n * 0.01 + l * 0.018 * hash(p * 311.0), l, 5.0, 1.0), ao = open_(q, n);

  float id = h.y, who = step(15.0, id);
  id -= 20.0 * who;
  vec3 c = vec3(0.5);
  float gloss = 0.3;
  vec3 v = (who < 0.5 ? (q - C0) * M0 : (q - C1) * M1) / BIG;
  vec4 f = who < 0.5 ? F0 : F1;
  vec3 skin = who < 0.5 ? vec3(0.9, 0.58, 0.44) : vec3(0.72, 0.43, 0.29);
  if (id < 1.5) {
    c = skin;
    c = mix(c, skin * vec3(1.05, 0.62, 0.58), 0.5 * smoothstep(0.075, 0.02, length(vec2(abs(v.x) - 0.09, v.y + 0.03))) + 0.3 * smoothstep(0.04, 0.01, length(v - vec3(0.0, -0.035, 0.23))));
    vec3 m = v - vec3(0.0, -0.112 - 0.022 * f.x, 0.17);
    m.y -= m.x * m.x * mix(9.0, 3.0, f.x);
    c = mix(c, vec3(0.2, 0.02, 0.03), smoothstep(1.12, 1.0, length(m.xy / vec2(0.07 - 0.022 * f.x, 0.011 + 0.036 * f.x))) * step(m.z + m.x * m.x * 6.0, 0.0) * step(0.1, v.z));
    gloss = 0.5;
  } else if (id < 2.5) {
    vec3 e = normalize(v - vec3(sign(v.x) * 0.067, 0.036, 0.146));
    float a = length(e.xy - vec2(f.w, -0.04));
    c = mix(vec3(0.95, 0.94, 0.96), who < 0.5 ? vec3(0.2, 0.55, 0.85) : vec3(0.42, 0.24, 0.1), smoothstep(0.5, 0.44, a));
    c = mix(c, vec3(0.01), smoothstep(0.28, 0.23, a));
    c += 1.6 * smoothstep(0.13, 0.08, length(e.xy - vec2(f.w - 0.16, 0.16)));
    gloss = 0.95;
  } else if (id < 3.5) { c = who < 0.5 ? vec3(0.36, 0.17, 0.09) : vec3(0.1, 0.06, 0.05); gloss = who < 0.5 ? 0.35 : 0.12; }
  else if (id < 4.5) { c = vec3(1.2) * (1.0 - 0.35 * smoothstep(0.35, 0.5, abs(fract(v.x * 62.0) - 0.5))); gloss = 0.95; ao = 0.5 + 0.5 * ao; lit = 0.5 + 0.5 * lit; }
  else if (id < 5.5) { c = skin * vec3(0.92, 0.6, 0.62); gloss = 0.55; }
  else if (id < 6.5) {
    c = who < 0.5 ? vec3(0.93, 0.93, 0.95) : vec3(0.07, 0.07, 0.09);
    float r = length(v.yz - vec2(0.02, -0.02));
    if (abs(v.x) > 0.222) c = mix(c, who < 0.5 ? vec3(1.0, 0.35, 0.5) : vec3(0.2, 1.6, 1.8), smoothstep(0.012, 0.004, abs(r - 0.045)));
    gloss = 0.8;
  }
  else if (id < 7.5) { c = vec3(0.88, 0.8, 0.66) * (0.9 + 0.2 * noise(q * 60.0)); gloss = 0.05; }
  else if (id < 8.5) { c = vec3(0.13, 0.17, 0.3); c = mix(c, vec3(0.75), smoothstep(0.007, 0.004, abs(q.x - 0.31))); gloss = 0.65; }
  else if (id < 9.2) { c = vec3(0.97); gloss = 0.1; }
  else if (id < 9.8) { c = vec3(0.09, 0.09, 0.11) * (0.6 + 0.9 * noise(q * 90.0)); gloss = 0.1; }
  else if (id < 10.5) { c = vec3(0.3, 0.3, 0.34); gloss = 0.9; }
  else if (id < 11.5) { c = vec3(0.62, 0.78, 0.98); gloss = 0.15; }
  else if (id > 13.5) { c = vec3(0.92, 0.58, 0.44); gloss = 0.45; }
  else if (id > 12.5) { c = mix(vec3(0.42, 0.22, 0.12), vec3(0.28, 0.13, 0.07), noise(q.xz * vec2(4.0, 40.0))); gloss = 0.6; }
  else { c = q.x < 0.0 ? vec3(0.9, 0.58, 0.44) : vec3(0.72, 0.43, 0.29); gloss = 0.45; }

  vec3 o = shade(c, n, d, l, lit, ao, gloss, vec3(1.15, 1.02, 0.92), vec3(0.32, 0.27, 0.44));
  float edge = pow(1.0 - max(dot(n, -d), 0.0), 2.2);
  o += (0.25 + c) * edge * ao * (vec3(1.5, 0.25, 0.8) * max(dot(n, normalize(vec3(-0.8, 0.5, -0.4))), 0.0) + vec3(0.1, 0.9, 1.5) * max(dot(n, normalize(vec3(0.9, 0.1, -0.4))), 0.0));
  return o;
}`,
};
