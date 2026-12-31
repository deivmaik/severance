// What the garden is made of. Each material is surface() with its own close-up picture woven in.
import * as THREE from 'three';
import { weave, THREE_SIDES } from './weave.js';
import { SUN } from '../plan.js';
import { POOL } from './site.js';
import { SHEETS, PILE } from './ground.js';

const f = (v) => v.toFixed(5);

/** GLSL: full sun is more than the picture can hold. Like film, it gives way a little before it burns out. */
const film = (k, from) => `outgoingLight /= 1.0 + ${f(k)} * max(0.0, outgoingLight.g - ${f(from)});`;

/** GLSL: how far outside the pool, in metres. */
const SHORE = /* glsl */`
  float shore(vec2 p) {
    p -= vec2(${f(POOL.x)}, ${f(POOL.z)});
    p = vec2(p.x * ${f(Math.cos(POOL.turn))} + p.y * ${f(Math.sin(POOL.turn))}, p.y * ${f(Math.cos(POOL.turn))} - p.x * ${f(Math.sin(POOL.turn))});
    float k = length(p / vec2(${f(POOL.rx)}, ${f(POOL.rz)}));
    return k * (k - 1.0) / max(length(p / vec2(${f(POOL.rx ** 2)}, ${f(POOL.rz ** 2)})), 1e-4);
  }`;

/** GLSL: the net of light that sunlit water throws up onto stone. It comes from where the sun meets the water. */
const NET = /* glsl */`
  uniform sampler2D ripples;
  vec3 net(vec3 p, vec3 n) {
    vec3 ray = vec3(${f(SUN.x)}, ${f(-SUN.y)}, ${f(SUN.z)}); // up again from the water
    float up = p.y - ${f(POOL.y)};
    vec3 from = vec3(p.xz - ray.xz / ray.y * up, 0.0).xzy;
    from.y = ${f(POOL.y)};
    float k = smoothstep(0.02, -0.06, shore(from.xz)) * sunGate(from) * exp(-up * 1.1) * step(0.0, up);
    float a = texture2D(ripples, from.xz * 0.85 + time * vec2(0.011, 0.007)).a;
    float b = texture2D(ripples, from.zx * 1.1 - time * vec2(0.009, 0.012)).a;
    float light = 0.12 + 5.0 * min(a, b) + 0.9 * a * b;
    return vec3(1.0, 0.88, 0.68) * light * k * (0.25 + 0.75 * max(0.0, dot(n, -ray)));
  }`;

/** Moss: dark between the cushions, bright at the tips, and a soft pale edge where you look along it. pile: for mossPile(). */
export function mossMaterial(tiles, pile = false) {
  return weave(pile ? 'pile' : 'moss', { env: 0.25 }, {
    uniforms: { moss: { value: tiles.moss } },
    vertex: 'varying vec2 vPile; varying float vTall;',
    place: pile
      ? `vPile = vec2(float(gl_InstanceID + 1) / ${f(SHEETS)}, uv.y);
        vTall = uv.x;
        moved += objectNormal * vPile.x * vTall * ${f(PILE)};`
      : 'vPile = uv;',
    head: `uniform sampler2D moss; varying vec2 vPile; varying float vTall; ${SHORE} vec4 tips, hill;`,
    color: `if (shore(vAt.xz) < 0.0) discard;
      // Two sizes of the same picture, turned against each other, so that it never repeats to the eye. In some places a
      // plant with round leaves has taken over: the same picture again, twice as large.
      tips = texture2D(moss, vAt.xz * 0.93);
      vec4 broad = texture2D(moss, vec2(vAt.x * 0.47 + vAt.z * 0.27, vAt.z * 0.47 - vAt.x * 0.27));
      float round_ = smoothstep(0.34, 0.72, vPile.y + (tips.b - 0.5) * 0.35 + (broad.a - 0.5) * 0.9);
      tips = mix(tips, broad, round_);
      float deep = mix(tips.b, broad.b, 0.35);
      deep = 0.3 + 1.7 * deep * deep;
      // And once more, six times as large: moss grows in cushions, with dark seams between them.
      hill = texture2D(moss, vec2(vAt.x * 0.123 - vAt.z * 0.088, vAt.z * 0.123 + vAt.x * 0.088));
      deep *= mix(0.42, 1.22, smoothstep(0.12, 0.62, hill.b));
      ${pile ? `if (tips.b < 0.34 + 0.5 * vPile.x) discard;
      deep = mix(deep, 0.36 + 1.3 * vPile.x * tips.b, vTall);` : ''}
      diffuseColor.rgb *= deep * mix(vec3(0.74, 0.92, 0.7), vec3(1.3, 1.1, 0.8), 0.6 * tips.a + 0.4 * broad.a) * mix(vec3(1.0), vec3(0.9, 1.05, 1.02), round_);`,
    normal: `{
      vec3 flat_ = normal;
      normal = normalize(mat3(viewMatrix) * normalize(normalize(vOut) + vec3(tips.x - 0.5, 0.0, tips.y - 0.5) * 1.1 + vec3(hill.x - 0.5, 0.0, hill.y - 0.5) * 1.3));
      float edge = 1.0 - saturate(dot(flat_, normalize(vViewPosition)));
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + 0.8 * edge * edge), vec3(0.2, 0.22, 0.09) * hill.b, 0.4 * edge * edge * edge); // velvet
    }`,
    light: film(0.8, 0.25),
    drift: true,
  });
}

