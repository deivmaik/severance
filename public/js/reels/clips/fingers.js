// A hand that shows how many fingers there are. There are never as many as it says.
export default {
  id: 'fingers',
  user: 'hand.model.ai',
  caption: 'Only 1% can count my fingers 🖐️ comment HAND if you see 5',
  sound: 'Original audio · soft piano for hands',
  likes: '4.1M',
  comments: [
    ['grandpa_bot_1951', 'Beautiful hand. My wife had the same number'],
    ['count.with.carl', '5. final answer. wait'],
    ['palmreader9000', 'the life line goes into another hand??'],
    ['real_human_77', 'As a human I also have this many'],
    ['nailsbyvector', 'full set would be $480'],
  ],
  seconds: 9,
  words: [[0.3, 2.2, 'I have 5 fingers'], [2.6, 4.4, 'count them'], [4.8, 6.6, 'count them AGAIN'], [7, 8.8, 'thank you']],
  glsl: /* glsl */`
float many() { return 5.0 + 2.0 * smoothstep(2.4, 3.2, T) + 2.0 * smoothstep(4.8, 5.6, T) - 4.0 * smoothstep(8.2, 9.0, T); }
vec2 map(vec3 p) {
  p.y += 0.02 * sin(T * 1.7);
  p.xz *= rot(0.35 * sin(T * 0.7));
  p.xy *= rot(0.08 * sin(T * 1.1));
  float palm = box(p - vec3(0.0, -0.28, 0.0), vec3(0.27, 0.27, 0.085), 0.085);
  palm = melt(palm, ellipsoid(p - vec3(-0.15, -0.36, 0.06), vec3(0.13, 0.2, 0.08)), 0.09); // the ball of the thumb
  palm = melt(palm, limb(p, vec3(0.0, -0.5, 0.0), vec3(0.02, -1.2, -0.02), 0.165, 0.19), 0.12);
  float n = many();
  float nails = 1e3;
  for (int i = 0; i < 9; i++) {
    float f = float(i);
    float on = clamp(n - f, 0.0, 1.0);
    if (on <= 0.0) break;
    float k = n < 1.5 ? 0.5 : f / (n - 1.0); // 0 the thumb, 1 the last one
    float a = mix(1.02, -0.52, k) + 0.05 * sin(T * 2.1 + f * 1.9);
    float len = on * (0.5 + 0.17 * sin(k * PI * 0.86 + 0.42) - 0.12 * step(k, 0.01));
    vec3 from = vec3(mix(-0.24, 0.23, k), mix(-0.3, -0.05, smoothstep(0.0, 0.3, k)), 0.0);
    vec3 dir = vec3(-sin(a), cos(a), 0.0);
    float bend = 0.16 + 0.13 * sin(T * 1.6 + f * 2.4);
    vec3 mid = from + dir * len * 0.52 + vec3(0, 0, 0.03);
    vec3 tip = mid + (dir * cos(bend) + vec3(0, 0, sin(bend))) * len * 0.5;
    float thick = mix(0.072, 0.052, k) * (0.4 + 0.6 * on);
    float finger = melt(limb(p, from, mid, thick * 1.1, thick), limb(p, mid, tip, thick, thick * 0.8), 0.03);
    palm = melt(palm, finger, 0.055);
    nails = min(nails, ellipsoid(p - tip - vec3(0, 0, -thick * 0.62) - dir * 0.01, vec3(thick * 0.6, thick * 0.85, thick * 0.35)));
  }
  float lines = 0.004 * smoothstep(0.02, 0.0, abs(length(p.xy - vec2(-0.3, -0.42)) - 0.24)) + 0.004 * smoothstep(0.016, 0.0, abs(p.y + 0.18 + 0.12 * p.x * p.x * 9.0));
  palm += lines * step(0.0, p.z);
  return near(vec2(palm, 1.0), vec2(nails, 2.0));
}
vec3 film(vec2 p, float t) {
  vec3 eye = vec3(0.0, 0.02, 3.4), d = ray(p, eye, vec3(0.0, -0.14, 0.0), 3.0);
  vec3 l = normalize(vec3(-0.55, 0.75, 0.75));
  vec3 back = mix(vec3(0.98, 0.72, 0.62), vec3(0.45, 0.36, 0.72), smoothstep(-0.9, 1.0, p.y + 0.3 * p.x)); // a studio for hands
  back += 0.2 * exp(-5.0 * dot(p - vec2(-0.2, 0.35), p - vec2(-0.2, 0.35)));
  vec2 h = march(eye, d, 6.0);
  if (h.x < 0.0) return back;
  vec3 q = eye + d * h.x, n = normalAt(q);
  float lit = shadow(q + n * 0.01, l, 7.0, 1.2), ao = open_(q, n);
  vec3 skin = mix(vec3(0.93, 0.62, 0.48), vec3(0.98, 0.5, 0.42), 0.55 * fbm(q * 5.0));
  skin = mix(skin, vec3(1.0, 0.42, 0.34), 0.35 * (1.0 - ao));
  if (h.y > 1.5) skin = vec3(1.0, 0.74, 0.74);
  return shade(skin, n, d, l, lit, ao, h.y > 1.5 ? 0.9 : 0.42, vec3(1.25, 1.1, 0.98), vec3(0.5, 0.44, 0.6));
}`,
};
