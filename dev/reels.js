// Dev only: pictures of one fake video, spread over its length. /dev/reels.html?clip=fingers  &n=8 pictures  &at=1.2,3.4 or these moments
//   &w=270 how wide each is  &play it runs instead. The console says how long it takes to build and to draw.
import * as THREE from 'three';
import { createProjector } from '/js/reels/projector.js';

const query = new URLSearchParams(location.search);
const main = document.querySelector('main');
const { default: clip } = await import(`/js/reels/clips/${query.get('clip') ?? 'fingers'}.js`);
const renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
const gl = renderer.getContext();
gl.getExtension('KHR_parallel_shader_compile');
const w = Number(query.get('w') ?? 270);
const h = Math.round((w * 16) / 9);
renderer.setSize(w, h);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // as the hall does it
const projector = createProjector({ renderer });
const screen = new THREE.Scene();
screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: projector.textures[0], color: new THREE.Color(1.45, 1.45, 1.45) })));
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const began = performance.now();
await projector.load(clip);
const built = performance.now() - began;

const wordsAt = (t) => clip.words?.find(([from, to]) => t >= from && t < to)?.[2] ?? '';
function picture(t) {
  projector.show(clip, t, 0);
  renderer.render(screen, flat);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  g.drawImage(renderer.domElement, 0, 0);
  // About what the app puts over it: keep faces and hands out of these places.
  g.fillStyle = 'rgb(0 0 0 / 0.28)';
  g.fillRect(0, h * 0.8, w, h * 0.2);
  g.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * 0.92, h * (0.52 + i * 0.085), w * 0.032, 0, 7); g.fill(); }
  g.font = `700 ${w * 0.042}px sans-serif`; g.fillText(clip.user, w * 0.05, h * 0.87);
  g.font = `400 ${w * 0.036}px sans-serif`; g.fillText(clip.caption.slice(0, 48), w * 0.05, h * 0.91);
  const words = wordsAt(t);
  if (words) { g.font = `900 ${w * 0.085}px "Arial Black", sans-serif`; g.textAlign = 'center'; g.lineWidth = w * 0.02; g.strokeStyle = '#000'; g.lineJoin = 'round'; g.strokeText(words, w / 2, h * 0.7, w * 0.86); g.fillText(words, w / 2, h * 0.7, w * 0.86); }
  const figure = document.createElement('figure');
  figure.append(canvas, `${t.toFixed(2)} s`);
  main.append(figure);
}
const n = Number(query.get('n') ?? 8);
if (query.has('play')) { main.append(renderer.domElement); const t0 = performance.now(); (function loop() { projector.show(clip, (performance.now() - t0) / 1000, 0); renderer.render(screen, flat); requestAnimationFrame(loop); })(); }
else for (const t of query.get('at')?.split(',').map(Number) ?? Array.from({ length: n }, (_, i) => (i * clip.seconds) / n)) picture(t);

// The time it takes on the graphics chip: the best of many, because the machine does other things as well.
const pixel = new Uint8Array(4);
const times = [];
for (let i = 0; i < 24; i++) {
  const t0 = performance.now();
  for (let k = 0; k < 4; k++) projector.show(clip, ((i * 4 + k) / 96) * clip.seconds, 0);
  renderer.render(screen, flat); // so that the chip has to be finished with them
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  times.push((performance.now() - t0) / 4);
}
times.sort((a, b) => a - b);
console.log(`${clip.id}: built in ${built.toFixed(0)} ms, one picture ${times[2].toFixed(2)} ms at best, ${times[12].toFixed(2)} ms typical`);
