// Dev only: the car with its panels in both scenes, the ride, and "Are you a human?". Open /dev/elevator.html on tools/static.mjs.
//   ?spot=start   one of SPOTS below: what main.js shows from there    ?floor=up   begin upstairs
//   ?turn=2   always the task of that turn (0 to 3)    ?card   only the question, at once
// Click a button on a panel, or keys 1 to 7 for the spots. From the console: stage.see('tall'), stage.elevator.call('up'), human.ask()
import * as THREE from 'three';
import { createHumanCheck } from '/js/human.js';

const query = new URLSearchParams(location.search);
const human = createHumanCheck({ root: document.body, ...(query.has('turn') && { next: () => Number(query.get('turn')) }) });

/** Camera x, y, z, the way it looks, and where the player stands. The first three are what main.js does at these places. */
const SPOTS = {
  start: { eye: [0.142, 1.778, 11.853], to: [0.0368, -0.1179, -0.9923], me: [0, 10.9, Math.PI] },
  back: { eye: [-0.384, 2.045, 8.627], to: [-0.0019, -0.1266, 0.992], me: [0, 11.2, 0] },
  own: { eye: [0, 1.62, 11.3], to: [-0.3, -0.05, -1] },
  tall: { eye: [-0.72, 1.6, 10.95], to: [-0.22, -0.05, -1] },
  low: { eye: [0.35, 1.45, 10.95], to: [1, -0.36, 0.25] },
  over: { eye: [0.15, 1.95, 10.9], to: [-0.2, 0.32, -1] },
  outside: { eye: [0.75, 1.5, 8.9], to: [0.1, -0.05, 1] },
};

window.human = human;
if (query.has('card')) human.ask().then((yes) => console.log('answer', yes));
else {
  const [{ buildLayout }, { setupLight }, { createWorld }, { createPeople }, { createPost }, { createUpstairs }, { createElevator, createElevatorPanel }] = await Promise.all(
    ['layout', 'light', 'world', 'people', 'post', 'upstairs', 'elevator'].map((name) => import(`/js/${name}.js`)));
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'low-power' });
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 400);
  const below = new THREE.Scene();
  setupLight({ renderer, scene: below });
  const world = createWorld({ renderer, scene: below });
  world.setLayout(buildLayout([{ id: 'a', name: 'Storefront' }, { id: 'b', name: 'Search' }]));
  const up = createUpstairs({ renderer });
  const post = createPost({ renderer, scene: below, camera });
  const me = createPeople({ scene: below });
  const body = me.add('player', { seed: 'player', role: 'player' });
  body.setPose('stand');

  const began = performance.now();
  const panels = [[below, 1], [up.scene, 0.6]].map(([scene, light]) => { const p = createElevatorPanel({ light }); scene.add(p.group); return p; });
  console.log('two panels in', (performance.now() - began).toFixed(1), 'ms');

  let isUp = false;
  const elevator = createElevator({
    human, panels,
    setDoors: (k) => (isUp ? up.hall.setDoors(k) : world.setElevatorOpen(k)),
    onArrive(floor) { isUp = floor === 'up'; (isUp ? up.scene : below).add(body.root); },
  });

  let spot = SPOTS[query.get('spot')] ?? SPOTS.start;
  const target = new THREE.Vector3();
  let time = 0;
  function draw(dt) {
    time += dt;
    elevator.update(dt);
    camera.position.fromArray(spot.eye);
    camera.position.y += elevator.offset;
    camera.lookAt(target.fromArray(spot.to).add(camera.position));
    body.setVisible(!!spot.me);
    if (spot.me) { body.root.position.set(spot.me[0], 0, spot.me[1]); body.root.rotation.y = spot.me[2]; }
    me.update(dt, time, camera);
    if (isUp) { up.update(dt, time, camera); post.render(up.scene, up.look); } else { world.update(dt, time, camera); post.render(); }
  }
  function see(name) { spot = SPOTS[name]; }
  /** Plays this many seconds at once, for pictures of a certain moment. */
  function skip(seconds) { for (let i = 0; i < seconds * 60; i++) elevator.update(1 / 60); draw(0); }
  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5)); }
  addEventListener('resize', resize);
  resize();

  const ray = new THREE.Raycaster();
  function under(e) {
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
    return ray.intersectObjects(panels[isUp ? 1 : 0].pickables, false)[0]?.object.userData.elevator;
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => { canvas.classList.toggle('over', !!under(e)); });
  canvas.addEventListener('click', (e) => { const floor = under(e); if (floor) elevator.call(floor); });
  addEventListener('keydown', (e) => { const name = Object.keys(SPOTS)[Number(e.key) - 1]; if (name) see(name); });

  if (query.get('floor') === 'up') { human.ask = async () => true; elevator.call('up'); await null; for (let i = 0; i < 3; i++) { elevator.update(20); await null; await null; await null; } }
  skip(4);
  let last = performance.now();
  if (!query.has('still')) (function loop(now) { draw(Math.min(0.25, Math.max(0, now - last) / 1000)); last = now; requestAnimationFrame(loop); })(last);
  window.stage = { elevator, panels, renderer, camera, up, below, see, skip, draw, spot: (s) => { spot = s; } };
}
