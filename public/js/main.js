// Ties the building together: live data in, player and camera, the way up and down, and how often to draw.
//
// There are two floors with the same handles, severed.js and office.js. `floor` is the one you are on.
import * as THREE from 'three';
import { buildLayout, DIM } from './layout.js';
import { setupLight } from './light.js';
import { createWorld } from './world.js';
import { createPost } from './post.js';
import { createPeople } from './people.js';
import { createScreen } from './screens.js';
import { createDirector } from './director.js';
import { setConnected } from './connected.js';
import { createHud, el } from './hud.js';
import { createPanel } from './panel.js';
import { createPhone } from './phone.js';
import { createSevered } from './severed.js';
import { createElevator, createElevatorPanel } from './elevator.js';
import { createHumanCheck } from './human.js';
import * as live from './api.js';
import { Pace, Spring, ease, room } from './smooth.js';

const query = new URLSearchParams(location.search);
const demo = query.has('demo') ? await import('./demo.js') : null;
const connect = demo ? demo.connectDemo : live.connect;
const api = demo ? demo.demoApi : live.api;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- scene
const canvas = document.getElementById('view');
const fade = document.getElementById('fade');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 90);
setupLight({ renderer, scene });
const world = createWorld({ renderer, scene });
const post = createPost({ renderer, scene, camera });
const people = createPeople({ scene });
const director = createDirector({ people, world, createScreen });
const hud = createHud({ root: document.getElementById('hud') });
const panel = createPanel({ root: document.getElementById('panel'), api });
const phone = createPhone({ root: document.getElementById('phone'), api });
const human = createHumanCheck({ root: document.getElementById('human') });

let layout = null;
let agents = new Map();
const departments = new Map(); // id -> name, in the order they were first seen, so rooms never swap

// ---------------------------------------------------------------- the floors
const below = createElevatorPanel();
scene.add(below.group);
const severed = createSevered({ scene, camera, world, people, director, post, panel: below, agents: () => agents });
let floor = severed;
let { me } = severed; // your figure on this floor
let office = null; // once it is built
let building = null; // the promise of it
let hurry = false; // somebody waits for it
let lastOpen = null; // the chat you had open last, for the MacBook upstairs
let door = 0;
const isUp = () => floor !== severed;

const elevator = createElevator({
  human: { ask: (to) => human.ask(to).finally(() => canvas.focus({ preventScroll: true })) },
  panels: [below],
  setDoors(k) { door = k; floor.setDoors(k); },
  isReady: (to) => to === 'down' || !building || !!office, // when building failed there is nothing to wait for
  onArrive(to) {
    if (to === 'up' && !office) { say('Your office could not be opened. Try again.'); throw new Error('The office upstairs could not be built'); } // the car brings you back
    enter(to === 'up' ? office : severed);
    if (to === 'up' && player.zoom > 0.3) { behind = player.zoom; view = null; Object.assign(player, { x: 0, z: DIM.lobbyZ + 1.6, yaw: 0, pitch: -0.02, zoom: 0, auto: null }); } // the car is dark right now, so nobody sees you move
  },
});

/** Builds the office upstairs, once. Resolves to null when that fails, and the next call tries again. */
function openOffice() {
  building ??= import('./office.js')
    .then((m) => m.openOffice({ renderer, camera, post, agents: () => agents, pause: quiet, down: { scene, world, people, director, layout: () => layout } }))
    .then((made) => { office = made; office.setLast(lastOpen); elevator.add(office.panel); return office; })
    .catch((error) => { console.error(error); building = null; return null; });
  return building;
}
/** Resolves when a short stop of the picture is noticed least: you stand still and look at nothing. Or somebody waits. */
async function quiet() {
  do await new Promise((r) => { setTimeout(r, 50); });
  while (!hurry && (document.hidden || mode !== 'walk' || moving || performance.now() - lastInput < 1500));
}

/** From now on you are on this floor. The car stands at the same place on both, so you do too. */
function enter(next) {
  me.setVisible(false);
  floor = next;
  ({ me } = floor);
  me.setVisible(true);
  near = null;
  hover = null;
  roomName = '';
  phone.setUpstairs(isUp());
  hud.setUpstairs(isUp());
  hud.setAgents([...agents.values()]);
  if (!isUp()) return;
  floor.sync(layout, [...agents.values()]);
  floor.arrive(performance.now() / 1000);
  hud.setPlayer(null);
}

/** Only from inside the car. Whoever stands outside walks in first. */
function ride(to) {
  if (player.z < DIM.lobbyZ) { elevator.press(to); player.auto = { path: [{ x: 0, z: DIM.lobbyZ - 0.8 }, { x: 0, z: DIM.lobbyZ + 1 }], ry: Math.PI, then: () => ride(to) }; return; }
  if (to === 'up') { hurry = true; openOffice(); }
  if (!elevator.call(to)) return;
  keys.clear();
  stepBack();
  // Out of the way of the doors, and turned to them: the camera comes into the car with you.
  player.auto = { path: player.z < DIM.lobbyZ + 0.75 ? [{ x: player.x, z: DIM.lobbyZ + 1 }] : [], ry: Math.PI, pitch: 0.12 };
}

/** For checks from the console: go there without the ride. */
async function go(name) {
  hurry = true;
  const next = name === 'office' ? await openOffice() : severed;
  if (!next) return;
  floor.seat?.be(false);
  enter(next);
  elevator.standAt(isUp() ? 'up' : 'down');
  Object.assign(player, { x: 0, z: DIM.lobbyZ + 0.9, ry: Math.PI, vx: 0, vz: 0, yaw: 0, pitch: 0.12, auto: null });
  touch();
}