/** Stone of the garden: grain from three sides, moss that climbs (uv.x says how much), light from the water. */
export function rockMaterial(tiles) {
  return weave('rock', { env: 0.7 }, {
    uniforms: { stone: { value: tiles.stone }, moss: { value: tiles.moss }, ripples: { value: tiles.water } },
    vertex: 'varying float vMoss;',
    place: 'vMoss = uv.x;',
    head: `uniform sampler2D stone, moss; varying float vMoss; ${THREE_SIDES} ${SHORE} ${NET} vec3 slope;`,
    color: `vec3 n0 = normalize(vOut), slope2;
      vec4 g = sides(stone, vAt, n0, 1.1, slope);
      vec4 fine = sides(stone, vAt.yzx, n0.yzx, 3.7, slope2);
      slope = slope * 1.7 + slope2.zxy * 1.2;
      vec4 pile = sides(moss, vAt, n0, 0.93, slope2);
      float grown = smoothstep(0.35, 0.62, vMoss + (g.b - 0.4) * 0.5 + (pile.b - 0.55) * 0.35);
      vec3 rock = diffuseColor.rgb * (0.1 + 1.5 * g.b * (0.5 + fine.b)) * mix(vec3(0.94, 0.98, 1.0), vec3(1.1, 1.0, 0.88), g.a);
      rock = mix(rock, vec3(0.27, 0.27, 0.2), 0.6 * smoothstep(0.56, 0.68, g.a) * smoothstep(0.4, 0.6, fine.a)); // lichen
      vec3 green = mix(vec3(0.034, 0.06, 0.013), vec3(0.11, 0.15, 0.034), pile.a) * (0.3 + 1.7 * pile.b * pile.b);
      diffuseColor.rgb = mix(rock, green, grown);
      slope = mix(slope, slope2 * 1.4, grown);`,
    // Water fills the grain of wet stone, so it shines in one piece and not in sparks.
    normal: 'normal = bend(n0, slope, 0.12 + 0.88 * smoothstep(0.42, 0.75, vSurf.x));',
    light: 'outgoingLight += diffuseColor.rgb * net(vAt, n0);',
    drift: true,
  });
}

/**
 * Travertine from the same bed as the floor of the hall, a darker layer, so that it keeps its drawing in full sun. uv is how
 * far each piece was moved in the block.
 */
