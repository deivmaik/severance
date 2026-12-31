// One camera screen per person: a live picture of them and their laptop downstairs, so you never have to go down.
//
// The screens hang on an arc between the desk and the window (cameras/places.js). Pictures are taken one per call
// of film(), in turn (cameras/turns.js), from a camera over the person's shoulder (cameras/spots.js), and developed into
// one shared texture (cameras/darkroom.js). What the glass looks like is in cameras/panels.js, its words in captions.js.
import * as THREE from 'three';
import { ARC, ceilingAt } from './plan.js';
import { createCaptions, captionOf, lunchSign, card, YOU } from './cameras/captions.js';
import { createDarkroom, MOST } from './cameras/darkroom.js';
import { panelShapes, glassMaterial, metalMaterial, cableShape, hangAt, typeSize, FACE, HANG } from './cameras/panels.js';
import { placeScreens, besideRow, besideSize } from './cameras/places.js';
import { spotFor, aim, boredom, zoomed, fovOf, LENS } from './cameras/spots.js';
import { createTurns, weightOf } from './cameras/turns.js';

const HALL_CAM = 'hall'; // CAM 00, the one that films you
const EMPTY = 'empty'; // the only screen when nobody is in
const HALL_SPOT = { at: [1.5, 2.2, -12.4], to: [-0.1, 1.7, -17.4], fov: 38 }; // behind your chair
const SEATS = 60; // people on the wall; the other layers are for the hall and for screens on their way out
const OPEN = 0.5; // seconds a screen takes to open or to close
const GLIDE = 1.2; // and to move over when the wall is hung anew
const FAR = 14; // metres; from here on half as many pictures are enough
const REST = 1 / 15; // seconds between two pictures of the same person: a small team does not need every frame
const ASLEEP = 100; // the number of a camera that has nodded off
const CODE = { working: 0, needs_you: 1, done: 2, idle: 3, failed: 4 };
const ease = (t) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