// ---------------------------------------------------------------- player
const player = {
  x: 0, z: 0, ry: Math.PI, vx: 0, vz: 0,
  yaw: 0, pitch: 0.12, // where the camera looks; yaw 0 looks towards -z
  zoom: 2.7, auto: null, // auto: { path, ry, then, yaw, pitch }: where you walk by yourself, and how you stand there,
  turn: 0, pace: 0, // how fast you turn by the keys, and how fast your feet go
};
const keys = new Set();
let lastInput = performance.now();
const touch = () => { lastInput = performance.now(); wake(); };

// ---------------------------------------------------------------- data
let syncTimer = 0;
function syncSoon() {
  if (syncTimer) return;
  syncTimer = setTimeout(() => { syncTimer = 0; syncFloor(); }, 60);
}

function syncFloor() {
  const list = [...agents.values()];
  let grown = !layout;
  for (const a of list) if (!departments.has(a.departmentId)) { departments.set(a.departmentId, a.department); grown = true; }
  if (grown) {
    const first = !layout;
    layout = buildLayout([...departments].map(([id, name]) => ({ id, name })));
    world.setLayout(layout);
    director.setLayout(layout);
    severed.setLayout(layout);
    if (!isUp()) floor.setDoors(door); // the new ones are shut
    if (first) Object.assign(player, { x: layout.spawn.x, z: layout.spawn.z, ry: layout.spawn.ry });
    else director.restoreDesks();
  }
  director.sync(list, { atOnce: document.hidden || mode === 'screen' }); // nobody walks while nothing is drawn
  hud.setSeats(director.places());
  for (const room of layout.rooms) {
    const here = list.filter((a) => a.departmentId === room.id);
    const n = (s) => here.filter((a) => a.status === s).length;
    const lines = [];
    if (n('needs_you')) lines.push(n('needs_you') === 1 ? '1 needs you' : `${n('needs_you')} need you`);
    if (n('working')) lines.push(`${n('working')} working`);
    if (n('done') + n('idle')) lines.push(`${n('done') + n('idle')} waiting for work`);
    if (n('failed')) lines.push(`${n('failed')} stopped by an error`);
    const extra = director.overflow().get(room.id)?.length;
    if (extra) lines.push(`${extra} more without a desk`);
    world.setRoomBoard(room.id, { title: room.name, lines: lines.length ? lines : ['Nobody in today'] });
  }
  if (isUp()) floor.sync(layout, list);
  hud.setAgents(list);
  phone.setAgents(list);
  wake();
}

const feed = {
  snapshot(s) {
    for (const id of agents.keys()) if (!s.agents.some((a) => a.id === id)) panel.remove(id);
    agents = new Map(s.agents.map((a) => [a.id, a]));
    for (const a of s.agents) panel.update(a);
    if (s.account) hud.setAccount(s.account);
    setConnected(s.connected);
    tellProblem(s.error);
    syncSoon();
  },
  agent(a) { agents.set(a.id, a); panel.update(a); tellProblem(null); syncSoon(); },
  remove(id) { agents.delete(id); panel.remove(id); syncSoon(); },
  connected: setConnected, // and then every agent comes again
  reload() {
    if (api.isSending) { setTimeout(feed.reload, 500); return; } // an answer is on its way
    location.reload();
  },
  online(on) { hud.setOnline(on); panel.setOnline(on); phone.setOnline(on); },
};

const noticeBox = document.getElementById('notice');
/** An open laptop page covers everything outside it, so the box moves in there, and out again when you leave. */
function placeNotice() { (document.querySelector('dialog[open]') ?? document.body).append(noticeBox); }
function notice(text, ...more) {
  placeNotice();
  noticeBox.replaceChildren(text ?? '', ...more);
  noticeBox.hidden = !text;
}
/** Why nobody is here, until somebody is. */
let hasProblem = false;
function tellProblem(why) {
  if (why) notice(`${why} `, el('a', { href: '/?demo=1', text: 'Look around with made-up people.' }));
  else if (hasProblem) notice(null);
  hasProblem = !!why;
}
api.onPairing = (waiting) => {
  notice(waiting ? 'Look for the dialog on this Mac and choose Allow. You only do this once in this browser.' : null);
  phone.setPairing(waiting);
};
connect(feed);

// The page reloads itself when the code changes or the server restarts. Come back to where you stood or sat, with
// everything you had typed. That is not a ride, so nobody asks whether you are a human.
const saved = JSON.parse(sessionStorage.getItem('place') ?? 'null');
const startsAtDesk = !!demo && query.get('at') === 'desk';
if (saved ? saved.floor === 'office' : startsAtDesk) fade.classList.add('on'); // it has to be built first
let isBack = false; // until you are back at that place it stays the one to come back to, however often the page is loaded again
addEventListener('pagehide', rememberPlace);
function rememberPlace() {
  if (!isBack) return;
  sessionStorage.setItem('place', JSON.stringify({
    x: player.x, z: player.z, ry: player.ry, yaw: player.yaw, pitch: player.pitch, zoom: behind || player.zoom, floor: floor.name, stood: floor.seat?.isDown ? stood : null, angle: floor.seatView?.name,
    last: lastOpen, open: panel.isOpen ? panel.agentId : null, unsent: panel.keep(),
  }));
}
/** You sit already: no way there for the camera. */
function sinkIn(angle) {
  low = 1;
  floor.seatView.set(angle);
  floor.seatView.jump();
  orbit = floor.seatView.isRound ? 1 : 0;
}
/** ?demo&at=desk: straight to the desk upstairs, with somebody who sits there and scrolls. */
async function startAtDesk() {
  await go('office');
  if (!isUp()) { fade.classList.remove('on'); return; }
  await floor.reelsReady;
  stood = { zoom: 2.7 };
  Object.assign(player, { yaw: SEATED.yaw, pitch: SEATED.pitch, zoom: SEATED.zoom });
  floor.seat.be(true);
  sinkIn('shoulder');
  phone.hold(20); // first the view
  requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on')));
}
async function returnToPlace() {
  if (!saved) { if (startsAtDesk) await startAtDesk(); return; }
  const { floor: name = 'severed', stood: before, angle, last: chat, open, unsent, ...at } = saved;
  panel.restore(unsent);
  lastOpen = chat ?? null;
  if (name === 'office') await go('office');
  if (floor.name === name && floor.isInside(at.x, at.z)) { // rooms can be gone
    Object.assign(player, at);
    if (before) { stood = before; floor.seat.be(true); sinkIn(angle); }
  }
  if (open && agents.has(open)) openScreen(open, true);
  requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on')));
}

