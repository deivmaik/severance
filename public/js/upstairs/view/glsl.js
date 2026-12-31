// Shader text shared by everything outside the window: the air, the sky, and the sea of clouds.
import { CITY_SUN, CLOUD_SUN, SUNLIGHT, SKYLIGHT, CLOUDLIGHT } from './light.js';

const v3 = (a) => `vec3(${a.map((n) => n.toFixed(5)).join(', ')})`;

/** The clouds lie between these heights, in metres from our floor. */
export const DECK = { top: -16, high: -22, low: -108, deep: -124, tile: 2300 };
/** The part of the world that ground.js paints: where towers push the clouds up and where their shadows fall. */
export const GROUND = { x: -1100, z: -2100, size: 2200 };

export const LIGHT = /* glsl */`
  const vec3 SUN = ${v3(CITY_SUN)};
  const vec3 LOW_SUN = ${v3(CLOUD_SUN)};
  const vec3 SUNLIGHT = ${v3(SUNLIGHT)};
  const vec3 SKYLIGHT = ${v3(SKYLIGHT)};
  const vec3 CLOUDLIGHT = ${v3(CLOUDLIGHT)};
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // The bare sky, and the colour that far things fade into. Pale and warm at the horizon, deep above.
  vec3 air(vec3 d) {
    float y = max(d.y, 0.0);
    vec3 low = mix(vec3(0.50, 0.585, 0.68), vec3(0.64, 0.625, 0.61), smoothstep(-0.7, 0.8, d.x));
    vec3 c = mix(low, vec3(0.255, 0.42, 0.665), 1.0 - exp(-y * 7.0));
    return mix(c, vec3(0.05, 0.135, 0.345), 1.0 - exp(-y * 2.1));
  }`;

/**
 * Depth for things that stand outside. The camera's far plane is 400 m or less, the city is 3 km deep: beyond 40 m the
 * depth goes on towards 1 without ever reaching it, and it meets the camera's own depth at 40 m.
 */
export const PLACE = /* glsl */`
  vec4 place(vec3 world) {
    vec4 c = projectionMatrix * viewMatrix * vec4(world, 1.0);
    float at40 = (projectionMatrix[3][2] - 40.0 * projectionMatrix[2][2]) / 40.0;
    c.z = c.w - (1.0 - at40) * 40.0;
    return c;
  }`;

