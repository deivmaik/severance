// All fake videos. Each is one file in clips/, see lens.js for how they are made and /dev/reels.html to look at one.
const NAMES = ['fingers', 'glass-kiwi', 'spaghetti', 'cat-diving', 'capybara', 'podcast', 'gym', 'bunnies', 'bigfoot', 'bread-car', 'flamingo', 'split-story', 'office-dance'];
export async function loadClips() {
  const got = await Promise.allSettled(NAMES.map((name) => import(`./clips/${name}.js`)));
  return got.flatMap((r, i) => (r.status === 'fulfilled' ? [r.value.default] : (console.error(NAMES[i], r.reason), []))); // one that is missing is not missed
}

const minutes = (s) => (s < 90 ? 'a minute' : `${Math.round(s / 60)} minutes`);
/** The one that comes in between. words(office): what it says, about you and about the people downstairs. */
export const nudge = {
  id: 'nudge',
  user: 'slopstagram',
  caption: 'We care about your time. That is why we take it.',
  sound: 'Original audio · concerned silence',
  likes: '3',
  comments: [['real_human_77', 'no'], ['scroll.officer', 'he will keep going, they always do'], ['your.garden', 'I am right behind you'], ['sleep.app', 'hello?']],
  seconds: 8,
  words: ({ since, working, done }) => [
    [0.3, 2.6, `You have been here for ${minutes(since)}`],
    [2.8, 5.2, done ? `${done} of your agents ${done === 1 ? 'is' : 'are'} done` : working ? `${working} agent${working === 1 ? ' is' : 's are'} working for you` : 'Nobody is working at all'],
    [5.4, 7.8, 'Swipe to feel nothing again'],
  ],
  glsl: /* glsl */`
vec3 film(vec2 p, float t) {
  float a = 0.0;
  vec2 q = p * 1.3;
  for (int i = 0; i < 3; i++) { float f = float(i); q += 0.35 * vec2(sin(q.y * 1.7 + t * 0.785 + f), cos(q.x * 1.9 - t * 0.785 + f * 2.0)); }
  vec3 c = mix(vec3(0.16, 0.12, 0.42), vec3(0.75, 0.22, 0.5), smoothstep(-1.2, 1.2, q.x + q.y));
  c = mix(c, vec3(1.0, 0.62, 0.3), smoothstep(0.4, 1.9, q.y - q.x * 0.4));
  float hand = t * PI * 0.25; // a clock without numbers
  vec2 o = p - vec2(0.0, 0.34);
  float ring = abs(length(o) - 0.26) - 0.014;
  float one = capsule(vec3(o, 0.0), vec3(0.0), vec3(sin(hand * 12.0) * 0.19, cos(hand * 12.0) * 0.19, 0.0), 0.011);
  float two = capsule(vec3(o, 0.0), vec3(0.0), vec3(sin(hand) * 0.12, cos(hand) * 0.12, 0.0), 0.015);
  return mix(c, vec3(1.6), smoothstep(0.006, -0.006, min(ring, min(one, two))));
}`,
};
