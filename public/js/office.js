// Your office upstairs, as the game asks about it. It answers the same questions as severed.js, so main.js never asks which
// floor it is on. It is loaded when it is first needed, or earlier while you stand still.
//
// While you are up here the people downstairs carry on, and the camera screens film them.
//
// When you sit down at the desk you do what everybody does: the wide screen turns into an endless feed (reels/), and you sink in.
//
// Things: { kind: 'agent', id, on? }, { kind: 'seat' }, { kind: 'reels' }, or { kind: 'nobody' } for a screen that would show who waits.
import * as THREE from 'three';
import { createUpstairsSlowly } from './upstairs.js';
import { createPeople } from './people.js';
import { createScreen } from './screens.js';
import { createElevatorPanel } from './elevator.js';
import { createOverview } from './upstairs/overview.js';
import { deskOrder } from './upstairs/cameras/order.js';
import { createFigure } from './upstairs/figure.js';
import { createSitting } from './upstairs/sitting.js';
import { createSeatView } from './upstairs/seatview.js';
import { PASSAGE_WALLS, SEAT, ULTRAWIDE, ceilingAt, clearOfThings, clearUpstairs, hangScreens, insideUpstairs, resolveUpstairs } from './upstairs/plan.js';
import { placeScreens } from './upstairs/cameras/places.js';

const LOOK = 12; // metres from which E opens the screen you look at
const NEAR_CHAIR = 1.15;
const GONE = 45; // seconds of scrolling until you are not really here any more
const DIM = 0.3; // so much darker is the room by then
const AIM = 0.09; // so far beside a screen, in radians, you still look at it

/**
 * down: { scene, world, people, director } of the severed floor. agents(): all of them by id. pause(): resolves when a short stop of the
 * picture is least noticed.
 */
