// The material almost everything upstairs is made of. Colour, roughness and metalness come from the vertices (finish()
// in world/geo.js), so one piece of furniture is one mesh. A vertex colour above 1.3 glows by itself: that is how lamps are
// made. Direct sun is real time with one shadow map. Everything the sun and the sky bounce around the room is worked out
// beforehand (tools/bake-upstairs.mjs) and arrives per vertex in `lit`.
import * as THREE from 'three';
import { ELEVATOR, HALL, OCULUS, PASSAGE, SUN } from './plan.js';

const f = (v) => v.toFixed(5);

/** Where the picture of the room for reflections is taken from. */
export const PROBE = { x: 0.6, y: 1.5, z: -11 };
/** The ring around the opening in the roof is a tube: light has to pass its lower and its upper edge. */
export const RING = { y0: OCULUS.y - 0.3, y1: OCULUS.y + 1.25, r: OCULUS.r, wall: 0.24 };

/** GLSL: how much of the sun's disc a point sees past the ring. The edge gets softer the further the light has travelled. */
export const sunGate = /* glsl */`
  float sunEdge(vec3 p, float y) {
    float t = (y - p.y) / ${f(-SUN.y)};
    vec2 q = p.xz - vec2(${f(SUN.x)}, ${f(SUN.z)}) * t - vec2(${f(OCULUS.x)}, ${f(OCULUS.z)});
    float w = 0.004 + 0.0055 * max(t, 0.0);
    if (p.y > y) q = p.xz - vec2(${f(OCULUS.x)}, ${f(OCULUS.z)}); // already in the ring
    return 1.0 - smoothstep(${f(RING.r)} - w, ${f(RING.r)} + w, length(q));
  }
  float sunGate(vec3 p) { return p.y > ${f(RING.y1)} ? 0.0 : sunEdge(p, ${f(RING.y0)}) * sunEdge(p, ${f(RING.y1)}); }`;

/** GLSL: which way to look in the picture of the room so that a reflection at p lands on the right spot of wall, floor or roof. */
export const roomMirror = /* glsl */`
  vec3 roomDirection(vec3 p, vec3 d) {
    vec2 c = p.xz - vec2(${f(HALL.x)}, ${f(HALL.z)});
    float a = dot(d.xz, d.xz) + 1e-5;
    float b = dot(c, d.xz);
    float k = b * b - a * (dot(c, c) - ${f(HALL.r * HALL.r)});
    float t = (-b + sqrt(max(k, 0.0))) / a;
    t = min(t, ((d.y > 0.0 ? 6.4 : -0.02) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y));
    return p + d * max(t, 0.05) - vec3(${f(PROBE.x)}, ${f(PROBE.y)}, ${f(PROBE.z)});
  }
  /** From the passage you see the hall only through its mouth: how much of a reflection goes out there. */
  float throughMouth(vec3 p, vec3 d, float rough) {
    if (d.z > -0.01 || p.z > ${f(ELEVATOR.from)}) return 0.0;
    float t = (${f(HALL.z + HALL.r - 0.1)} - p.z) / d.z;
    vec2 q = p.xy + d.xy * t;
    float w = 0.02 + 0.5 * rough * rough * t; // rough stone smears it, more so further away
    return smoothstep(-w, w, ${f(PASSAGE.half)} - abs(q.x)) * smoothstep(-w, w, ${f(PASSAGE.h)} - q.y) * smoothstep(-w, w, q.y);
  }`;

/** GLSL: three's lights, with the sun cut off where the ring keeps it out. It needs sunGate, and vAt: where the point is. */
export const sunLights = THREE.ShaderChunk.lights_fragment_begin
  .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', `getSpotLightInfo( spotLight, geometryPosition, directLight );
    float gate = sunGate(vAt);
    directLight.color *= gate;
    directLight.visible = directLight.visible && gate > 0.0;`)
  .replace(/(vSpotLightCoord\[ i \] \) : 1\.0;\s*#endif)/, `$1
    #ifdef THROUGH
      reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb * vec3(1.2, 1.25, 0.5)) * directLight.color * max(0.0, dot(-geometryNormal, directLight.direction)) * THROUGH;
    #endif`);

/**
 * map, normalMap: repeat over uv. through: light that comes through leaves and thin cloth, 0..1. sheen: the pale rim of
 * wool and boucle, 0..1. env: strength of reflections.
 * A geometry with a `lit` attribute (four floats: irradiance / PI, then 0) uses it in place of the room's general light.
 */
export function surface({ map = null, normalMap = null, normalScale = 1, through = 0, sheen = 0, side = THREE.FrontSide, alphaTest = 0, env = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, map, normalMap, side, alphaTest });
  if (normalMap) m.normalScale.set(normalScale, normalScale);
  m.envMapIntensity = env;
  if (through) m.defines.THROUGH = through.toFixed(3);
  if (sheen) m.defines.SHEEN = sheen.toFixed(3);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 surf;
        attribute vec4 lit; // a shape without it reads (0, 0, 0, 1)
        varying vec2 vSurf;
        centroid varying vec4 vLit; // centroid: at the rim of a thin edge it would otherwise be read outside the shape and flash
        varying vec3 vAt;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vSurf = surf;
        vLit = lit;
        vec4 at = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        vAt = (modelMatrix * at).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSurf;
        centroid varying vec4 vLit;
        varying vec3 vAt;
        ${sunGate}
        ${roomMirror}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (max(vColor.r, max(vColor.g, vColor.b)) > 1.3) { totalEmissiveRadiance += diffuseColor.rgb; diffuseColor.rgb = vec3(0.0); }`)
      .replace('#include <lights_fragment_begin>', sunLights)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec4 bounced = vLit;
        if (bounced.w < 0.5) {
          // It says how much arrives, not from where. Most of it comes from the opening in the roof, so what is small and
          // raised (grain, cushions of moss, bark) is lit from there: without this it would be flat in the shade.
          vec3 above = normalize((viewMatrix * vec4(${f(OCULUS.x)}, ${f(OCULUS.y - 1.5)}, ${f(OCULUS.z)}, 1.0)).xyz + vViewPosition);
          irradiance = bounced.rgb * PI * clamp(1.0 + 1.1 * dot(geometryNormal - nonPerturbedNormal, above), 0.3, 1.9);
        }
        #ifdef ENVMAP_TYPE_PMREM
          vec3 mirrored = reflect(-geometryViewDir, geometryNormal);
          mirrored = normalize(mix(mirrored, geometryNormal, pow4(material.roughness)));
          mirrored = transformDirectionByInverseViewMatrix(mirrored, viewMatrix);
          radiance = textureLod(envMap, envMapRotation * roomDirection(vAt, mirrored), roughnessToMip(material.roughness)).rgb * envMapIntensity;
          if (bounced.w < 0.5) radiance = vAt.z > ${f(PASSAGE.to + 0.24)}
            // Passage and elevator mirror their own light, and at the end of the passage a calm picture of the hall.
            ? mix(bounced.rgb, radiance / (1.0 + radiance), throughMouth(vAt, mirrored, material.roughness))
            : radiance * clamp(dot(bounced.rgb, vec3(1.3)) + 0.05, 0.0, 1.0); // dark corners do not mirror a bright room
        #endif
        #ifdef SHEEN
          reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * mix(diffuseColor.rgb, vec3(1.0), 0.35) * SHEEN * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
        #endif`)
      // Half a step of noise: the camera's picture (post.js) keeps few bits per colour.
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb *= 1.0 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * vec3(0.016, 0.016, 0.032);`);
  };
  return m;
}