export const CLOUDS = /* glsl */`
  uniform sampler2D deck;    // r: height of the cloud tops, g: sun that reaches them, b: open sky above them
  uniform sampler3D puffs;   // r: fine round billows, g: larger ones
  uniform sampler2D ground;  // r: clouds pushed up around a tower, g: 1 minus the shadow of the towers
  uniform float time;
  const float TOP = ${DECK.top.toFixed(1)};
  const float DEEP = ${DECK.deep.toFixed(1)};
  const float LOW = ${DECK.low.toFixed(1)};
  const float HIGH = ${DECK.high.toFixed(1)};
  const float ROUGH = 10.0; // how far the fine billows stick out, in metres
  const vec3 ABYSS = vec3(0.25, 0.32, 0.45); // the shade between two heads of cloud

  /**
   * Walk along the view ray through the sea of clouds, at most to \`far\` metres. Returns the light it adds and how much it
   * hides. \`at\` is how far away the visible cloud is. Tower walls call this too, so clouds lie in front of their feet.
   */
  vec4 clouds(vec3 eye, vec3 ray, float far, float noise, out float at) {
    at = far;
    if (ray.y > -0.001) return vec4(0.0);
    float t = max((TOP - eye.y) / ray.y, 1.0);
    float end = (DEEP - eye.y) / ray.y;
    if (t >= far) return vec4(0.0);
    vec3 light = vec3(0.0);
    float clear = 1.0;
    float seen = 0.0;
    float coarse = t * 0.04;
    float fine = 0.0;   // 0 while still above the clouds
    float until = 0.0;  // stay with small steps at least up to here
    float last = 0.0;   // how deep inside we were one step ago, and how long that step was
    float went = 0.0;
    t += coarse * noise;
    for (int i = 0; i < 60; i++) {
      if (t > min(far, end) || clear < 0.02) break;
      vec3 p = eye + ray * t;
      float lod = log2(max(1.0, (fine > 0.0 ? fine : coarse * 0.5) * ${(1024 / DECK.tile / 2).toFixed(4)}));
      vec3 d = textureLod(deck, (p.xz + time * vec2(-2.2, 1.1)) / ${DECK.tile.toFixed(1)}, lod).rgb;
      float above = p.y - mix(LOW, HIGH, d.r);
      if (above > ROUGH + 8.0 && t > until) {
        fine = 0.0;
        coarse = max((above - ROUGH - 8.0) / (1.5 - ray.y), t * 0.035);
        t += coarse;
        continue;
      }
      if (fine == 0.0) { // just went in: take the last step again in small ones
        until = t;
        last = -1e3;
        fine = max(1.2, coarse * 0.16);
        t -= coarse * 0.9 - fine * noise;
        continue;
      }
      vec2 g = textureLod(ground, (p.xz - vec2(${GROUND.x.toFixed(1)}, ${GROUND.z.toFixed(1)})) / ${GROUND.size.toFixed(1)}, 0.0).rg;
      above -= g.r * 8.0;
      vec3 q = (p + time * vec3(-2.9, -0.5, 1.3)) / 150.0;
      float fade = log2(max(1.0, fine * 0.43));
      float puff = textureLod(puffs, q, fade).r;
      if (t < 500.0) puff += (textureLod(puffs, q * 3.7, 0.0).r - 0.5) * 0.34 * smoothstep(500.0, 200.0, t);
      float inside = (puff - 0.5) * 2.0 * ROUGH - above;
      // The part of the last step that lay inside, and how deep it was on average. Without this the edges break up into dots.
      float deep = max(inside, 0.0);
      float part = inside > 0.0 && last > 0.0 ? 1.0 : abs(inside - last) > 0.0 ? max(inside, last) / abs(inside - last) : 0.0;
      float mass = went * (part >= 1.0 ? 0.5 * (inside + last) : max(part, 0.0) * 0.5 * max(inside, last));
      if (mass > 0.0) {
        // Towards the sun: how much cloud is in the way right here. The large shadows are in the deck already.
        float toSun = deep + (textureLod(puffs, q + LOW_SUN * 0.055, fade).r - puff) * 2.0 * ROUGH - 1.2;
        float crease = smoothstep(0.1, 0.75, puff);
        float sun = exp(-max(toSun, 0.0) * 0.27) * mix(0.55, 1.0, crease) * d.g * g.g;
        float sky = d.b * exp(-deep * 0.06) * mix(0.55, 1.0, crease);
        vec3 c = SUNLIGHT * 0.98 * sun + mix(vec3(0.085, 0.12, 0.2), vec3(0.23, 0.295, 0.42), sky);
        float hide = 1.0 - exp(-mass * 0.06);
        light += clear * hide * c;
        seen += clear * hide * t;
        clear *= 1.0 - hide;
      }
      last = inside;
      went = (inside > 0.0 ? fine : max(fine, -inside * 0.5)) * (0.84 + 0.32 * fract(noise + float(i) * 0.618)); // uneven steps, or contour lines show
      t += went;
      if (t > until) fine *= 1.12;
    }
    float hidden = 1.0 - clear;
    if (t < far || far > end) { light += clear * ABYSS; seen += clear * min(t, end); hidden = 1.0; } // only more cloud down there
    if (hidden > 0.001) at = seen / hidden;
    return vec4(light, hidden);
  }

  /** How much of a thing t metres away comes through the air. The air is thicker down at the clouds. */
  float through(vec3 eye, vec3 ray, float t) {
    float y1 = eye.y + ray.y * t;
    float mist = exp(-max(y1 + 26.0, 0.0) / 22.0) * 0.5;
    return exp(-pow(t / 1900.0, 1.3) - t * 0.0006 * mist);
  }`;

export const SKY = /* glsl */`
  uniform sampler2D banks; // far clouds, painted once: half a turn, then it repeats. Colour times opacity, opacity.
  vec3 heaven(vec3 d) {
    vec2 at = vec2(atan(d.x, -d.z) / 3.14159265 + 0.5 + time * 0.000012, sqrt(max(d.y, 0.0)));
    vec4 b = textureLod(banks, at, 0.0);
    return air(d) * (1.0 - b.a) + b.rgb;
  }`;