export async function openOffice({ renderer, camera, post, down, agents, pause }) {
  const up = await createUpstairsSlowly({ renderer, pause });
  await pause();
  const { cameras, furniture, hall, scene, sun } = up;
  const figure = createFigure({ layers: down.people.layers, sun, floor: hall.group.getObjectByName('floor') });
  const mine = createPeople({ scene, layers: down.people.layers, material: figure.material });
  mine.walls = PASSAGE_WALLS;
  const me = mine.add('player', { seed: 'player', role: 'player' });
  figure.dress(me);
  const panel = createElevatorPanel({ light: 0.6 }); // the car is dim up here
  scene.add(panel.group);
  const seat = createSitting({ chair: furniture.chair, me });

  // The two screens on the desk. The MacBook keeps the last chat you had open.
  const overview = createOverview();
  furniture.ultrawide.material.map = overview.texture;
  const { macbook, ultrawide } = furniture;
  const page = createScreen();
  const empty = macbook.material.map;
  const macbookPlace = placeOf(macbook.geometry);
  let last = null;
  let list = [];

  const seatView = createSeatView();
  const reelAt = new THREE.Vector3(ULTRAWIDE.x, ULTRAWIDE.y, ULTRAWIDE.z);
  let reels = null; // once it is built
  let sunk = 0; // how far the room has gone away, 0..1
  async function buildReels() {
    await pause();
    const { createReels } = await import('./reels/app.js');
    const made = await createReels({ renderer, screen: ultrawide });
    made.setPeople(list);
    await made.warm();
    const { material } = ultrawide;
    ultrawide.material = made.material;
    const built = post.prepare(scene, camera);
    ultrawide.material = material;
    await built;
    reels = made;
    made.warmAll(pause);
  }
  /** You sit: the feed begins. You get up: it was never there. */
  function scroll(dt) {
    if (!reels) return;
    const { body } = me;
    if (seat.isSeated && !reels.isOn) {
      reels.start();
      body.doom = 0;
      me.setPose('sit_scroll', { fade: 1.3 });
      me.lookAt(reelAt);
    } else if (!seat.isSeated && reels.isOn) {
      reels.stop();
      me.lookAt(null);
    }
    if (reels.isOn) {
      body.doom = Math.min(1, body.doom + dt / GONE);
      for (const event of reels.update(dt)) {
        if (event === 'flick') body.swiped = 0;
        if (event === 'like') body.laugh = 1;
      }
    }
    const isAway = reels.isOn && (seatView.isRound || reels.isClose);
    sunk += ((isAway ? 0.35 + 0.65 * body.doom : 0) - sunk) * (1 - Math.exp(-dt * (isAway ? 0.9 : 4)));
    const room = 1 - DIM * sunk;
    renderer.toneMappingExposure *= room;
    reels.setGain(1 / room);
    figure.light(reels.texture, reels.isOn ? 2.6 + 2.4 * sunk : 0);
  }

  const chairBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1, 0.66)); // never drawn, only hit by rays, so it stays out of the scene
  chairBox.matrixWorld.makeTranslation(SEAT.x, 0.5, SEAT.z);

  function sync(layout, all) {
    list = all;
    const wall = deskOrder(layout, all, (id) => down.director.actor(id)?.seat);
    cameras.setPeople(wall);
    hangScreens(placeScreens(Math.max(1, wall.length)));
    overview.draw(all);
    reels?.setPeople(all);
    showLast();
  }
  function showLast() {
    const agent = agents().get(last);
    if (agent) page.draw(agent);
    macbook.material.map = agent ? page.texture : empty;
  }

  const whoWaits = () => list.reduce((a, b) => (b.status === 'needs_you' && (!a || b.statusSince < a.statusSince) ? b : a), null)?.id;

  function under(ray, head) {
    const targets = [...cameras.pickables, ultrawide, macbook];
    if (!seat.holds) targets.push(chairBox);
    const [hit] = ray.intersectObjects(targets, false);
    if (!hit || clearUpstairs(head, hit.point) < 1) return null;
    if (hit.object === chairBox) return { kind: 'seat' };
    if (hit.object === macbook) return agents().has(last) ? { kind: 'agent', id: last, on: 'macbook' } : null;
    if (hit.object === ultrawide && reels?.isOn) { const on = reels.at(hit.uv.x, hit.uv.y); return agents().has(on) ? { kind: 'agent', id: on } : { kind: 'reels', on }; }
    const id = hit.object === ultrawide ? overview.at(hit.uv.x, hit.uv.y) ?? whoWaits() : hit.object.userData.agentId;
    return agents().has(id) ? { kind: 'agent', id } : { kind: 'nobody' };
  }

  // What you look at: the thing in the middle of the picture, or the screen that is nearly there.
  const middle = new THREE.Raycaster();
  const center = new THREE.Vector2();
  const to = new THREE.Vector3();
  function ahead(player, head) {
    if (!seat.holds && Math.hypot(player.x - SEAT.x, player.z - SEAT.z) < NEAR_CHAIR) return { kind: 'seat' };
    if (reels?.isOn && seatView.isRound) return { kind: 'reels' };
    middle.setFromCamera(center, camera);
    const thing = under(middle, head);
    if (thing?.kind === 'reels') return thing;
    if (thing?.kind === 'agent' && (thing.on || Math.hypot(player.x - SEAT.x, player.z - SEAT.z) < LOOK)) return thing;
    let best = AIM;
    let id = null;
    for (const { userData } of cameras.pickables) {
      const s = cameras.place(userData.agentId);
      to.subVectors(s.center, middle.ray.origin);
      const d = to.length();
      if (d > LOOK + 4 || to.dot(s.normal) > 0) continue;
      const off = Math.max(0, to.angleTo(middle.ray.direction) - Math.atan((s.width / 2) / d));
      if (off < best) { best = off; ({ agentId: id } = userData); }
    }
    return id && Math.hypot(player.x - SEAT.x, player.z - SEAT.z) < LOOK && clearUpstairs(head, cameras.place(id).center) >= 1 ? { kind: 'agent', id } : null;
  }

  // ---------------------------------------------------------------- each frame

  let filmIn = 0;
  let glanceIn = 0;
  const shoot = { ...down, hall: scene, time: 0 };

  /** often: frames a second now. When it is quiet up here, pictures are taken less often too. */
  function draw(dt, now, often) {
    scroll(dt);
    figure.update(dt, me);
    mine.update(dt, now, camera);
    up.update(dt, now, camera);
    camera.updateMatrixWorld();
    filmIn -= dt;
    if (filmIn <= 0 && !up.garden.isMirroring) { film(now); filmIn = reels?.isClose ? 1 : often > 30 ? 1 / 40 : 1 / 12; } // one extra picture a frame
    glanceIn -= dt;
    if (glanceIn <= 0) { glanceIn = 5; overview.draw(list); } // only the minutes can have changed
    post.render(scene, up.look);
  }
  function film(now) {
    const wasShown = figure.isShown;
    figure.show(true); // you do not see yourself when you look through your own eyes, but the camera behind your chair does
    shoot.time = now;
    cameras.film(shoot);
    figure.show(wasShown);
  }

  // ---------------------------------------------------------------- before the doors open

  await pause();
  // The shaders first, on the graphics driver's own time. Then the baked light and what shiny things mirror, and one picture that
  // nobody sees, for all that is left.
  sync(down.layout(), [...agents().values()]);
  await post.prepare(scene, camera);
  await pause();
  await hall.ready;
  up.update(1, 0, camera); // the screens hang at once
  post.rehearse(scene, camera);
  const reelsReady = buildReels().catch((error) => console.error(error)); // without them the wide screen stays what it is

  return {
    name: 'office', scene, me, panel, seat, seatView, reelsReady,
    get reels() { return reels; }, sync, under, ahead, draw,
    tilt: [-0.95, 0.75], // up to the opening in the roof
    setDoors: hall.setDoors,
    settle: (x, z) => resolveUpstairs(x, z),
    isTaken: () => false,
    isInside: (x, z) => insideUpstairs(x, z, 0.2),
    clear: (a, b, pad) => Math.min(clearUpstairs(a, b, pad), clearOfThings(a, b)),
    ceiling: (player, eye) => ceilingAt(eye.x, eye.z) - 0.2,
    roomName: () => 'Your office',
    screenOf: (id, now, on) => (on === 'macbook' ? macbookPlace : cameras.place(id)),
    point: (id) => cameras.point(id),
    /** The chat you had open last. */
    setLast(id) { last = id; showLast(); },
    get last() { return last; },
    /** Everything hangs and stands where it belongs, before you see it. */
    arrive(now) { filmIn = 0; up.update(1, now, camera); },
    /** Straight in front of the feed: where the eye goes, and what it looks at. share: how much of the height of the picture the video fills. */
    closeUp(fov, aspect, share = 0.93) {
      const back = (ULTRAWIDE.h * reels.height) / share / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      // The glass bends towards you, so you see less of it to the sides than of a flat one.
      const r = ULTRAWIDE.curve;
      const slope = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
      let turn = 0.2;
      for (let i = 0; i < 6; i++) turn = Math.asin(Math.min(1, (slope * (back - r * (1 - Math.cos(turn)))) / r));
      return { eye: reelAt.clone().setZ(reelAt.z + back), at: reelAt, half: (turn * r) / ULTRAWIDE.w };
    },
    up, overview,
  };
}

/** Where a flat screen is, from its own corners. */
function placeOf(geometry) {
  const { position: p, uv } = geometry.attributes;
  const corner = (u, v) => { for (let i = 0; i < p.count; i++) if (Math.abs(uv.getX(i) - u) + Math.abs(uv.getY(i) - v) < 0.01) return new THREE.Vector3().fromBufferAttribute(p, i); return null; };
  const low = corner(0, 0);
  const across = corner(1, 0).sub(low);
  const upwards = corner(0, 1).sub(low);
  return {
    center: low.clone().addScaledVector(across, 0.5).addScaledVector(upwards, 0.5),
    normal: new THREE.Vector3().crossVectors(across, upwards).normalize(),
    width: across.length(), height: upwards.length(),
  };
}
