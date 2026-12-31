// Dev only: the office upstairs without the game around it. Open /dev/upstairs.html on tools/static.mjs.
//   ?view=arrival        one of VIEWS in plan.js        ?at=x,y,z,lx,ly,lz   any other place to look from
//   ?parts=hall,garden   only these parts               ?fov=58
// From the console: stage.see('desk'), stage.look([x, y, z, lx, ly, lz]), await stage.measure()
import * as THREE from 'three';
import { createPost } from '/js/post.js';
import { createUpstairs } from '/js/upstairs.js';
import { VIEWS } from '/js/upstairs/plan.js';

const query = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'low-power' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const camera = new THREE.PerspectiveCamera(Number(query.get('fov') || 58), 1, 0.05, 400);
const up = createUpstairs({ renderer, parts: query.get('parts')?.split(',') });
const post = createPost({ renderer, scene: up.scene, camera });

let time = 0;
function draw(dt = 1 / 60) { time += dt; up.update(dt, time, camera); camera.updateMatrixWorld(); post.render(up.scene, up.look); }
function look(at) { camera.position.set(at[0], at[1], at[2]); camera.lookAt(at[3], at[4], at[5]); draw(); }
function see(name) { look(VIEWS[name]); }
/** Draw calls, triangles, and the milliseconds one frame takes on the processor and with the graphics chip included. */
async function measure(frames = 60) {
  renderer.info.autoReset = false;
  renderer.info.reset();
  draw();
  const { calls, triangles } = renderer.info.render;
  renderer.info.autoReset = true;
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  let t = performance.now();
  for (let i = 0; i < frames; i++) draw();
  const cpu = (performance.now() - t) / frames;
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  t = performance.now();
  for (let i = 0; i < frames; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return { calls, triangles, cpuMs: +cpu.toFixed(2), frameMs: +((performance.now() - t) / frames).toFixed(2) };
}
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5)); draw(); }
addEventListener('resize', resize);
resize();
if (query.get('at')) look(query.get('at').split(',').map(Number)); else see(query.get('view') || 'arrival');
if (!query.has('still')) (function loop() { draw(); requestAnimationFrame(loop); })();
window.stage = { up, camera, renderer, post, scene: up.scene, look, see, draw, measure, VIEWS };