export function travertineMaterial(tiles) {
  return weave('travertine', {}, {
    uniforms: { stone: { value: tiles.travertine }, ripples: { value: tiles.water } },
    vertex: 'varying vec2 vShift;',
    place: 'vShift = uv;',
    head: `uniform sampler2D stone; varying vec2 vShift; ${THREE_SIDES} ${SHORE} ${NET} vec3 slope, bed;`,
    color: `vec3 n0 = normalize(vOut);
      // Cut across the bed: wide clouds on top, thin layers on the sides.
      vec3 at = vAt + vec3(vShift.x, vShift.y * 0.37, vShift.y);
      vec4 g = sides(stone, at * vec3(0.8, 2.4, 0.3), n0, 0.62, slope);
      float pores = sides(stone, at * vec3(1.9, 3.0, 0.75) + 0.31, n0, 0.95, slope).b; // small ones, closer up
      bed = mix(vec3(0.7, 0.66, 0.61), vec3(1.0), smoothstep(0.3, 0.52, g.a));
      bed = mix(bed, vec3(1.22, 1.26, 1.3), smoothstep(0.5, 0.72, g.a));
      bed = mix(vec3(0.94), bed, 0.5 + 0.5 * abs(n0.y)) * (0.25 + 0.77 * pores) * (0.8 + 0.2 * g.b);
      diffuseColor.rgb *= bed;`,
    normal: 'normal = bend(n0, slope, 0.45);',
    // What the film takes from the drawing in the sun, the second `bed` gives back.
    light: `outgoingLight += diffuseColor.rgb * net(vAt, n0);
      outgoingLight *= mix(vec3(1.0), bed, saturate(outgoingLight.g - 0.4));
      ${film(0.4, 0.4)}`,
    drift: true,
  });
}

export function barkMaterial(tiles) {
  return weave('bark', {}, {
    uniforms: { bark: { value: tiles.bark } },
    vertex: 'varying vec2 vWrap;',
    place: 'vWrap = uv;',
    head: 'uniform sampler2D bark; varying vec2 vWrap; vec4 rind;',
    color: `rind = texture2D(bark, vWrap);
      diffuseColor.rgb *= (0.32 + 0.85 * rind.b * rind.b + 0.3 * rind.b) * (0.7 + 0.6 * rind.a);`,
    normal: `{
      // Around and along the limb, from how the picture lies on the screen.
      vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
      vec2 a = dFdx(vWrap), b = dFdy(vWrap);
      float d = a.x * b.y - a.y * b.x;
      vec3 u = -(px * b.y - py * a.y) * sign(d), v = -(py * a.x - px * b.x) * sign(d);
      float l = max(dot(u, u), dot(v, v));
      if (l > 0.0) normal = normalize(normal + (u * (rind.x - 0.5) + v * (rind.y - 0.5)) * inversesqrt(l) * 2.5);
    }`,
    drift: true,
  });
}

/** Leaves, ferns and grass. They move, but the sun's shadow keeps them where they were, so nothing flickers. */
export function leafMaterial(art) {
  const m = weave('leaf', { map: art, side: THREE.DoubleSide, alphaTest: 0.42, through: 1.0, env: 0.3 }, {
    vertex: 'attribute float sway;',
    leafy: true,
    place: `{
      float a = time * 0.9 + transformed.x * 1.3 + transformed.z * 1.7, b = time * 2.1 + transformed.x * 7.0 + transformed.y * 5.0 + transformed.z * 6.0;
      moved += sway * vec3(sin(a) + 0.4 * sin(b), 0.6 * sin(a * 1.3 + 1.0) + 0.5 * sin(b * 1.2), cos(a * 0.8) + 0.4 * cos(b));
    }`,
    // The canvas is stored multiplied with its own coverage. Far away the thin fingers of a leaf keep their weight.
    color: `diffuseColor.rgb /= max(sampledDiffuseColor.a, 0.02);
      {
        vec2 texel = fwidth(vMapUv) * 1024.0;
        diffuseColor.a *= 1.0 + 0.32 * max(0.0, 0.5 * log2(max(dot(texel, texel) * 0.5, 1e-6)));
      }`,
  });
  m.alphaToCoverage = true;
  return m;
}
