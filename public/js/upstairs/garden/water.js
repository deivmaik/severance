// Still black water. What it mirrors is the picture in mirror.js. The sun lights the first centimetre of the water, so the
// shade of the slabs and of the leaves lies on it, thin as a breath.
import * as THREE from 'three';
import { POOL, poolRim } from './site.js';
import { weave } from './weave.js';
import { linear, Sheet } from './sheet.js';
import { mirror } from '../mirror.js';

export function createWater({ tiles }) {
  const s = new Sheet();
  const colour = linear('#1c1d14');
  const middle = s.point(POOL.x, POOL.y, POOL.z, 0, 1, 0, ...colour, 0, 0, 0.08);
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const [x, z] = poolRim((i / n) * Math.PI * 2, 0.002);
    const k = s.point(x, POOL.y, z, 0, 1, 0, ...colour, 0, 0, 0.08);
    if (i) s.tri(middle, k, k - 1);
  }
  const geometry = s.build();

  const material = weave('water', { env: 0 }, {
    uniforms: { ripples: { value: tiles.water }, picture: mirror.picture, toPicture: mirror.toPicture, there: mirror.there },
    head: 'uniform sampler2D ripples, picture; uniform mat4 toPicture; uniform float there;',
    light: `{
      vec2 a = texture2D(ripples, vAt.xz * 0.42 + time * vec2(0.006, 0.0042)).xy + texture2D(ripples, vAt.zx * 0.9 - time * vec2(0.0075, 0.005)).xy - 1.0;
      vec4 q = toPicture * vec4(vAt, 1.0);
      float far = length(vViewPosition);
      vec2 at = q.xy / q.w + a * vec2(0.045, 0.09) * min(1.0, 3.0 / far);
      vec3 seen = textureLod(picture, at, 0.0).rgb * there;
      seen = mix(vec3(dot(seen, vec3(0.25, 0.6, 0.15))), seen, 0.42) * vec3(1.0, 0.96, 0.86); // brown water keeps some of the blue of the sky
      float look = saturate(dot(normalize(vViewPosition), normal));
      float fresnel = 0.075 + 0.925 * pow(1.0 - look, 4.2);
      outgoingLight = outgoingLight * 0.55 * (1.0 - fresnel) + seen * fresnel;
    }`,
    drift: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'garden water';
  mesh.receiveShadow = true;
  mesh.userData.still = true;
  return mesh;
}