// ---------------------------------------------------------------- looking at a screen
const flight = { on: false, t: 0, dur: 1, from: new THREE.Vector3(), fromQ: new THREE.Quaternion(), to: new THREE.Vector3(), toQ: new THREE.Quaternion(), done: null };
let mode = 'walk'; // 'walk' | 'in' | 'screen' | 'out' | 'watch': right in front of the feed upstairs
const tmp = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function fly(to, lookAt, seconds, done) {
  flight.from.copy(camera.position);
  flight.fromQ.copy(camera.quaternion);
  flight.to.copy(to);
  flight.toQ.setFromRotationMatrix(m4.lookAt(to, lookAt, UP));
  flight.dur = calm.matches ? 0.01 : seconds;
  flight.t = 0;
  flight.on = true;
  flight.done = done;
  wake();
}

/** on: which screen, when it is not their own. Upstairs the MacBook shows the last chat. */
function openScreen(id, atOnce = false, on = null) {
  const agent = agents.get(id);
  if (!agent) return;
  if (mode === 'watch') endWatch();
  if (!elevator.locked) player.auto = null; // in the elevator you still step out of the way of the doors
  keys.clear();
  phone.setOpenAgent(id); // you are on your way to them, so no buzz about them
  const s = elevator.locked ? null : floor.screenOf(id, performance.now() / 1000, on);
  if (!s) { mode = 'screen'; showPanel(id); return; } // no desk yet, or you are in a moving elevator: just show the page
  const back = (s.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.12;
  mode = 'in';
  if (!isUp()) me.setVisible(false);
  const eye = tmp.copy(s.center).addScaledVector(s.normal, back).clone();
  fly(eye, s.center, atOnce ? 0.01 : flightTime(eye), () => { mode = 'screen'; showPanel(id); });
}
/** A laptop is a step away. Upstairs a screen can be on the other side of the hall. */
const flightTime = (to) => Math.min(1.7, Math.max(0.95, 0.75 + camera.position.distanceTo(to) * 0.07));

function showPanel(id) {
  const agent = agents.get(id); // as it is now: it may have asked something during the flight
  if (!agent) { mode = 'screen'; leaveScreen(); return; }
  lastOpen = id;
  office?.setLast(id);
  const siblings = [...agents.values()].filter((a) => a.parentId === (agent.parentId || agent.id) || a.id === agent.parentId);
  hud.setVisible(false);
  panel.open(agent, { siblings });
  phone.setOpenAgent(id); // again, now that there is an open page to move into
  placeNotice();
}

function leaveScreen() {
  if (mode !== 'screen') return;
  phone.setOpenAgent(null);
  placeNotice();
  hud.setVisible(true);
  canvas.focus({ preventScroll: true });
  mode = 'out';
  last = performance.now(); // nothing was drawn while you read, and that time is not part of the flight
  touch();
  placeCamera(1);
  const to = camGoal.clone();
  const look = camLook.clone();
  fly(to, look, isUp() ? flightTime(to) * 0.8 : 0.6, () => { mode = 'walk'; me.setVisible(true); });
}

/** So close to the feed that there is nothing else. */
function watch() {
  if (mode !== 'walk' || !floor.reels?.isOn) return;
  mode = 'watch';
  keys.clear();
  phone.lower(); // whoever needs you is on the screen too
  hud.setHint(null);
  hud.setVisible(false);
  const { eye, at, half } = floor.closeUp(camera.fov, camera.aspect);
  fly(eye, at, 0.9, null);
  floor.reels.setClose(true, half);
}
function endWatch() {
  floor.reels?.setClose(false);
  hud.setVisible(true);
}
/** Back to where the camera was. then: what you do next. */
function lookUp(then) {
  if (mode !== 'watch') return;
  endWatch();
  mode = 'out';
  placeCamera(1);
  fly(camGoal.clone(), camLook.clone(), 0.7, () => { mode = 'walk'; then?.(); });
}

panel.on('close', leaveScreen);
panel.on('go', (id) => { // from one desk straight to another
  panel.close();
  jumpTo(id, () => openScreen(id));
});

function jumpTo(id, then) {
  if (isUp() || elevator.locked) { openScreen(id); return; } // their desk is on another floor, their screen is not
  const actor = director.actor(id);
  if (!actor) { then?.(); return; }
  fade.classList.add('on');
  setTimeout(() => {
    if (isUp() || elevator.locked) { fade.classList.remove('on'); openScreen(id); return; } // the doors shut on you in this moment
    const { visit } = actor.seat;
    Object.assign(player, { x: visit.x, z: visit.z, ry: visit.ry, yaw: Math.PI - visit.ry, pitch: 0.2, vx: 0, vz: 0, auto: null });
    mode = 'walk';
    flight.on = false;
    me.setVisible(true);
    near = { kind: 'agent', id, laptop: actor.seat.laptop };
    placeCamera(1);
    camera.position.copy(camGoal);
    camera.lookAt(camLook);
    fade.classList.remove('on');
    touch();
    then?.();
  }, calm.matches ? 0 : 180);
}

function walkTo(id, open) {
  if (isUp() || elevator.locked) { openScreen(id); return; }
  const actor = director.actor(id);
  if (!actor) { if (open) openScreen(id); return; }
  const goal = actor.seat.visit;
  const path = director.findPath(player, goal);
  moved = true;
  if (!path) { jumpTo(id, open ? () => openScreen(id) : null); return; }
  player.auto = { path, ry: goal.ry, then: open ? () => openScreen(id) : null };
  touch();
}

hud.on('go', (id) => { canvas.focus({ preventScroll: true }); walkTo(id, false); });
hud.on('open', (id) => { canvas.focus({ preventScroll: true }); jumpTo(id, () => openScreen(id)); });
phone.on('go', (id) => {
  if (panel.isOpen) panel.close(); // you stand up first, and the walk starts from there
  else if (mode === 'in') { mode = 'screen'; leaveScreen(); }
  canvas.focus({ preventScroll: true });
  walkTo(id, !director.actor(id)); // someone without a desk only has a screen
});

// ---------------------------------------------------------------- input
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
const REELS = { ArrowDown: 'next', Space: 'next', ArrowUp: 'back', KeyL: 'like' };
addEventListener('keydown', (e) => {
  if ((mode !== 'walk' && mode !== 'watch') || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (floor.reels?.isOn && REELS[e.code] && (mode === 'watch' || floor.seatView.isRound)) {
    e.preventDefault();
    if (!e.repeat) floor.reels[REELS[e.code]]();
    touch();
    return;
  }
  if (mode === 'watch') {
    if (e.repeat || flight.on) return;
    if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyV') lookUp();
    if (MOVE[e.code]) lookUp(standUp);
    if (e.code === 'KeyN') nextWaiting();
    if (e.code === 'KeyP') phone.toggle();
    touch();
    return;
  }
  const turns = e.code === 'ArrowLeft' || e.code === 'ArrowRight';
  if (MOVE[e.code] || turns) e.preventDefault();
  if ((MOVE[e.code] || turns) && !elevator.locked) { player.auto = null; if (!e.repeat) takeOver(); }
  keys.add(e.code);
  touch();
  if (e.repeat) return;
  if (e.code === 'KeyE') act(near);
  if (e.code === 'KeyV' && floor.seatView && floor.seat.isDown) otherAngle();
  else if (e.code === 'KeyV') { view = null; behind = 0; player.zoom = player.zoom > 0.3 ? 0 : floor.seat?.isDown ? SEATED.zoom : 2.7; }
  if (e.code === 'KeyN') nextWaiting();
  if (e.code === 'KeyP') phone.toggle();
  if (e.code === 'Escape') phone.lower();
});
addEventListener('keyup', (e) => { keys.delete(e.code); touch(); });
addEventListener('blur', () => keys.clear());

/** V while you sit: around you, then all of your screens, then your own eyes. */
function otherAngle() {
  const name = floor.seatView.next();
  view = null;
  behind = 0;
  Object.assign(player, name === 'eyes' ? { zoom: 0, yaw: 0, pitch: 0.06 } : { zoom: SEATED.zoom, yaw: SEATED.yaw, pitch: SEATED.pitch });
}

/** What E and a click do. */
function act(thing) {
  if (!thing || (elevator.locked && thing.kind !== 'lift')) return;
  if (thing.kind === 'lift') ride(thing.to);
  else if (thing.kind === 'seat') sitDown();
  else if (thing.kind === 'reels') { if (mode === 'watch') { if (thing.on === 'like') floor.reels.like(); } else watch(); }
  else if (thing.kind === 'nobody') say('Nobody needs you right now');
  else if (isUp() || isClose(thing.id)) openScreen(thing.id, false, thing.on);
  else walkTo(thing.id, true);
}
function isClose(id) {
  const actor = director.actor(id);
  return !!actor && Math.hypot(actor.seat.x - player.x, actor.seat.z - player.z) < 3.2;
}

let lastWaiting = null;
/** The one who has waited longest, then the next one. Whoever got an answer is not in the list any more. */
function nextWaiting() {
  const list = [...agents.values()].filter((a) => a.status === 'needs_you').sort((a, b) => a.statusSince - b.statusSince);
  if (!list.length) { say('Nobody needs you right now'); return; }
  lastWaiting = list[(list.findIndex((a) => a.id === lastWaiting) + 1) % list.length].id;
  walkTo(lastWaiting, false);
}

let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
  canvas.focus({ preventScroll: true });
  touch();
});
canvas.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.over = true;
  if (!drag) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 4 && mode === 'walk') {
    if (isRound()) floor.seatView.turn(-dx * 0.0056, dy * 0.0042);
    else {
      if (player.auto && !player.auto.path.length) player.auto = null; // you look around: stop turning you to the desk
      takeOver();
      player.yaw += dx * 0.0052;
      player.pitch = THREE.MathUtils.clamp(player.pitch + dy * 0.0035, ...floor.tilt);
    }
  }
  touch();
});
canvas.addEventListener('pointerup', (e) => {
  const click = drag && drag.moved <= 4;
  drag = null;
  if (!click || flight.on || (mode !== 'walk' && mode !== 'watch')) return;
  act(pick(e.clientX, e.clientY));
});
canvas.addEventListener('dblclick', (e) => {
  const thing = mode === 'watch' ? pick(e.clientX, e.clientY) : null;
  if (thing?.on === 'video' && !floor.reels.feed.isLiked) floor.reels.like();
});
let scrolled = { at: 0, by: 0 }; // one push of a wheel or of two fingers is one video, however long it rolls on
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('pointerleave', () => { pointer.over = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  touch();
  if (mode === 'watch') {
    const t = performance.now();
    if (t - scrolled.at > 160) scrolled.by = 0;
    scrolled.at = t;
    if (scrolled.by === 0 && !flight.on && Math.abs(e.deltaY) > 2) { scrolled.by = e.deltaY; if (e.deltaY > 0) floor.reels.next(); else floor.reels.back(); }
    return;
  }
  if (isRound()) { floor.seatView.zoom(THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0016); return; }
  view = null;
  behind = 0;
  player.zoom = THREE.MathUtils.clamp(player.zoom + e.deltaY * 0.004, 0, 4.2);
  if (player.zoom < 0.7 && e.deltaY < 0) player.zoom = 0;
  if (player.zoom < 0.9 && player.zoom > 0 && e.deltaY > 0) player.zoom = 1;
}, { passive: false });

