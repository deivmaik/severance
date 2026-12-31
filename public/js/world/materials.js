// The surfaces. Floors, walls and ceilings use baked light only, which is the cheapest thing a GPU can draw.
// Furniture uses the standard material, so it sits in the same light as the people.
import * as THREE from 'three';
import { STRIP } from './bake.js';

// The camera's picture (post.js) keeps few bits per colour, blue the fewest. Half a step of noise hides the steps,
// which would otherwise show as faint tinted patches on the large white walls.
const dither = /* glsl */`
  gl_FragColor.rgb *= 1.0 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * vec3(0.016, 0.016, 0.032);`;

/**
 * Furniture. Roughness and metalness come from the vertices (see finish() in geo.js).
 * bake: a small texture of soft shadow, read through uv1.
 * envMap: for things in the corridor, which must mirror white walls and not the green carpet of the rooms.
 */
export function solidMaterial({ map = null, bake = null, bump = 0, envMap = null } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 1, map, envMap,
  });
  if (envMap) { m.envMapIntensity = 0.6; m.defines.IN_HALL = ''; }
  if (bump) { m.bumpMap = map; m.bumpScale = bump; }
  if (bake) m.defines.HAS_BAKE = '';
  m.onBeforeCompile = (s) => {
    s.uniforms.bakeMap = { value: bake };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 surf;
        varying vec2 vSurf;
        #ifdef HAS_BAKE
          attribute vec2 uv1;
          varying vec2 vBake;
        #endif`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vSurf = surf;
        #ifdef HAS_BAKE
          vBake = uv1;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSurf;
        #ifdef HAS_BAKE
          uniform sampler2D bakeMap;
          varying vec2 vBake;
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef HAS_BAKE
          diffuseColor.rgb *= texture2D(bakeMap, vBake).rgb;
        #endif`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        #ifdef IN_HALL
          irradiance = vec3(dot(irradiance, vec3(0.3333)));
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${dither}`);
  };
  return m;
}

/** The laptop: one texture for every part. The body colour comes from the instance and skips keys and glass. */
export function laptopMaterial({ map, mask }) {
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: mask, metalnessMap: mask, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
      diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, smoothstep(0.0, 0.3, texture2D(metalnessMap, vMetalnessMapUv).b));`)
      // Coated glass and matte keys send back far less than a plain polished surface would.
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectSpecular *= mix(0.28, 1.0, metalnessFactor);
        // It stands on a white desk, so what faces down mirrors that and not the green carpet of the shared reflections.
        float down = max(0.0, -inverseTransformDirection(normal, viewMatrix).y);
        reflectedLight.indirectSpecular = mix(vec3(dot(reflectedLight.indirectSpecular, vec3(0.3333))), reflectedLight.indirectSpecular, 0.25) * (1.0 + 1.3 * down);
        reflectedLight.indirectDiffuse = mix(vec3(dot(reflectedLight.indirectDiffuse, vec3(0.3333))), reflectedLight.indirectDiffuse, 0.25);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${dither}`);
  };
  return m;
}

/** Painted walls, ceilings and the panels in them: vertex colour x baked light, with a breath of uneven paint. */
export function shellMaterial(lightMap, cloud) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, lightMap, lightMapIntensity: Math.PI, map: cloud });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      vec2 paint = texture2D(map, vMapUv * 0.31).rg;
      diffuseColor.rgb *= 0.962 + 0.05 * paint.r + 0.026 * paint.g;`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${dither}`);
  };
  return m;
}

const worldVertex = /* glsl */`
  varying vec3 vWorld;
  varying vec2 vLight;
  void main() {
    vec4 w = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    w = modelMatrix * w;
    vWorld = w.xyz;
    vLight = uv;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** Deep green loop pile. The yarn is lit from above; seen at a low angle its bright tips close up. */
export function carpetMaterial(lightMap, pile, cloud) {
  return new THREE.ShaderMaterial({
    uniforms: {
      lightMap: { value: lightMap }, pile: { value: pile }, cloud: { value: cloud },
      yarn: { value: new THREE.Color('#3f604a') }, yarn2: { value: new THREE.Color('#2c4837') }, tips: { value: new THREE.Color('#7c9a80') },
    },
    vertexShader: worldVertex,
    fragmentShader: /* glsl */`
      uniform sampler2D lightMap, pile, cloud;
      uniform vec3 yarn, yarn2, tips;
      varying vec3 vWorld;
      varying vec2 vLight;
      void main() {
        vec3 view = normalize(cameraPosition - vWorld);
        vec4 loop = texture2D(pile, vWorld.xz * 2.5);
        vec2 wear = texture2D(cloud, vWorld.xz * 0.11).rg;
        vec2 tread = texture2D(cloud, vWorld.zx * 0.73).rg;
        vec3 n = normalize(vec3((loop.g - 0.5) * 2.0, 1.25, (loop.b - 0.5) * 2.0));
        // Tips stand in the light, gaps between loops do not.
        float depth = mix(0.36, 1.18, loop.r);
        float side = 0.62 + 0.38 * dot(n, normalize(vec3(0.35, 1.0, 0.25)));
        vec3 color = mix(yarn2, yarn, loop.a * 0.65 + wear.r * 0.5);
        color *= depth * side * (0.9 + 0.13 * wear.r + 0.12 * tread.g);
        float graze = pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0);
        color = mix(color, tips * 0.42, graze * 0.55);
        gl_FragColor = vec4(color * texture2D(lightMap, vLight).rgb, 1.0);
        ${dither}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * The corridor's polished floor. Its reflection is worked out per pixel: follow the mirrored ray to the ceiling,
 * a wall or the end of this simple box and ask what is there. No second scene pass, and it lines up exactly.
 */
export function corridorFloorMaterial({ lightMap, cloud, layout }) {
  const d = layout.dim;
  const count = (side) => layout.rooms.filter((r) => r.side === side).length;
  return new THREE.ShaderMaterial({
    uniforms: {
      lightMap: { value: lightMap }, cloud: { value: cloud },
      half_: { value: d.corridorW / 2 }, high: { value: d.corridorH },
      ends: { value: new THREE.Vector2(layout.corridor.minZ, d.lobbyZ) },
      strip: { value: new THREE.Vector4(STRIP.pitch, STRIP.length / 2, STRIP.width / 2, STRIP.glow) },
      doors: { value: new THREE.Vector4(layout.rooms[0].cz, d.roomD + d.roomGap, count('left'), count('right')) },
      door: { value: new THREE.Vector2(d.doorW / 2, d.doorH) },
    },
    vertexShader: worldVertex,
    fragmentShader: /* glsl */`
      uniform sampler2D lightMap, cloud;
      uniform float half_, high;
      uniform vec2 ends, door;
      uniform vec4 strip, doors;
      varying vec3 vWorld;
      varying vec2 vLight;

      float inside(float d, float size, float blur) { return 1.0 - smoothstep(size - blur, size + blur, abs(d)); }

      // Brightness fades towards the far end, as in the walls.
      float lit(float z) { return 0.3 + 0.7 * smoothstep(ends.x + 0.5, ends.x + 7.5, z); }

      vec3 look(vec3 p, vec3 r, float rough) {
        float up = high / max(r.y, 1e-3);
        float across = (half_ - p.x * sign(r.x)) / max(abs(r.x), 1e-3);
        float along = (r.z < 0.0 ? p.z - ends.x : ends.y - p.z) / max(abs(r.z), 1e-3);
        float t = min(up, min(across, along));
        vec3 q = p + r * t;
        float blur = 0.012 + rough * t;
        if (t == up) {
          float bz = blur / max(r.y, 0.12) * 0.5;
          float dz = (fract((q.z - doors.x) / strip.x) - 0.5) * strip.x;
          float on = mix(inside(dz, strip.y, bz), strip.y * 2.0 / strip.x, clamp(bz / strip.x * 1.6, 0.0, 1.0)) * inside(q.x, strip.z, blur);
          return vec3(mix(0.8, strip.w, on)) * lit(q.z);
        }
        if (t == across) {
          float n = r.x < 0.0 ? doors.z : doors.w;
          float k = clamp(floor((doors.x - q.z) / doors.y + 0.5), 0.0, max(n - 1.0, 0.0));
          float dz = q.z - (doors.x - k * doors.y);
          float wall = (0.98 + 0.12 * smoothstep(0.0, 1.4, q.y)) * (1.0 - 0.3 * exp(-q.y / 0.1));
          vec3 c = vec3(0.985, 1.0, 0.995) * wall * lit(q.z);
          if (n > 0.5) {
            float open = 1.0 - smoothstep(door.y - blur, door.y + blur, q.y);
            float frameTop = 1.0 - smoothstep(door.y + 0.06 - blur, door.y + 0.06 + blur, q.y);
            c = mix(c, vec3(0.03, 0.036, 0.034), inside(dz, door.x + 0.06, blur) * frameTop);
            c = mix(c, vec3(0.42, 0.5, 0.44), inside(dz, door.x - 0.03, blur) * open);
          }
          return c;
        }
        if (r.z < 0.0) return vec3(0.34);
        float steel = inside(q.x, 0.87, blur) * (1.0 - smoothstep(2.2, 2.2 + blur, q.y));
        return mix(vec3(1.0), vec3(0.46, 0.45, 0.42), steel);
      }

      void main() {
        vec3 ray = normalize(vWorld - cameraPosition);
        vec2 wear = texture2D(cloud, vWorld.xz * vec2(0.42, 0.19)).rg;
        vec2 fine = texture2D(cloud, vWorld.xz * 1.9).rg;
        float rough = mix(0.018, 0.075, wear.r * 0.75 + fine.g * 0.25);
        vec3 seen = look(vWorld, vec3(ray.x + (fine.r - 0.5) * 0.006, -ray.y, ray.z), rough);
        float facing = clamp(-ray.y, 0.0, 1.0);
        float mirror = 0.055 + 0.82 * pow(1.0 - facing, 4.0);
        // Cast resin with a trace of fleck, and hair-thin joints.
        vec3 base = vec3(0.735, 0.752, 0.738) * (0.955 + 0.05 * wear.g + 0.04 * fine.g);
        vec2 cell = abs(fract(vec2(vWorld.x / 1.3 + 0.5, (vWorld.z - doors.x) / strip.x)) - 0.5) * vec2(1.3, strip.x);
        vec2 px = fwidth(vWorld.xz);
        float joint = max(1.0 - smoothstep(0.0012, 0.0012 + px.x, cell.x), 1.0 - smoothstep(0.0012, 0.0012 + px.y, cell.y));
        base *= 1.0 - 0.28 * joint * (1.0 - smoothstep(0.004, 0.03, max(px.x, px.y)));
        vec3 color = base * texture2D(lightMap, vLight).rgb * lit(vWorld.z) * (1.0 - mirror) + seen * mirror * (0.93 + 0.07 * wear.g);
        gl_FragColor = vec4(color, 1.0);
        ${dither}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Light hanging in the air around a status lamp, and the pool it throws on the desk. Never drawn when off. */
export function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    // Partly adds and partly covers, so amber still reads as amber in front of a bright white wall.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 tint;   // colour x strength, and how strongly it breathes
      attribute float flat_; // 1 for the pool on the desk
      uniform float time;
      varying vec2 vAt;
      varying vec3 vTint;
      varying float vFlat;
      void main() {
        vec4 centre = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float beat = 0.5 + 0.5 * sin(time * 3.0 + centre.x * 1.7 + centre.z);
        vTint = tint.rgb * mix(1.0, 0.5 + 0.75 * beat * beat, tint.a);
        vAt = uv * 2.0 - 1.0;
        vFlat = flat_;
        if (flat_ > 0.5) {
          gl_Position = projectionMatrix * viewMatrix * (instanceMatrix * vec4(position.x, 0.0, -position.y, 1.0));
        } else {
          vec4 eye = viewMatrix * centre;
          float size = length(instanceMatrix[0].xyz) * 0.55;
          eye.xy += position.xy * size;
          float away = length(eye.xyz);
          eye.xyz *= 1.0 - min(0.65, away * 0.4) / away; // pull it in front of the dividers around it
          gl_Position = projectionMatrix * eye;
        }
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying vec3 vTint;
      varying float vFlat;
      void main() {
        float d = length(vAt);
        float soft = max(0.0, 1.0 - d);
        float a = vFlat > 0.5 ? soft * soft * 0.4 : soft * soft * 0.6 + 0.03 / (d * d * 60.0 + 0.05) * soft;
        gl_FragColor = vec4(vTint * a * 1.15, clamp(a * 1.1, 0.0, 1.0) * max(vTint.r, vTint.b));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Soft dark spots that seat small props and chair castors on what they stand on. */
export function contactMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      varying vec2 vAt;
      void main() {
        vAt = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * viewMatrix * (instanceMatrix * vec4(position, 1.0));
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      void main() {
        float k = max(0.0, 1.0 - dot(vAt, vAt));
        gl_FragColor = vec4(0.0, 0.01, 0.005, k * k * 0.5);
      }`,
  });
}
