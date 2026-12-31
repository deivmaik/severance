// Dev only: the camera screens with the real floor downstairs behind them, on made-up agents. Open /dev/cameras.html on
// tools/static.mjs.
//   ?n=24                how many people                 ?view=desk or ?at=x,y,z,lx,ly,lz   where to look from
//   ?standing=2          so many without a desk
//   ?parts=hall,cameras  only these parts of the hall    ?still                             no movement, for pictures
// From the console: stage.see('desk'), stage.look([...]), stage.run(seconds), stage.paper(), await stage.measure()
import * as THREE from 'three';
import { buildLayout } from '/js/layout.js';
import { setupLight } from '/js/light.js';
import { createWorld } from '/js/world.js';
import { createPeople } from '/js/people.js';
import { createScreen } from '/js/screens.js';
import { createDirector } from '/js/director.js';
import { createPost } from '/js/post.js';
import { connectDemo } from '/js/demo.js';
import { createUpstairs } from '/js/upstairs.js';
import { VIEWS, SEAT } from '/js/upstairs/plan.js';
import { createOverview } from '/js/upstairs/overview.js';
import { deskOrder } from '/js/upstairs/cameras/order.js';

const query = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'low-power' });
const AWAY = { x: 1e4, z: 1e4 }; // the player is not down there

// ---------------------------------------------------------------- downstairs
const down = new THREE.Scene();
setupLight({ renderer, scene: down });
const world = createWorld({ renderer, scene: down });
const people = createPeople({ scene: down });
const director = createDirector({ people, world, createScreen });
const agents = new Map();
const rooms = new Map();
let layout = null;

// ---------------------------------------------------------------- upstairs
const began = performance.now();
const up = createUpstairs({ renderer, parts: query.get('parts')?.split(',') });
console.log('upstairs made in', Math.round(performance.now() - began), 'ms');
const camera = new THREE.PerspectiveCamera(Number(query.get('fov') || 58), 1, 0.05, 400);
const post = createPost({ renderer, scene: up.scene, camera });
const overview = createOverview();
if (up.furniture?.ultrawide) up.furniture.ultrawide.material.map = overview.texture;
const mine = createPeople({ scene: up.scene });
const me = mine.add('player', { seed: 'player', role: 'player' });
me.root.position.set(SEAT.x, 0, SEAT.z);
me.root.rotation.y = SEAT.ry;
me.setPose('sit_idle');

const standing = Number(query.get('standing') || 0); // so many of them get no desk
const wall = (list) => { const all = deskOrder(layout, list, (id) => director.actor(id)?.seat); return all.map((p, i) => (i < all.length - standing ? p : { ...p, seat: null })); };
function sync() {
  const before = rooms.size;
  for (const a of agents.values()) rooms.set(a.departmentId, a.department);
  if (rooms.size !== before) {
    const first = !layout;
    layout = buildLayout([...rooms].map(([id, name]) => ({ id, name })));
    world.setLayout(layout);
    director.setLayout(layout);
    if (!first) director.restoreDesks();
  }
  const list = [...agents.values()];
  director.sync(list);
  up.cameras.setPeople(wall(list));
  overview.draw(list);
}
let soon = 0;
const syncSoon = () => { soon ||= setTimeout(() => { soon = 0; sync(); }, 60); };
await new Promise((ready) => {
  connectDemo({
    snapshot(s) { for (const a of s.agents) agents.set(a.id, a); sync(); ready(); },
    agent(a) { agents.set(a.id, a); syncSoon(); },
    remove(id) { agents.delete(id); syncSoon(); },
  });
});

let time = 100;
/** One frame, in the order the game has to use. */
function draw(dt = 1 / 60) {
  time += dt;
  director.update(dt, time, AWAY, AWAY);
  mine.update(dt, time, camera);
  up.update(dt, time, camera);
  camera.updateMatrixWorld();
  up.cameras.film({ scene: down, world, people, director, time, hall: up.scene, me });
  post.render(up.scene, up.look);
}
const run = (seconds, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) draw(dt); };
function look(at) { camera.position.set(at[0], at[1], at[2]); camera.lookAt(at[3], at[4], at[5]); camera.updateMatrixWorld(); draw(); }
const see = (name) => { me.setVisible(name !== 'seat'); look(VIEWS[name]); }; // through your own eyes you do not see your head

/** Milliseconds, the middle and the best of many: one picture on the processor, a frame without one, and draw calls. */
async function measure(count = 200) {
  const mid = (list) => { const s = [...list].sort((a, b) => a - b); return { mid: +s[s.length >> 1].toFixed(2), best: +s[Math.floor(s.length / 10)].toFixed(2), worst: +s[Math.floor(s.length * 0.95)].toFixed(2) }; };
  const film = [];
  const update = [];
  for (let i = 0; i < count; i++) {
    time += 1 / 60;
    director.update(1 / 60, time, AWAY, AWAY);
    let t = performance.now();
    up.cameras.update(1 / 60, time, camera);
    update.push(performance.now() - t);
    t = performance.now();
    up.cameras.film({ scene: down, world, people, director, time });
    film.push(performance.now() - t);
    if (i % 10 === 9) await new Promise(requestAnimationFrame);
  }
  const count_ = (on) => {
    up.cameras.group.visible = on;
    renderer.info.autoReset = false;
    renderer.info.reset();
    post.render(up.scene, up.look);
    renderer.info.autoReset = true;
    return { ...renderer.info.render };
  };
  const without = count_(false);
  const withThem = count_(true);
  return { film: mid(film), update: mid(update), calls: withThem.calls - without.calls, triangles: withThem.triangles - without.triangles, everything: withThem.calls };
}

function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight, Number(query.get('ratio') || Math.min(devicePixelRatio, 1.5))); draw(); }
addEventListener('resize', resize);
resize();
if (query.get('at')) look(query.get('at').split(',').map(Number)); else see(query.get('view') || 'desk');
if (!query.has('still')) (function loop() { draw(); requestAnimationFrame(loop); })();
/** The ultrawide's picture, flat over the page. */
function paper(on = true) { const c = overview.texture.image; Object.assign(c.style, { position: 'fixed', left: 0, top: 0, width: '100%', height: 'auto' }); if (on) document.body.append(c); else c.remove(); }
window.stage = { get time() { return time; }, overview, paper, wall, up, camera, renderer, post, scene: up.scene, down, world, people, director, agents, me, look, see, draw, run, measure, sync, VIEWS };
