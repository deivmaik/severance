// surface() with something added for the garden: relief from a tiling picture seen from three sides, so that round stones
// need no unwrapping, leaves in the wind, and leaf shadows that breathe. All shapes of the garden stand in world
// coordinates, so a position in the shape is a position in the room.
import { surface } from '../surface.js';

/** What all moving things in the garden share. `time` stands still for people who asked for less motion. */
export const air = { time: { value: 0 } };

/**
 * GLSL: the shade of leaves on the ground. The sun is not a point, so the edge of a shadow that fell four metres is a few
 * centimetres wide. Sixteen looks at the shadow map, always in the same pattern, draw it without grain. surface() asks
 * only where the sun can reach at all, so the rest of the garden does not pay for it.
 */
const LEAF_SHADE = /* glsl */`
  float leafShade(sampler2DShadow map, vec2 size, float strength, float bias, float radius, vec4 c) {
    c.xyz /= c.w;
    c.z += bias;
    if (min(c.x, c.y) < 0.0 || max(c.x, c.y) > 1.0) return 1.0;
    float sum = 0.0;
    for (int i = 0; i < 16; i++) {
      float a = float(i) * 2.3999632;
      sum += texture(map, vec3(c.xy + vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 16.0) * 6.0 / size, c.z));
    }
    return sum / 16.0;
  }`;

/**
 * uniforms: more inputs. vertex, head: declarations. place: runs where the vertex is put on the screen (`moved` may be changed).
 * color: may change diffuseColor. normal: may change `normal`. light: may add to outgoingLight. drift: leaf shadows breathe. leafy: thin enough
 * for the light of the room to come through.
 */
export function weave(name, options, { uniforms = {}, vertex = '', head = '', place = '', color = '', normal = '', light = '', drift = false, leafy = false }) {
  const m = surface(options);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    base(s, renderer);
    Object.assign(s.uniforms, uniforms, { time: air.time });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float time;
        varying vec3 vOut;
        ${vertex}`)
      .replace('#include <project_vertex>', `vOut = objectNormal;
        vec3 moved = transformed;
        ${place}
        vec4 mvPosition = modelViewMatrix * vec4(moved, 1.0);
        gl_Position = projectionMatrix * mvPosition;`)
      // Only the shade of the crown breathes, and only by a centimetre: the picture of the sun's shadow is never redrawn.
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
        ${drift ? `#if NUM_SPOT_LIGHT_COORDS > 0
          {
            vec2 q = transformed.xz;
            float under = 0.0014 * exp(-0.12 * dot(q - vec2(-1.6, -6.5), q - vec2(-1.6, -6.5)));
            vSpotLightCoord[0].xy += vSpotLightCoord[0].w * under * vec2(sin(time * 0.62 + q.x * 1.9 + q.y * 0.7) + 0.4 * sin(time * 1.7 + q.y * 4.0), cos(time * 0.5 + q.y * 2.1) + 0.4 * sin(time * 1.4 + q.x * 3.6));
          }
        #endif` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float time;
        varying vec3 vOut;`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
        ${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${color}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${normal}`)
      .replace('#include <opaque_fragment>', `${light}
        #include <opaque_fragment>`);
    if (leafy) s.fragmentShader = s.fragmentShader.replace('vec4 bounced = vLit;', 'vec4 bounced = vLit * vec4(1.45, 1.5, 1.2, 1.0);'); // it comes through from the other side too
    if (drift) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
          ${LEAF_SHADE}`)
        .replace('getShadow( spotShadowMap[ i ]', 'leafShade( spotShadowMap[ i ]');
    }
  };
  m.customProgramCacheKey = () => `garden-${name}`;
  return m;
}

/** GLSL: the picture `t` at `k` repeats per metre, laid on from three sides. `bend` turns its slope into a normal. */
export const THREE_SIDES = /* glsl */`
  vec4 sides(sampler2D t, vec3 p, vec3 n, float k, out vec3 slope) {
    vec3 w = pow(abs(n), vec3(5.0));
    w /= w.x + w.y + w.z;
    vec4 a = texture2D(t, p.zy * k), b = texture2D(t, p.xz * k), c = texture2D(t, p.xy * k);
    slope = w.x * vec3(0.0, a.y - 0.5, a.x - 0.5) + w.y * vec3(b.x - 0.5, 0.0, b.y - 0.5) + w.z * vec3(c.x - 0.5, c.y - 0.5, 0.0);
    return a * w.x + b * w.y + c * w.z;
  }
  vec3 bend(vec3 n, vec3 slope, float k) { return normalize(mat3(viewMatrix) * normalize(n + slope * 2.0 * k)); }`;