const pointer = { x: 0, y: 0, over: false };
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
/** What lies under the cursor: a button of the elevator, or whatever this floor has to offer. */
function pick(cx, cy) {
  ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const [button] = ray.intersectObjects(floor.panel.pickables, false);
  if (button && floor.clear(head, button.point, 0) >= 0.97) return { kind: 'lift', to: button.object.userData.elevator }; // it hangs on a wall
  return elevator.locked ? null : floor.under(ray, head);
}

// ---------------------------------------------------------------- camera
const camGoal = new THREE.Vector3();
const camLook = new THREE.Vector3();
const head = new THREE.Vector3();
const boom = new Spring(2.7);
const shoulder = new Spring(0.4); // how far the camera sits to the right of your head
const back = { x: new Spring(), z: new Spring(), yaw: new Spring(), pitch: new Spring() }; // it follows you a little later, softly
let still = 0; // seconds you have been standing

let low = 0; // 0 you stand, 1 you sit: then the camera is behind and above you, and sees all of your screens
// lift: metres up for every metre back. It looks a little to the right from the right side, so the desk is in the middle of what the
// directory and the phone leave free.
const SEATED = { eye: 1.24, zoom: 3.9, yaw: 0.1, pitch: 0.13, lift: 0.36, side: 0.35 };
let orbit = 0; // 1: you sit, and the camera is on its string around you (upstairs/seatview.js)
const isRound = () => !!floor.seat?.isDown && floor.seatView.isRound;
let stood = null; // { zoom } before you sat down
let behind = 0; // you see your office for the first time with your own eyes. How far behind you the camera was before, until you walk out of the car
function stepBack() { if (behind) view = { zoom: behind }; behind = 0; }
let view = null; // { yaw, pitch, zoom }: the camera comes round to this by itself, until you take over
/** You turn the camera yourself now. It still goes as far away as it was going to. */
function takeOver() { if (view) view = { zoom: view.zoom }; }

