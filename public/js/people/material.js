// The one material everybody wears. A standard material that reads its surface from the vertex:
// aMat = texture layer, roughness, kind (1 skin, 0 cloth or hair, -1 metal), depth of the cloth creases in metres.
import * as THREE from 'three';
import { FIRST_DECAL, FIRST_FACE, LAYER, RELIEF, TILE } from './layers.js';

const floats = (list) => `float[${list.length}](${list.map((n) => n.toFixed(5)).join(', ')})`;

export function createMaterial(layers) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLayers = { value: layers };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aMat;
        varying vec3 vMat;
        flat varying float vLayer;
        varying vec2 vAt;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMat = aMat.yzw;
        vLayer = aMat.x;
        vAt = uv;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uLayers;
        varying vec3 vMat;
        flat varying float vLayer;
        varying vec2 vAt;
        const float TILE[${TILE.length}] = ${floats(TILE)};
        const float RELIEF[${RELIEF.length}] = ${floats(RELIEF)};
        // Relief from a height in metres, taken from how it changes between neighbouring pixels.
        vec3 relief(vec3 at, vec3 n, float h, float side) {
          vec3 sx = dFdx(at), sy = dFdy(at);
          vec3 r1 = cross(sy, n), r2 = cross(n, sx);
          float det = dot(sx, r1) * side;
          vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
          return normalize(abs(det) * n - g);
        }`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float layer = vLayer;
        vec4 tx = texture(uLayers, vec3(vAt, layer));
        float height = 0.0;
        vec2 creaseAt = vAt * 0.9;
        if (layer < ${FIRST_DECAL}.0) {
          int k = int(layer);
          diffuseColor.rgb *= tx.rgb * 2.0;
          height = tx.a * RELIEF[k];
          creaseAt = vAt * TILE[k] / TILE[${LAYER.wrinkle}];
        } else if (layer < ${FIRST_FACE}.0) {
          float on = tx.a * step(0.0, vAt.x) * step(vAt.x, 1.0) * step(0.0, vAt.y) * step(vAt.y, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, pow(tx.rgb, vec3(2.2)), on);
        } else {
          if (tx.a < 0.5) discard;
          diffuseColor.rgb *= pow(tx.rgb, vec3(2.2));
        }
        float crease = texture(uLayers, vec3(creaseAt, ${LAYER.wrinkle}.0)).a - 0.5;
        height += crease * vMat.z;
        diffuseColor.rgb *= 1.0 + crease * min(0.5, vMat.z * 40.0);
        float isSkin = max(0.0, vMat.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(0.0, -vMat.y);')
      .replace('#include <normal_fragment_maps>', `
        normal = relief(-vViewPosition, normal, height, faceDirection);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // Light travels a little way through skin, so the edge of a shadow is wide and warm.
          float ndl = dot(normal, directionalLights[0].direction);
          float wrap = max(0.0, (ndl + 0.5) / 1.5);
          reflectedLight.directDiffuse += isSkin * max(0.0, wrap * wrap - max(0.0, ndl)) * directionalLights[0].color
            * diffuseColor.rgb * vec3(1.0, 0.42, 0.28) * RECIPROCAL_PI * 2.2;
        #endif
        reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.07, 0.97, 0.92), isSkin);
        // Fuzz: cloth and skin are a touch brighter at the edge.
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        reflectedLight.indirectDiffuse *= 1.0 + rim * 0.55;`);
  };
  return material;
}