export function createCameras({ renderer }) {
  const group = new THREE.Group();
  const darkroom = createDarkroom({ renderer });
  const captions = createCaptions({ renderer });
  const turns = createTurns();
  const { material: glass, uniforms } = glassMaterial({ pictures: darkroom.texture, captions: null });

  // Both meshes share their places. The glass is drawn last, over what can be seen through it.
  const cams = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  const now = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  const front = new THREE.InstancedMesh(new THREE.BufferGeometry(), glass, MOST);
  const metal = new THREE.InstancedMesh(new THREE.BufferGeometry(), metalMaterial(), MOST);
  metal.instanceMatrix = front.instanceMatrix;
  const cables = new THREE.InstancedMesh(cableShape(), metal.material, MOST * 2);
  for (const m of [front, metal, cables]) { m.frustumCulled = false; m.count = 0; group.add(m); }
  front.renderOrder = 5;

  const screens = new Map(); // agent id -> screen
  const pickables = [];
  const plane = new THREE.PlaneGeometry(1, 1);
  const noDesk = card('No desk yet', 'Facilities has been told');
  const nobody = card('Nobody in today');
  const sign = lunchSign();
  let lines = []; // the cables: { a, y, from: { a, y }, to: { a, y } }
  let width = 0; // of the screens now
  let moving = false; // something still glides
  let stale = true; // something about a screen changed
  let pointed = null;
  let filmedAt = 0;
  let slide = GLIDE; // seconds since the cables started to move, less than 0 while they wait
  let asking = false; // somebody needs you

  // ---------------------------------------------------------------- who is on the wall

  const freeLayer = () => { const used = new Set([...screens.values()].map((s) => s.layer)); let i = 1; while (used.has(i)) i++; return i; };

  /** list: [{ agent, seat }] in the order of the desks. seat is null for someone without a desk. */
  function setPeople(list) {
    const shown = list.slice(0, SEATS);
    const here = new Set(shown.length ? shown.map((p) => p.agent.id) : [EMPTY]);
    for (const s of screens.values()) if (!here.has(s.id) && s.id !== HALL_CAM && !s.leaving) { s.leaving = moving = true; turns.remove(s.id); }
    const going = [...screens.values()].filter((s) => s.leaving);
    if (shown.length + 1 + going.length > MOST) for (const s of going.splice(0)) screens.delete(s.id);
    const alive = Math.max(1, shown.length) + 1 + going.length;
    if (darkroom.fit(alive)) for (const s of screens.values()) { s.seen = 0; s.pinned = false; }
    if (captions.fit(alive)) {
      uniforms.uCaptions.value = captions.texture;
      for (const s of screens.values()) { s.said = ''; if (s.id === HALL_CAM) s.caption = YOU; }
    }

    // One thing after the other, so that it stays calm: whoever left closes, the others move over, then a new one opens.
    const places = placeScreens(Math.max(1, shown.length));
    const { w } = places[0];
    const wait = going.length ? OPEN * 0.7 : 0;
    const opensIn = width ? wait + GLIDE * (w === width ? 0.4 : 0.8) : 0;
    shown.forEach(({ agent, seat }, i) => {
      let s = screens.get(agent.id);
      if (s) s.leaving = false;
      else { s = newScreen(agent.id, opensIn); screens.set(agent.id, s); }
      s.agent = agent;
      if (s.seat?.id !== seat?.id) { s.seat = seat; s.spot = seat ? spotFor(seat) : null; s.pinned = false; }
      s.card = seat ? null : noDesk;
      if (seat) turns.add(s.id, { room: seat.roomId, rest: REST }); else turns.remove(s.id);
      goTo(s, -places[i].ry, places[i].y, w, wait);
      const caption = captionOf(agent, w);
      const key = JSON.stringify(caption);
      if (key !== s.said) { s.said = key; s.caption = caption; }
    });
    if (!shown.length) {
      if (!screens.has(EMPTY)) screens.set(EMPTY, newScreen(EMPTY, opensIn));
      const s = screens.get(EMPTY);
      s.card = nobody;
      s.leaving = false;
      goTo(s, -places[0].ry, places[0].y, w, wait);
    }
    hangHallCam(places, w, wait, opensIn);
    hangCables(places, w, wait);
    asking = shown.some((p) => p.agent.status === 'needs_you');
    if (w !== width) {
      width = w;
      front.geometry.dispose();
      metal.geometry.dispose();
      const shapes = panelShapes(w, shown.length);
      front.geometry = shapes.glass;
      front.geometry.setAttribute('aCam', cams);
      front.geometry.setAttribute('aNow', now);
      metal.geometry = shapes.metal;
    }
    stale = true;
    pickables.length = 0;
    for (const s of screens.values()) if (!s.leaving && s.agent) pickables.push(s.pick);
    print(Infinity);
  }

  function newScreen(id, opensIn) {
    const pick = new THREE.Mesh(plane); // never drawn, only hit by rays, so it stays out of the scene
    pick.matrixAutoUpdate = false;
    pick.userData.agentId = id;
    return { id, layer: id === HALL_CAM ? 0 : freeLayer(), agent: null, seat: null, spot: null, a: 0, y: 0, w: 0, from: null, to: null, t: 0, open: 0, opensIn, seen: 0, glow: 0, wants: false, said: '', caption: null, card: null, pinned: false, leaving: false, asleep: false, wide: 0, filmedAt: 0, pick, center: new THREE.Vector3(), normal: new THREE.Vector3() };
  }

  function goTo(s, a, y, w, wait) {
    if (s.to && s.to.a === a && s.to.y === y && s.to.w === w) return;
    if (!s.to) { s.a = a; s.y = y; s.w = w; } // a new one opens where it belongs
    s.from = { a: s.a, y: s.y, w: s.w };
    s.to = { a, y, w };
    s.t = -wait;
    moving = true;
    s.center.set(ARC.x + Math.sin(a) * ARC.r, y, ARC.z - Math.cos(a) * ARC.r);
    s.normal.set(-Math.sin(a), 0, Math.cos(a));
    s.pick.matrixWorld.makeRotationY(-a).scale(tmp.set(w, w * FACE.h, 1)).setPosition(s.center);
  }

  /** One small screen more, when there is room for it. */
  function hangHallCam(places, w, wait, opensIn) {
    const size = besideSize(w);
    const spot = besideRow(places, size);
    let s = screens.get(HALL_CAM);
    if (!spot) { if (s) { screens.delete(HALL_CAM); turns.remove(HALL_CAM); } return; }
    if (!s) { s = newScreen(HALL_CAM, opensIn); s.caption = YOU; screens.set(HALL_CAM, s); turns.add(HALL_CAM, { room: HALL_CAM, rest: 1 }); }
    goTo(s, spot.a, spot.y, size, wait);
  }

  /** Two cables for every screen. Screens above each other share them, so each cable ends at the lowest one it holds. */
  function hangCables(places, w, wait) {
    const ends = new Map();
    const hang = (a, half, bottom) => {
      for (const side of [-1, 1]) {
        const at = a + (side * half) / ARC.r;
        const key = Math.round(at * 2000);
        const e = ends.get(key);
        if (!e) ends.set(key, { a: at, y: bottom }); else e.y = Math.min(e.y, bottom);
      }
    };
    for (const p of places) hang(-p.ry, hangAt(w), p.y - (w * FACE.h) / 2 + 0.02);
    const hall = screens.get(HALL_CAM);
    if (hall) hang(hall.to.a, (hangAt(w) * hall.to.w) / w, hall.to.y - (hall.to.w * FACE.h) / 2 + 0.01);
    const next = [...ends.values()].sort((p, q) => p.a - q.a);
    // Cables that stay slide over, new ones come down from the roof.
    if (next.length === lines.length && next.every((to, i) => to.a === lines[i].to.a && to.y === lines[i].to.y)) return;
    lines = next.map((to, i) => {
      const old = lines[i];
      const from = old ? { a: old.a, y: old.y } : { a: to.a, y: ceilingAt(...along(to.a)) };
      return { ...from, from, to };
    });
    cables.count = lines.length;
    slide = -wait;
    moving = true;
  }

  const along = (a, r = ARC.r + HANG) => [ARC.x + Math.sin(a) * r, ARC.z - Math.cos(a) * r];

  /** Paint captions that changed, a few at a time. */
  function print(most) {
    for (const s of screens.values()) {
      if (!s.caption) continue;
      if (most-- <= 0) return;
      captions.paint(s.caption, s.layer);
      s.caption = null;
    }
  }

  // ---------------------------------------------------------------- each frame

  const tmp = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const view = new THREE.Frustum();
  const vp = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  let second = -1;

  function update(dt, time, camera) {
    uniforms.uTime.value = time % 3600;
    setClock();
    print(2);
    // While somebody needs you, everybody else steps back a little.
    const back = uniforms.uAsking.value;
    if (back !== Number(asking)) uniforms.uAsking.value = asking ? Math.min(1, back + dt * 1.5) : Math.max(0, back - dt * 1.5);
    for (const s of screens.values()) {
      const glow = s.id === pointed ? 1 : 0;
      if (s.glow !== glow) { s.glow += Math.sign(glow - s.glow) * Math.min(Math.abs(glow - s.glow), dt * 6); stale = true; }
      if (s.wants && s.seen < 1) { s.seen = Math.min(1, s.seen + dt * 3); stale = true; }
    }
    if (moving) glide(dt);
    if (stale) writeScreens();
    if (!camera) return;
    // Only what you can see is worth a picture: in view, and from the front.
    view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of screens.values()) {
      if (s.leaving || !s.to) continue;
      ball.center.copy(s.center);
      ball.radius = s.to.w * 0.55;
      const d = tmp.subVectors(camera.position, s.center);
      const inView = d.dot(s.normal) > 0 && view.intersectsSphere(ball);
      if (s.card) { if (!s.pinned) { darkroom.pin(s.card, s.layer); s.pinned = s.wants = true; } continue; }
      turns.weigh(s.id, weightOf({ status: s.agent?.status ?? 'idle', pointed: s.id === pointed, inView, far: d.lengthSq() > FAR * FAR }));
    }
  }

  function setClock() {
    const date = new Date();
    if (date.getSeconds() === second) return;
    second = date.getSeconds();
    const c = uniforms.uClock.value;
    [date.getHours(), date.getMinutes(), second].forEach((v, i) => { c[i * 3] = Math.floor(v / 10); c[i * 3 + 1] = v % 10; if (i < 2) c[i * 3 + 2] = 10; });
  }

  function glide(dt) {
    if (dt >= 1) dt = 60; // nobody was here to see it, so it is done
    slide = Math.min(GLIDE, slide + dt);
    moving = slide < GLIDE;
    stale = true;
    for (const s of screens.values()) {
      s.t = Math.min(GLIDE, s.t + dt);
      const k = ease(s.t / GLIDE);
      s.a = s.from.a + (s.to.a - s.from.a) * k;
      s.y = s.from.y + (s.to.y - s.from.y) * k;
      s.w = s.from.w + (s.to.w - s.from.w) * k;
      s.opensIn = Math.max(0, s.opensIn - dt);
      if (s.leaving) s.open = Math.max(0, s.open - dt / OPEN);
      else if (!s.opensIn) s.open = Math.min(1, s.open + dt / OPEN);
      if (s.leaving && !s.open) screens.delete(s.id);
      else if (s.t < GLIDE || s.leaving || s.open < 1) moving = true;
    }
    const k = ease(slide / GLIDE);
    lines.forEach((c, i) => {
      c.a = c.from.a + (c.to.a - c.from.a) * k;
      c.y = c.from.y + (c.to.y - c.from.y) * k;
      const [x, z] = along(c.a);
      const top = ceilingAt(x, z) + 0.35; // into the ribs
      m4.makeScale(1, top - c.y, 1).setPosition(x, top, z);
      cables.setMatrixAt(i, m4);
    });
    cables.instanceMatrix.needsUpdate = true;
  }

  function writeScreens() {
    stale = false;
    let i = 0;
    for (const s of screens.values()) {
      if (s.opensIn) continue;
      const k = s.w / width;
      const way = Math.max(0, s.t) / GLIDE;
      const r = ARC.r - 4 * way * (1 - way) * 0.3 * ((s.layer * 0.618) % 1); // on the way each keeps its own distance, so none cuts through another
      m4.makeRotationY(-s.a).scale(tmp.set(k, k * Math.max(0.004, ease(s.open)), k)).setPosition(ARC.x + Math.sin(s.a) * r, s.y, ARC.z - Math.cos(s.a) * r);
      front.setMatrixAt(i, m4);
      cams.setXYZ(i, s.layer, s.asleep ? ASLEEP : s.layer, s.agent ? CODE[s.agent.status] ?? 0 : 0);
      const hall = s.id === HALL_CAM;
      now.setXYZW(i, s.seen, s.glow, s.agent || hall ? 1 : 0, s.spot || hall ? typeSize(s.to.w) : 0);
      i++;
    }
    front.count = metal.count = i;
    front.instanceMatrix.needsUpdate = cams.needsUpdate = now.needsUpdate = true;
  }

  // ---------------------------------------------------------------- filming

  const lens = new THREE.PerspectiveCamera(LENS.fov, LENS.aspect, LENS.near, LENS.far);
  const hallLens = new THREE.PerspectiveCamera(HALL_SPOT.fov, LENS.aspect, 0.3, 400);
  hallLens.position.set(...HALL_SPOT.at);
  hallLens.lookAt(...HALL_SPOT.to);
  const target = new THREE.Vector3();

  /**
   * Take the next picture. scene, world, people, director: the floor downstairs. hall: this scene, for CAM 00.
   * Returns who was filmed, or null.
   */
  function film({ scene, world, people, director, time, hall = null, me = null }) {
    const id = turns.next(time);
    if (!id) return null;
    const s = screens.get(id);
    if (id === HALL_CAM) {
      if (!hall) return null;
      const hidden = me && !me.mesh.visible; // you do not see yourself when you look through your own eyes, but CAM 00 does
      if (hidden) me.setVisible(true);
      darkroom.take(hall, hallLens, s.layer, null);
      if (hidden) me.setVisible(false);
      s.wants = true;
      return id;
    }
    const actor = director.actor(id);
    if (actor?.dirty && actor.lidTo) director.refreshScreen(id, time);
    const asks = s.agent.status === 'needs_you';
    const quiet = asks ? 0 : (Date.now() - s.agent.lastActivityAt) / 1000;
    s.wide = s.seen ? zoomed(s.wide, asks, time - s.filmedAt) : Number(asks);
    s.filmedAt = time;
    lens.fov = fovOf(s.wide);
    lens.updateProjectionMatrix();
    lens.position.copy(s.spot.at);
    lens.lookAt(target.copy(aim(s.spot, time, quiet, s.wide, target)));
    const asleep = s.spot.nods && boredom(s.spot.seed, time, quiet) > 0.9;
    if (s.asleep !== asleep) { s.asleep = asleep; stale = true; }
    lens.updateMatrixWorld();
    world.update(0, time, lens);
    for (const a of director.actors()) {
      const p = a.person.root.position;
      a.person.setVisible(world.isRoomVisible(a.seat.roomId) && Math.hypot(p.x - lens.position.x, p.z - lens.position.z) > 0.55);
    }
    people.update(Math.min(1, time - filmedAt), time, lens, scene);
    filmedAt = time;
    const away = actor && Math.hypot(actor.person.root.position.x - s.seat.x, actor.person.root.position.z - s.seat.z) > 0.3;
    darkroom.take(scene, lens, s.layer, away ? sign : null);
    s.wants = true;
    return id;
  }

  return {
    group, pickables, setPeople, film, update,
    /** Whose screen the pointer is on, or null. */
    point(id) { pointed = id; },
    place(id) {
      const s = screens.get(id);
      return s?.to ? { center: s.center, normal: s.normal, width: s.to.w, height: s.to.w * FACE.h } : null;
    },
  };
}
