// The floor: honed travertine, cut in rings and rays around your chair. Every joint in the room points at where you sit.
// The desk stands on a disc of dark stone, as large as the opening in the roof, still as the water in the garden.
import { HALL, GARDEN, SEAT, PASSAGE, OCULUS } from '../plan.js';
import { surface } from '../surface.js';
import { mirror, mirrorAt } from '../mirror.js';
import { finish, merge } from '../../world/geo.js';
import { sheet, sweep } from './shapes.js';

/** The dark disc under the desk, with a line of bronze around it. */
const DISC = OCULUS.r;
/** The square the floor's light is stored for (see hall/light.js): x and z of its corner, and its side. */
export const FLOOR_MAP = { x: -16.2, z: -26.2, side: 32.4, px: 512 };

const f = (v) => v.toFixed(4);

/** Rings of 1.5 m. The rays double where the slabs would get too long. */
const slabs = /* glsl */`
  varying vec3 vAt;
  // xy: where to look in the stone, zw: distance to the nearest ring joint and ray joint in metres; tone: this slab's own shade
  vec4 slabAt(vec2 p, out vec3 tone, out mat2 turn) {
    vec2 c = p - vec2(${f(SEAT.x)}, ${f(SEAT.z)});
    float r = length(c), a = atan(c.x, c.y) / 6.2831853 + 0.5;
    float ring = floor(r / 1.5);
    float n = ring < 1.0 ? 1.0 : ring < 2.0 ? 8.0 : ring < 4.0 ? 16.0 : ring < 8.0 ? 32.0 : 64.0;
    float ray = floor(a * n);
    vec3 h = fract(sin(vec3(ring * 12.99 + ray * 78.23, ring * 39.35 + ray * 11.13, ring * 73.16 + ray * 52.24)) * 43758.5453);
    float mid = (ray + 0.5) / n * 6.2831853 - 3.14159265; // the bands of a slab run across the ray, straight
    vec2 out_ = vec2(sin(mid), cos(mid));
    turn = mat2(out_.y, out_.x, -out_.x, out_.y);
    vec2 local = vec2(dot(c, vec2(out_.y, -out_.x)), dot(c, out_));
    if (h.z > 0.5) { local = -local; turn = -turn; }
    tone = h;
    float dr = min(r - ring * 1.5, (ring + 1.0) * 1.5 - r);
    float da = n < 2.0 ? 9.0 : min(fract(a * n), 1.0 - fract(a * n)) / n * 6.2831853 * r;
    return vec4(local / 2.2 + h.xy * 7.0, dr, da);
  }
  float line(float d, float w, float px) { return clamp((w - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px); }`;

/** Let a material of surface() shine like honed stone: it looks into the mirror. */
function polish(m) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    base(s);
    Object.assign(s.uniforms, { mirrorPicture: mirror.picture, toMirror: mirror.toPicture, mirrorThere: mirror.there });
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${mirrorAt}`)
      .replace('#include <lights_fragment_end>', `{
          vec4 seen = mirrorAt(vAt, normalize(vAt - cameraPosition), mirrorNormal, material.roughness);
          vec3 warm = mix(vec3(dot(seen.rgb, vec3(0.25, 0.6, 0.15))), seen.rgb, mirrorColor) * vec3(1.04, 1.0, 0.91); // stone takes the blue out of the sky
          radiance = mix(radiance, warm, seen.a);
        }
        #include <lights_fragment_end>`)
      .replace('void main() {', 'vec3 mirrorNormal = vec3(0.0, 1.0, 0.0);\nfloat mirrorColor = 0.5;\nvoid main() {');
  };
  return m;
}

/** The dark stone of the passage. */
export function passageMaterial(stone) {
  const m = polish(surface({ map: stone }));
  m.customProgramCacheKey = () => 'upstairs passage floor';
  return m;
}

