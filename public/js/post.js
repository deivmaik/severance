// The camera's last step: the scene is drawn once with 4x smoothing into a high-range picture, the light panels
// bleed a little (bloom), and one final pass applies the film look. ACES and sRGB happen there and only there:
// three.js skips both while it draws into a render target.
import * as THREE from 'three';

const fullscreen = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The film look of the severed floor. Another place can bring its own to render(). */
const LOOK = { bloom: 0.2, vignette: 0.34, shade: [0.0008, 0.0052, 0.0044], warm: [1.004, 1, 0.985] };

export function createPost({ renderer, scene, camera }) {
  // Four bytes per pixel instead of eight: a third less time per frame. Large pale surfaces add a little noise of
  // their own (see dither in world/materials.js) so the coarser colour steps do not show.
  const target = new THREE.WebGLRenderTarget(1, 1, {
    samples: 4, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, generateMipmaps: false,
    resolveDepthBuffer: false, // nobody reads it, and writing it down took half a millisecond on a wide monitor
  });
  const small = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  const bright = small(); // a quarter of the size
  const blurA = small(); // an eighth
  const blurB = small();

  // One triangle that covers the screen.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: fullscreen, fragmentShader, depthTest: false, depthWrite: false });

  // Only what is far brighter than a white wall gets through: the ceiling panels and lit lamps.
  const extract = pass({ map: { value: target.texture }, px: { value: new THREE.Vector2() } }, /* glsl */`
    uniform sampler2D map;
    uniform vec2 px;
    varying vec2 vUv;
    vec3 take(vec2 o) { return min(texture2D(map, vUv + o * px).rgb, vec3(6.0)); }
    void main() {
      vec3 c = 0.25 * (take(vec2(-1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0)) + take(vec2(1.0)));
      float peak = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(1.9, 3.2, peak), 1.0);
    }`);

  // Nine-wide soft blur in five reads, by letting the texture unit average pairs.
  const blur = pass({ map: { value: null }, step_: { value: new THREE.Vector2() } }, /* glsl */`
    uniform sampler2D map;
    uniform vec2 step_;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(map, vUv).rgb * 0.227;
      c += (texture2D(map, vUv + step_ * 1.385).rgb + texture2D(map, vUv - step_ * 1.385).rgb) * 0.316;
      c += (texture2D(map, vUv + step_ * 3.231).rgb + texture2D(map, vUv - step_ * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`);

  const film = pass({ map: { value: target.texture }, glow: { value: blurB.texture }, amount: { value: 1 }, seed: { value: 0 }, aspect: { value: 1 }, dark: { value: 0 }, shade_: { value: new THREE.Vector3() }, warm: { value: new THREE.Vector3() } }, /* glsl */`
    uniform sampler2D map, glow;
    uniform float amount, seed, aspect, dark;
    uniform vec3 shade_, warm;
    varying vec2 vUv;
    float grain(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + seed);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }
    void main() {
      vec3 c = texture2D(map, vUv).rgb;
      if (amount > 0.0) c += texture2D(glow, vUv).rgb * amount;
      vec2 off = (vUv - 0.5) * vec2(aspect, 1.0) / sqrt(aspect);
      c *= 1.0 - dark * smoothstep(0.12, 0.62, dot(off, off) * 1.35);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      vec3 g = gl_FragColor.rgb;
      float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
      // Shadows lean green-cyan and never reach pure black; highlights stay clean and a touch warm.
      float shade = 1.0 - smoothstep(0.0, 0.32, l);
      g = mix(vec3(l), g, 0.96) + shade * shade_;
      g *= mix(vec3(1.0), warm, smoothstep(0.5, 1.0, l));
      gl_FragColor.rgb = g;
      #include <colorspace_fragment>
      gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) * 0.017 * (1.15 - l * 0.6);
    }`);

  let bloom = true;
  const met = new WeakSet(); // scenes whose shaders were handed over

  function draw(material, to) {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(stage, flat);
  }

  function render(view = scene, look = LOOK) {
    if (!met.has(view)) prepare(view, camera); // also what is behind you: you will turn around
    renderer.setRenderTarget(target);
    renderer.render(view, camera);
    if (bloom) {
      draw(extract, bright);
      blur.uniforms.map.value = bright.texture;
      blur.uniforms.step_.value.set(1 / blurA.width, 0);
      draw(blur, blurA);
      blur.uniforms.map.value = blurA.texture;
      blur.uniforms.step_.value.set(0, 1 / blurA.height);
      draw(blur, blurB);
    }
    film.uniforms.amount.value = bloom ? look.bloom : 0;
    film.uniforms.dark.value = look.vignette;
    film.uniforms.shade_.value.fromArray(look.shade);
    film.uniforms.warm.value.fromArray(look.warm);
    film.uniforms.seed.value = (film.uniforms.seed.value + 0.618034) % 1;
    draw(film, null);
  }

  /**
   * Before a scene is shown for the first time: build its shaders without holding up the page. What a shader looks like
   * depends on where it draws to, so this has to happen with our own picture as the target.
   */
  function prepare(view, eye) {
    met.add(view);
    renderer.setRenderTarget(target);
    const done = renderer.compileAsync(view, eye);
    renderer.setRenderTarget(null);
    return done;
  }

  /** One picture nobody sees: shapes and textures go to the graphics chip. */
  function rehearse(view, eye) {
    renderer.setRenderTarget(target);
    renderer.render(view, eye);
    renderer.setRenderTarget(null);
  }

  function setSize(w, h, pixelRatio) {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    const pw = Math.max(1, Math.floor(w * pixelRatio));
    const ph = Math.max(1, Math.floor(h * pixelRatio));
    target.setSize(pw, ph);
    bright.setSize(Math.ceil(pw / 4), Math.ceil(ph / 4));
    for (const t of [blurA, blurB]) t.setSize(Math.ceil(pw / 8), Math.ceil(ph / 8));
    extract.uniforms.px.value.set(1 / pw, 1 / ph);
    film.uniforms.aspect.value = w / h;
  }

  /** 'low' leaves out the bloom, which saves three small passes. */
  function setQuality(q) { bloom = q !== 'low'; }

  function dispose() {
    for (const x of [target, bright, blurA, blurB, geometry, extract, blur, film]) x.dispose();
  }

  return { render, prepare, rehearse, setSize, setQuality, dispose };
}