/** How far (0..1) the camera can go from your head. Doors that are not open yet are a wall. */
function reach(from, to) {
  const t = floor.clear(from, to);
  const wall = DIM.lobbyZ + DIM.wallT + 0.14;
  return elevator.locked && from.z > wall && to.z < wall ? Math.min(t, (wall - from.z) / (to.z - from.z)) : t;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();
/** How far (0..1) the camera can go from your head, with a look at where it is about to be. */
function roomBehind(yaw, flat) {
  return room((dx, dz, turned) => {
    const a = yaw + turned;
    from.set(head.x + dx, head.y, head.z + dz);
    if ((dx || dz) && reach(head, from) < 1) return 1; // you will not get there
    to.set(from.x + Math.cos(a) * shoulder.value - Math.sin(a) * flat, tmp.y, from.z + Math.sin(a) * shoulder.value + Math.cos(a) * flat);
    return reach(from, to);
  }, player.vx, player.vz);
}

const face = new THREE.Vector3();
/** Where the camera goes and what it looks at. true: that is you, through your own eyes. */
function placeCamera(dt) {
  const isFirst = placeBehind(dt);
  const on = isRound() ? 1 : 0;
  orbit = dt >= 1 ? on : THREE.MathUtils.clamp(orbit + (on ? dt : -dt) / 1.5, 0, 1);
  if (!orbit) return isFirst;
  const directory = document.querySelector('.dir.is-open');
  floor.seatView.update(dt, me.headPosition(face), { aside: directory ? Math.min(0.4, directory.offsetWidth / innerWidth) : 0, wide: camera.aspect, fov: THREE.MathUtils.degToRad(camera.fov) });
  const k = orbit * orbit * (3 - 2 * orbit);
  camGoal.lerp(floor.seatView.eye, k);
  camLook.lerp(floor.seatView.look, k);
  return camGoal.distanceTo(face) < 0.3;
}
function placeBehind(dt) {
  const jumped = Math.hypot(player.x - back.x.value, player.z - back.z.value) > 1.5; // you were put somewhere else
  if (jumped) { back.x.set(player.x); back.z.set(player.z); back.yaw.set(player.yaw); back.pitch.set(player.pitch); }
  const x = back.x.to(player.x, 0.09, dt);
  const z = back.z.to(player.z, 0.09, dt);
  const yaw = back.yaw.to(back.yaw.value + turn(back.yaw.value, player.yaw), 0.07, dt);
  const pitch = back.pitch.to(player.pitch, 0.07, dt);
  const fx = Math.sin(yaw);
  const fz = -Math.cos(yaw);
  low += ((floor.seat?.isDown ? 1 : 0) - low) * Math.min(1, dt * 2.8);
  const eyeH = 1.62 + (SEATED.eye - 1.62) * low;
  const lift = SEATED.lift * player.zoom * low;
  const first = player.zoom < 0.3;
  head.set(first ? player.x : x, eyeH, first ? player.z : z);
  if (first) {
    camGoal.copy(head);
    camGoal.y += elevator.offset;
    camLook.set(player.x + fx * Math.cos(pitch), eyeH - Math.sin(pitch), player.z + fz * Math.cos(pitch));
    boom.set(0);
    return first;
  }
  // Over the right shoulder, pulled in when a wall is in the way.
  // When you stop at a desk it slides further out, to the side the laptop is on, so you do not block the screen.
  let side = 0.4 + (SEATED.side - 0.4) * low;
  still = Math.hypot(player.vx, player.vz) > 0.3 ? 0 : still + dt;
  if (near?.laptop && still > 0.15) {
    const across = (near.laptop.x - player.x) * Math.cos(yaw) + (near.laptop.z - player.z) * Math.sin(yaw);
    side = across > -0.15 ? 0.95 : -0.95;
  }
  shoulder.to(side, 0.5, dt);
  const px = head.x + Math.cos(yaw) * shoulder.value;
  const pz = head.z + Math.sin(yaw) * shoulder.value;
  const flat = Math.cos(pitch) * player.zoom;
  tmp.set(px - fx * flat, eyeH + 0.12 + lift + Math.sin(pitch) * player.zoom, pz - fz * flat);
  const t = roomBehind(yaw, flat);
  const want = player.zoom * Math.max(0.12, t - 0.04);
  const isCut = boom.value > player.zoom * reach(head, tmp); // a corner came between you and the camera: rather fast than through a wall
  boom.to(want, jumped ? 1e-4 : isCut ? 0.06 : want < boom.value ? 0.13 : 0.55, dt); // in quickly, out gently, never at once
  const k = boom.value / player.zoom;
  camGoal.lerpVectors(head, tmp, k);
  camGoal.y = THREE.MathUtils.clamp(camGoal.y, 0.35, floor.ceiling(player, camGoal)) + elevator.offset;
  camLook.set(px + fx * 6, eyeH + 0.05 + lift - Math.sin(pitch) * 6, pz + fz * 6);
  return false;
}

// ---------------------------------------------------------------- each frame
let near = null; // what E would do something with
let hover = null; // what a click would
let moved = false; // until then the keys are shown at the bottom
let saying = '';
let sayUntil = 0;
function say(text) { saying = text; sayUntil = performance.now() + 3000; }
let roomName = '';

function movePlayer(dt) {
  let ix = 0;
  let iz = 0;
  for (const code of keys) if (MOVE[code]) { ix += MOVE[code][0]; iz += MOVE[code][1]; }
  const isLed = !!player.auto; // then `steer` turns you
  const turning = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyQ') ? 1 : 0);
  if (!isLed) {
    player.turn += (turning * 2.3 - player.turn) * ease(turning ? 9 : 14, dt);
    player.yaw += player.turn * dt;
  }
  if (view) {
    const k = Math.min(1, dt * 3);
    const { zoom, yaw = player.yaw, pitch = player.pitch } = view;
    player.yaw = turnTo(player.yaw, yaw, k);
    player.pitch += (pitch - player.pitch) * k;
    player.zoom += (zoom - player.zoom) * k;
    if (Math.abs(Math.sin((player.yaw - yaw) / 2)) + Math.abs(player.pitch - pitch) + Math.abs(player.zoom - zoom) < 0.01) { player.zoom = zoom; view = null; }
  }
  if (floor.seat?.holds) { // the chair has you
    if (isRound()) { floor.seatView.turn(-player.turn * dt, 0); player.yaw -= isLed ? 0 : player.turn * dt; }
    if (ix || iz) standUp();
    player.vx = 0;
    player.vz = 0;
    return 0;
  }
  if (elevator.locked) { ix = 0; iz = 0; }
  const top = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.6 : 1.9;
  let wx = 0;
  let wz = 0;
  if (ix || iz) {
    const l = Math.hypot(ix, iz);
    const fx = Math.sin(player.yaw);
    const fz = -Math.cos(player.yaw);
    wx = ((fx * iz + Math.cos(player.yaw) * ix) / l) * top;
    wz = ((fz * iz + Math.sin(player.yaw) * ix) / l) * top;
  } else if (player.auto) {
    const goal = player.auto.path[0];
    if (goal) {
      const dx = goal.x - player.x;
      const dz = goal.z - player.z;
      const d = Math.hypot(dx, dz);
      const last = player.auto.path.length === 1;
      const v = last ? Math.min(4.4, 0.8 + d * 2.4) : 4.4;
      wx = (dx / (d || 1)) * v;
      wz = (dz / (d || 1)) * v;
      if (d < (last ? 0.12 : 0.3) || (last && d < 0.65 && floor.isTaken(goal))) player.auto.path.shift();
      // On the last metres you already turn to what you came for.
      steer(player.auto.yaw ?? (last && d < 1.7 ? Math.PI - player.auto.ry : Math.atan2(dx, -dz)), 0.55, dt);
    } else {
      // There. Turn to the laptop before anything else.
      const { ry, then, yaw = Math.PI - ry, pitch = 0.2 } = player.auto;
      steer(yaw, 0.4, dt);
      player.ry = turnTo(player.ry, ry, ease(8, dt));
      player.pitch += (pitch - player.pitch) * ease(5, dt);
      if (Math.abs(Math.sin((player.yaw - yaw) / 2)) < 0.04 || then) { player.auto = null; then?.(); }
    }
  }
  if (floor.seat?.holds) return 0; // you just sat down
  const k = ease(wx || wz ? 8 : 11, dt);
  player.vx += (wx - player.vx) * k;
  player.vz += (wz - player.vz) * k;
  const speed = Math.hypot(player.vx, player.vz);
  const wasX = player.x;
  const wasZ = player.z;
  if (speed < 0.02) { player.vx = 0; player.vz = 0; }
  if (speed > 0.02) {
    moved ||= Math.hypot(player.x - layout.spawn.x, player.z - layout.spawn.z) > 2.5;
    ({ x: player.x, z: player.z } = floor.settle(player.x + player.vx * dt, player.z + player.vz * dt));
    player.ry = turnTo(player.ry, Math.atan2(player.vx, player.vz), ease(9, dt));
  }
  me.setPose(speed > 0.12 ? 'walk' : 'stand', { fade: speed > 0.12 ? 0.28 : 0.5 });
  // The feet go as fast as you really do, also along a wall.
  const real = Math.hypot(player.x - wasX, player.z - wasZ) / dt;
  player.pace += (Math.min(real, speed) - player.pace) * ease(14, dt);
  me.setSpeed(player.pace);
  return speed;
}

function sitDown() {
  const { path, ry } = floor.seat.come(player);
  player.auto = { path, ry, yaw: 0, then() {
    stood = { zoom: player.zoom };
    floor.seat.down(player);
    floor.seatView.set('shoulder');
    if (player.zoom < 0.3) player.zoom = SEATED.zoom; // from outside, or you would not see what becomes of you
    view = { yaw: SEATED.yaw, pitch: SEATED.pitch, zoom: player.zoom < 0.3 ? player.zoom : SEATED.zoom };
  } };
}
function standUp() {
  floor.seat.up();
  view = { yaw: player.yaw, pitch: 0.12, zoom: stood.zoom };
}

/** The shortest way round from one angle to another. */
function turn(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const turnTo = (from, to, k) => from + turn(from, to) * Math.min(1, k);
/** Turns your view towards an angle, starting and ending gently. `time` is about how long it takes. */
function steer(to, time, dt) {
  const w = 2 / time;
  const e = Math.exp(-w * dt);
  const goal = player.yaw + THREE.MathUtils.clamp(turn(player.yaw, to), -1.5, 1.5); // a half turn is not faster than a quarter
  const push = (player.turn + w * (player.yaw - goal)) * dt;
  const off = player.yaw - goal;
  player.turn = (player.turn - w * push) * e;
  player.yaw = goal + (off + push) * e;
}

const isSame = (a, b) => !!a && !!b && a.kind === b.kind && a.id === b.id && a.to === b.to;
const NAMES = { up: 'Your office', down: 'Severed floor' };

/** The words for a thing. byKey: E does it. Otherwise it takes a click. */
function hintOf(thing, byKey) {
  if (thing.kind === 'lift') return thing.to === elevator.floor ? null : byKey ? `E  ${NAMES[thing.to]}` : `Click to go to ${thing.to === 'up' ? 'your office' : 'the severed floor'}`;
  if (thing.kind === 'seat') return byKey ? 'E  Sit down' : 'Click to sit down';
  if (thing.kind === 'reels') return byKey ? 'E  Look closer' : 'Click to look closer';
  const agent = agents.get(thing.id);
  if (!agent) return null;
  const title = agent.title.replace(/\s+/g, ' ');
  return byKey ? `E  Open “${title}”` : `Click to open “${title}”`;
}

function lookAround() {
  const isInCar = player.z > DIM.lobbyZ;
  if (elevator.locked) near = null;
  else near = isInCar ? { kind: 'lift', to: isUp() ? 'down' : 'up' } : floor.ahead(player, head) ?? (player.z > DIM.lobbyZ - 2.6 ? { kind: 'lift', to: isUp() ? 'down' : 'up' } : null);
  if (!drag) { hover = pointer.over ? pick(pointer.x, pointer.y) : null; canvas.style.cursor = hover ? 'pointer' : ''; } // you move, so what is under it changes
  floor.point?.((hover ?? near)?.id ?? null);

  const thing = hover ?? near;
  let hint = thing && hintOf(thing, isSame(hover ?? near, near));
  if (floor.seat?.isDown) hint = `${hint ? `${hint}  ` : ''}V  Other angle  ${floor.reels?.isOn && isRound() ? '↓  Next video  ' : ''}W  Stand up`;
  if (!moved && !isUp()) hint = `${isInCar && hint ? `${hint}  ` : ''}WASD  Walk  Drag  Look  N  Who needs you  Tab  Directory`;
  if (elevator.locked) hint = null;
  hud.setHint(performance.now() < sayUntil ? saying : hint);

  const name = isInCar ? 'Elevator' : floor.roomName(player.x, player.z);
  if (name !== roomName) { roomName = name; hud.setRoom(name); }
  if (!isUp()) hud.setPlayer({ x: player.x, z: player.z, ry: Math.PI - player.yaw }, layout);
}

const AWAY = { x: 1e4, z: 1e4 }; // for the people downstairs, while you are not there
let slowTick = 0;
/** often: how many frames a second there are at the moment. */
function frame(dt, now, real, often) {
  // Few frames a second must not mean slow motion, and a long step must not jump through a wall.
  const steps = Math.ceil(dt / 0.05);
  let speed = 0;
  let elevatorBusy = 0;
  for (let i = 0; i < steps; i++) {
    if (mode === 'walk') speed = movePlayer(dt / steps);
    ({ elevatorBusy } = isUp() ? director.update(dt / steps, now, AWAY, AWAY) : director.update(dt / steps, now, player, camera.position, elevator.locked));
  }
  if (player.z < DIM.lobbyZ - 0.5) stepBack();
  elevator.update(dt, player.z > DIM.lobbyZ - 2.6 || (elevatorBusy && !isUp()));
  renderer.toneMappingExposure = elevator.light;
  if (floor.seat) {
    if (!player.auto) floor.seat.forget();
    floor.seat.update(dt, player);
  }
  me.root.position.set(player.x, 0, player.z);
  me.root.rotation.y = player.ry;

  if (flight.on) {
    flight.t = Math.min(1, flight.t + real / flight.dur); // real time, so a slow moment cannot leave you hanging
    const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
    camera.position.lerpVectors(flight.from, flight.to, k);
    camera.quaternion.slerpQuaternions(flight.fromQ, flight.toQ, k);
    if (isUp()) me.setVisible(camera.position.distanceTo(head) > 0.55);
    if (flight.t === 1) { flight.on = false; const f = flight.done; flight.done = null; f?.(); }
  } else if (mode === 'walk') {
    const first = placeCamera(dt);
    me.setVisible(!first && (orbit > 0 || boom.value > 0.55));
    camera.position.copy(camGoal);
    camera.lookAt(camLook);
  }
  slowTick += dt;
  if (mode === 'walk' && slowTick > 0.12) { slowTick = 0; lookAround(); }
  floor.draw(dt, now, often);
  const isRiding = elevator.state !== 'idle' && elevator.state !== 'asking';
  return speed > 0.02 || flight.on || !!player.auto || !!view || !!drag || keys.size > 0 || isRiding || !!floor.seat?.isMoving || (orbit > 0 && orbit < 1) || !!floor.reels?.isSliding;
}

// ---------------------------------------------------------------- how often to draw
// Full speed only while you move. Otherwise the floor ticks over slowly, and it stops completely
// while the tab is hidden or a screen fills the window, so the laptop's power stays with the agents.
let raf = 0;
let sleeper = 0;
let last = 0;
let moving = true;
const stats = { fps: 0, ms: 0, frames: 0, since: performance.now(), ratio: 1 };

const FULL = Infinity; // as often as the screen shows a picture, or every second time: see Pace
const pace = new Pace();
let fresh = true; // the last picture was from before you moved

function rate(t) {
  if (mode === 'screen') return 0;
  if (moving || t - lastInput < 1200) return FULL;
  if (floor.reels?.isOn) return !document.hasFocus() ? 15 : t - lastInput > 600000 ? 10 : 30; // a film plays
  if (!document.hasFocus()) return 6;
  return t - lastInput > 120000 ? 10 : 24;
}

function wake() {
  if (sleeper) { clearTimeout(sleeper); sleeper = 0; }
  if (!raf) raf = requestAnimationFrame(tick);
}

function tick(t) {
  raf = 0;
  pace.tick(t);
  if (!layout) { raf = requestAnimationFrame(tick); return; }
  const fps = rate(t);
  const gap = t - last;
  if (fps === FULL) {
    if (pace.isDue(gap)) draw(t, gap, fps);
    raf = requestAnimationFrame(tick);
  } else if (fps > 0) {
    fresh = true;
    if (gap >= 1000 / fps - 4) draw(t, gap, fps);
    sleeper = setTimeout(() => { sleeper = 0; if (!raf) raf = requestAnimationFrame(tick); }, Math.max(4, 1000 / fps - 12));
  }
}

function draw(t, gap, fps) {
  const steady = moving && !fresh && gap < 100;
  // The first step after standing still must not count the pause before it.
  const step = rate(t) === FULL ? pace.time(gap, fresh) : Math.min(250, gap);
  fresh = false;
  last = t;
  const began = performance.now();
  moving = frame(step / 1000, t / 1000, gap / 1000, Math.min(fps, 1000 / pace.step));
  stats.ms += (performance.now() - began - stats.ms) * 0.05;
  if (steady) adapt(gap, t);
  stats.frames++;
  if (t - stats.since > 1000) { stats.fps = Math.round((stats.frames * 1000) / (t - stats.since)); stats.frames = 0; stats.since = t; }
}

// If the laptop is busy: first every second picture of a fast screen, then fewer pixels. Back again when it has time.
const maxRatio = Math.min(devicePixelRatio || 1, 1.5);
stats.ratio = maxRatio;
function adapt(gap, t) {
  const word = pace.judge(gap, t);
  if (word === 'slower') {
    if (pace.every === 1 && pace.beat < 12) pace.every = 2;
    else if (stats.ratio > 0.75) setRatio(stats.ratio - 0.25);
  } else if (word === 'faster') {
    if (stats.ratio < maxRatio) setRatio(stats.ratio + 0.25);
    else pace.every = 1;
  }
}
function setRatio(r) {
  stats.ratio = THREE.MathUtils.clamp(r, 0.75, maxRatio);
  post.setQuality(stats.ratio < 1 ? 'low' : 'high');
  resize();
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  post.setSize(innerWidth, innerHeight, stats.ratio);
  wake();
}
addEventListener('resize', () => { pace.forget(); resize(); });
addEventListener('focus', touch);
// The graphics chip was taken away and given back, for example after sleep. Start clean.
canvas.addEventListener('webglcontextrestored', () => location.reload());
document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); fresh = true; touch(); } });

resize();
const ready = setInterval(async () => {
  if (!layout) return;
  clearInterval(ready);
  try { await returnToPlace(); } finally { isBack = true; sessionStorage.removeItem('place'); }
  document.body.classList.add('ready');
  setTimeout(openOffice, 3000); // the first ride needs no waiting then
}, 30);

// For checks from the console: floor.stats, floor.player, floor.open('id'), await floor.go('office').
window.floor = {
  stats, player, layout: () => layout, director, renderer, camera, agents: () => [...agents.values()], open: openScreen, jumpTo, walkTo, mode: () => mode, feed,
  go, ride, elevator, frame: (dt) => frame(dt, performance.now() / 1000, dt, 60), name: () => floor.name, scene: () => floor.scene, world, office: () => office, upstairs: () => office?.up, near: () => near,
};