/** The floor of the hall. */
export function floorMaterial(stone) {
  const m = polish(surface({ map: stone }));
  const base = m.onBeforeCompile;
  m.userData.light = { value: null };
  m.userData.hasLight = { value: 0 };
  m.onBeforeCompile = (s) => {
    base(s);
    s.uniforms.floorLight = m.userData.light;
    s.uniforms.hasFloorLight = m.userData.hasLight;
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vAt;', `${slabs}
        uniform sampler2D floorLight;
        uniform float hasFloorLight;
        float joint;
        const vec3 DARK_STONE = vec3(0.145, 0.12, 0.098);`)
      .replace('#include <map_fragment>', `
        vec3 tone; mat2 turn;
        vec4 cut = slabAt(vAt.xz, tone, turn);
        vec2 dx = turn * dFdx(vAt.xz) / 2.2, dy = turn * dFdy(vAt.xz) / 2.2;
        vec4 grain = textureGrad(map, cut.xy, dx, dy);
        float px = length(vec2(length(dFdx(vAt.xz)), length(dFdy(vAt.xz)))) * 0.75;
        joint = max(line(cut.z, 0.0016, px), line(cut.w, 0.0016, px));
        diffuseColor.rgb *= grain.rgb * (0.9 + 0.14 * tone.x) * mix(vec3(1.0), vec3(1.03, 1.0, 0.94), tone.y);
        diffuseColor.rgb *= 1.0 - 0.62 * joint;
        float inDisc = smoothstep(0.004, -0.004, length(vAt.xz - vec2(${f(SEAT.x)}, ${f(SEAT.z)})) - ${f(DISC)});
        diffuseColor.rgb *= mix(vec3(1.0), DARK_STONE, inDisc);
        mirrorColor -= 0.3 * inDisc; // on dark stone nothing else would be seen of it
        mirrorNormal = normalize(vec3((tone.x - 0.5) * 0.007, 1.0, (tone.z - 0.5) * 0.007)); // no two slabs lie quite the same`)
      .replace('float roughnessFactor = vSurf.x;', 'float roughnessFactor = mix(0.8, vSurf.x * (1.0 - 0.62 * inDisc) + 0.05 * (tone.z - 0.5), grain.a * (1.0 - joint));')
      .replace('vec4 bounced = vLit;', `vec4 bounced = vLit;
        if (hasFloorLight > 0.5) bounced = vec4(texture2D(floorLight, (vAt.xz - vec2(${f(FLOOR_MAP.x)}, ${f(FLOOR_MAP.z)})) / ${f(FLOOR_MAP.side)}).rgb, 0.0);`);
  };
  m.customProgramCacheKey = () => 'upstairs floor';
  return m;
}

/** Where the hall's stone ends towards the garden, by angle around the garden's middle. */
const rim = (a, grow = 0) => [GARDEN.x + Math.sin(a) * (GARDEN.rx + grow), GARDEN.z - Math.cos(a) * (GARDEN.rz + grow)];

export function floorGeometry() {
  // From the garden's edge out to behind the wall, also where its outer leaf swings out (BLADE in wall.js).
  const R = HALL.r + 1.3;
  return finish(sheet(128, 6, (u, v) => {
    const a = u * Math.PI * 2;
    const [x0, z0] = rim(a, 0.012);
    // Along the ray from the middle of the garden to the wall.
    const dx = Math.sin(a);
    const dz = -Math.cos(a);
    const ox = GARDEN.x - HALL.x;
    const oz = GARDEN.z - HALL.z;
    const b = ox * dx + oz * dz;
    const far = -b + Math.sqrt(b * b - (ox * ox + oz * oz - R * R));
    return [x0 + (GARDEN.x + dx * far - x0) * v, 0, z0 + (GARDEN.z + dz * far - z0) * v];
  }), { color: '#dfdfe3', rough: 0.24 });
}

/** Bronze: the edge of the garden, standing in the ground like a cut, and the ring around the desk. */
export function floorBronze() {
  const bronze = { color: '#b98a58', rough: 0.42, metal: 0.8 };
  const n = 128;
  const band = (inner, outer, y0, y1) => sheet(n, 1, (u, v) => {
    const a = u * Math.PI * 2;
    const [x, z] = rim(a, inner + (outer - inner) * v);
    return [x, y0 + (y1 - y0) * v, z];
  });
  const parts = [band(0, 0.012, 0.004, 0.004), band(0, 0, -0.32, 0.004), band(0.012, 0.012, 0.004, -0.01)];
  parts.push(...sweep(SEAT.x, SEAT.z, [[DISC - 0.009, 0.0012], [DISC + 0.009, 0.0012]], 0, Math.PI * 2, 160));
  return merge(parts.map((g) => finish(g, bronze)));
}

/** The dark stone you arrive on. Fine enough for the light that lies along its edges. */
export function passageFloor(edges) {
  const z0 = PASSAGE.to + 0.24;
  const z1 = PASSAGE.from + 0.02;
  return finish(sheet(edges.length - 1, 40, (u, v, i) => [edges[i], 0.0004, z1 + (z0 - z1) * v]), { color: '#7d6f62', rough: 0.13 });
}
