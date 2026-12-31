// The skin of the city: storeys, fins, glass that mirrors the sky, leaves on the terraces, and the air in between.
// Every line is averaged over the width of a pixel, so far walls turn calm instead of flickering.
import * as THREE from 'three';
import { LIGHT, PLACE, CLOUDS, SKY } from './glsl.js';

export function facade(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    alphaToCoverage: true, // ragged edges of leaves, smoothed by the 4x picture
    vertexShader: /* glsl */`
      attribute vec3 tint;
      attribute vec4 look;
      attribute vec2 shade;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying vec2 vUv;
      varying vec4 vLook;
      varying vec2 vShade;
      ${PLACE}
      void main() {
        vWorld = position; vNormal = normal; vTint = tint; vUv = uv; vLook = look; vShade = shade;
        gl_Position = place(position);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vTint;
      varying vec2 vUv;
      varying vec4 vLook; // glass, fin, slab, kind
      varying vec2 vShade; // sun that reaches this spot, open sky around it
      ${LIGHT} ${CLOUDS} ${SKY}

      // Share of a pixel that lies on a stripe of this width. One stripe per unit.
      float stripe(float x, float width, float pixel) {
        float w = max(pixel, 1e-4);
        vec2 e = vec2(x - 0.5 * w, x + 0.5 * w);
        vec2 s = floor(e) * width + min(fract(e), width);
        return clamp((s.y - s.x) / w, 0.0, 1.0);
      }
      float chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 around(vec3 n) { return mix(CLOUDLIGHT, SKYLIGHT, 0.5 + 0.5 * n.y); }
      // What glass sees: the sky in its own direction (the south looks like the north), or the sunlit clouds below.
      vec3 mirror(vec3 r) {
        vec3 up = heaven(normalize(vec3(r.x, max(r.y, 0.0) + 0.12, -abs(r.z))));
        float warm = pow(max(dot(r, normalize(vec3(SUN.x, 0.2, SUN.z))), 0.0), 3.0); // the bright side of the sky, around the sun
        up = mix(up, vec3(1.02, 0.82, 0.6), warm * 0.6);
        return mix(vec3(0.5, 0.53, 0.6), up, smoothstep(-0.2, 0.05, r.y));
      }

      void main() {
        vec3 to = vWorld - cameraPosition;
        float away = length(to);
        vec3 ray = to / away;
        vec3 n = normalize(vNormal);
        float facing = max(dot(-ray, n), 0.0);
        float ndl = max(dot(n, SUN), 0.0) * vShade.x;
        vec3 c;
        float solid = 1.0;
        if (vLook.w < 0.5) {
          vec2 pixel = fwidth(vUv);
          vec3 side = normalize(vec3(n.z, 0.0, -n.x) + 1e-5);
          float slant = dot(ray, side) / max(facing, 0.12);
          float slab = stripe(vUv.y, vLook.z, pixel.y);
          // Fins stand out from the wall: seen from the side they close, and the sun draws their shadow on the glass.
          float fin = vLook.y > 0.0 ? stripe(vUv.x, clamp(vLook.y * (1.0 + 2.2 * abs(slant)), 0.0, 0.92), pixel.x) : 0.0;
          float drop = stripe(vUv.y + 0.2, 0.2, pixel.y) * smoothstep(0.03, 0.13, vLook.z); // under each floor edge that stands out
          float glass = vLook.x * (1.0 - slab) * (1.0 - fin);
          vec3 stone = vTint * (SUNLIGHT * ndl * (1.0 - 0.45 * drop * (1.0 - slab)) + around(n) * vShade.y);
          c = stone;
          if (glass > 0.001) {
            // Every pane hangs a hair out of line, so each mirrors another bit of sky.
            vec2 pane = floor(vUv);
            float near = 1.0 - smoothstep(0.12, 0.6, max(pixel.x, pixel.y));
            vec3 tilt = (vec3(chance(pane), chance(pane + 7.1), chance(pane + 3.7)) - 0.5) * 0.022 * near;
            vec3 r = reflect(ray, normalize(n + tilt));
            float bounce = 0.3 + 0.7 * pow(1.0 - facing, 5.0);
            float room = mix(0.5, chance(pane + 1.7), near);
            vec3 inside = mix(vec3(0.022, 0.036, 0.05), vec3(0.12, 0.088, 0.056), pow(room, 4.0)) * (0.6 + 0.5 * vShade.y);
            vec3 pane_ = mix(inside, mirror(r) * (0.55 + 0.45 * vShade.y), bounce) * (1.0 - 0.3 * drop);
            pane_ += SUNLIGHT * pow(max(dot(r, SUN), 0.0), 90.0) * 1.3 * vShade.x;
            c = mix(stone, pane_, glass);
          }
        } else if (vLook.w < 1.5) {
          // Leaves: bunches with dark gaps between them, and an outline that frays.
          float soft = max(0.0, log2(away / 110.0));
          float bunch = textureLod(puffs, vWorld / 6.5 + vUv.x, soft).b;
          float leaf = textureLod(puffs, vWorld / 2.1 + vUv.x, soft + 0.5).b;
          float clump = clamp((bunch * 0.5 + leaf * 0.5 - 0.5) * 2.6 + 0.5, 0.0, 1.0);
          float crown = vUv.y; // 0 on lawns
          float sun = clamp(dot(normalize(n + (clump - 0.5) * vec3(0.5, 0.9, 0.5)), SUN) * 0.8 + 0.2, 0.0, 1.0) * vShade.x;
          float lit = mix(0.8, 0.12 + 1.15 * clump * clump, crown);
          c = vTint * (SUNLIGHT * 2.1 * sun * lit + around(n) * vShade.y * (0.25 + 0.95 * mix(0.6, clump, crown)));
          c += vTint * vec3(1.5, 1.3, 0.4) * pow(1.0 - facing, 3.0) * crown * 0.5 * vShade.x; // light through the thin rim
          float rag = smoothstep(420.0, 170.0, away) * crown;
          solid = clamp((facing - (0.78 - clump) * 0.85 * rag) * 6.0 + 1.0 - rag, 0.0, 1.0);
        } else if (vLook.w < 2.5) {
          vec3 r = reflect(ray, n);
          vec3 soft = mix(CLOUDLIGHT * 1.5, air(vec3(r.x, max(r.y, 0.0) * 0.8 + 0.05, r.z)), smoothstep(-0.4, 0.3, r.y));
          c = vTint * (soft * vShade.y * 1.1 + SUNLIGHT * (ndl * 0.75 + pow(max(dot(r, SUN), 0.0), 14.0) * 1.2 * vShade.x));
        } else {
          c = mix(vec3(0.02, 0.05, 0.06), mirror(reflect(ray, n)), 0.12 + 0.88 * pow(1.0 - facing, 5.0));
        }
        c = mix(air(ray), c, through(cameraPosition, ray, away));
        float noise = dither(gl_FragCoord.xy);
        if (vWorld.y < TOP) { // the clouds that lie in front of its feet
          float at;
          vec4 sea = clouds(cameraPosition, ray, away, noise, at);
          c = c * (1.0 - sea.a) + mix(air(ray) * sea.a, sea.rgb, through(cameraPosition, ray, at));
        }
        gl_FragColor = vec4(c * (1.0 + (noise - 0.5) * vec3(0.016, 0.016, 0.032)), solid);
      }`,
  });
}
