// Takes the small pictures and keeps them, one layer of one texture per camera.
//
// The floor is drawn once with 4x smoothing (the negative) and then developed into its layer: the slight bend and the
// dark corners of a cheap wide lens, a little noise. Both stay in linear light. The hall's own last step (post.js) puts
// its film look over the screens together with everything else, so a picture looks the way the floor looks when you are
// down there. Doing it here as well would squeeze the contrast twice.
import * as THREE from 'three';

const LINEAR = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, generateMipmaps: false }; // four bytes per pixel
/** Larger pictures while there are few of them. */
const SIZES = [{ layers: 16, w: 1024, h: 512 }, { layers: 32, w: 640, h: 320 }, { layers: 64, w: 448, h: 224 }];
export const MOST = 64;

export function createDarkroom({ renderer }) {
  const negative = new THREE.WebGLRenderTarget(4, 2, { ...LINEAR, samples: 4 });
  const prints = new THREE.WebGLArrayRenderTarget(4, 2, 1, { ...LINEAR, depthBuffer: false });
  let size = null;

  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, sign: { value: null }, signed: { value: 0 }, plain: { value: 0 }, seed: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D map, sign;
      uniform float signed, plain, seed;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(2.0, 1.0);
        float r = dot(p, p);
        vec2 at = 0.5 + (vUv - 0.5) * (0.955 + 0.045 * r); // straight lines bend outwards a little
        vec3 c = plain > 0.5 ? texture2D(map, vUv).rgb : texture2D(map, at).rgb;
        c = min(c, vec3(4.0));
        if (signed > 0.5) {
          vec2 q = (vUv - vec2(0.5, 0.5)) / vec2(0.46, 0.46) + 0.5;
          vec4 s = texture2D(sign, q) * step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
          c = mix(c, s.rgb, s.a);
        }
        c *= 1.0 - 0.5 * smoothstep(0.35, 1.45, r);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 0.93);
        vec3 n = fract(vec3(gl_FragCoord.xyx) * vec3(0.1031, 0.1030, 0.0973) + seed);
        n += dot(n, n.yzx + 33.33);
        c *= 1.0 + (fract((n.x + n.y) * n.z) - 0.5) * 0.09 / (0.6 + l * 2.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const geometry = new THREE.BufferGeometry(); // one triangle that covers the picture
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  const bench = new THREE.Scene();
  bench.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /** Everything here ends with the renderer drawing to where it drew before. */
  function develop(map, layer, { sign = null, plain = false } = {}) {
    const u = material.uniforms;
    u.map.value = map;
    u.sign.value = sign;
    u.signed.value = sign ? 1 : 0;
    u.plain.value = plain ? 1 : 0;
    u.seed.value = (u.seed.value + 0.618034) % 1;
    renderer.setRenderTarget(prints, layer);
    renderer.render(bench, flat);
  }

  const before = { target: null, face: 0, level: 0 };
  function remember() { before.target = renderer.getRenderTarget(); before.face = renderer.getActiveCubeFace(); before.level = renderer.getActiveMipmapLevel(); }
  function putBack() { renderer.setRenderTarget(before.target, before.face, before.level); }

  return {
    texture: prints.texture,
    /** Room for this many pictures. True when there is new paper, so every picture has to be taken again. */
    fit(count) {
      const next = SIZES.find((s) => s.layers >= count) ?? SIZES.at(-1);
      if (next === size || (size && next.layers < size.layers && count > next.layers - 3)) return false; // not back and forth at the edge
      size = next;
      negative.setSize(size.w, size.h);
      prints.setSize(size.w, size.h, size.layers);
      return true;
    },
    take(scene, camera, layer, sign) {
      remember();
      renderer.setRenderTarget(negative);
      renderer.render(scene, camera);
      develop(negative.texture, layer, { sign });
      putBack();
    },
    /** A drawn card in place of a picture. */
    pin(card, layer) {
      remember();
      develop(card, layer, { plain: true });
      putBack();
    },
    dispose() { for (const x of [negative, prints, material, geometry]) x.dispose(); },
  };
}
