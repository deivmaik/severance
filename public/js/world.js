// The place: rooms, corridor, elevator and everything that stands in them.
//
// How it stays cheap: every room has the same plan, so light is baked once and all furniture is instanced.
// Only rooms whose door is on screen are drawn (world/visibility.js), and nothing here allocates per frame.
import * as THREE from 'three';
import { bakeRoom, bakeDesks, bakeCorridor } from './world/bake.js';
import { RoomBatch } from './world/batch.js';
import { createVisibility } from './world/visibility.js';
import * as tex from './world/textures.js';
import * as mat from './world/materials.js';
import * as furniture from './world/furniture.js';
import * as laptop from './world/laptop.js';
import * as shell from './world/shell.js';
import { PROPS, pickProps, stickerGeometry } from './world/props.js';
import { merge, hash } from './world/geo.js';

const SILVER = new THREE.Color('#b4b7ba');
const SPACE_BLACK = new THREE.Color('#515257');

// Lamp colour, how far it glows (0 = bulb only) and whether it breathes.
const LIGHTS = {
  off: { bulb: '#d5dad3', power: 0.6, glow: 0, pulse: 0 },
  working: { bulb: '#c9f5dc', power: 1.7, glow: 0.05, pulse: 0 },
  needs_you: { bulb: '#ffa61f', power: 4.2, glow: 1, pulse: 1 },
  done: { bulb: '#8fc4ff', power: 1.7, glow: 0.05, pulse: 0 },
  failed: { bulb: '#ff3d2a', power: 3.2, glow: 0.5, pulse: 0 },
};

export function createWorld({ renderer, scene }) {
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const pickables = [];
  const kept = []; // textures, materials and shapes that live as long as the world
  const keep = (x) => { kept.push(x); return x; };
  const cloud = keep(tex.cloudTexture());

  let assets = null; // shapes and light shared by every room, made on the first setLayout
  let floor = null; // everything that depends on the current layout

  function makeAssets(layout) {
    const { dim } = layout;
    const room = bakeRoom(dim, layout.rooms[0]);
    const [seat] = layout.rooms[0].seats;
    const desks = bakeDesks(dim, furniture.BOSS_LAMP, Math.abs(seat.laptop.x - seat.desk.x));
    const corridor = bakeCorridor(dim);
    const deskShadow = keep(tex.lightTexture(desks));
    const wood = keep(tex.woodTexture());
    const pod = furniture.podGeometry(dim, desks);
    const boss = furniture.managerDeskGeometry(dim, desks);
    const board = shell.boardGeometry(dim);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const solid = keep(mat.solidMaterial());
    const hallEnv = keep(hallReflections(renderer));
    const corridorLight = keep(tex.lightTexture(corridor, THREE.RepeatWrapping));
    const art = tex.laptopTextures(laptop.LAPTOP.w, laptop.LAPTOP.d);
    keep(art.map);
    keep(art.mask);
    return {
      dim, corridor, corridorLight, solid,
      hall: keep(mat.solidMaterial({ envMap: hallEnv.texture })),
      carpet: keep(mat.carpetMaterial(keep(tex.lightTexture(room.floor)), keep(tex.carpetTexture()), cloud)),
      walls: keep(mat.shellMaterial(keep(tex.lightTexture(room.shell)), cloud)),
      corridorWalls: keep(mat.shellMaterial(corridorLight, cloud)),
      solidBaked: keep(mat.solidMaterial({ bake: deskShadow, map: keep(tex.laminateTexture()) })),
      wood: keep(mat.solidMaterial({ bake: deskShadow, map: wood })),
      felt: keep(mat.solidMaterial({ map: keep(tex.weaveTexture()), bump: 0.6 })),
      steel: keep(mat.solidMaterial({ map: keep(tex.brushedTexture()), envMap: hallEnv.texture })),
      laptop: keep(mat.laptopMaterial(art)),
      bulb: keep(new THREE.MeshBasicMaterial()),
      glow: keep(mat.glowMaterial()),
      contact: keep(mat.contactMaterial()),
      paintings: keep(new THREE.MeshBasicMaterial({ map: keep(tex.paintingTexture()), color: new THREE.Color(0.82, 0.84, 0.82) })),
      indicator: keep(new THREE.MeshBasicMaterial({ map: keep(tex.indicatorTexture()), color: new THREE.Color(1.6, 1.6, 1.6) })),
      idle: keep(tex.idleScreenTexture()),
      geo: {
        floor: keep(shell.roomFloorGeometry(dim)), shell: keep(shell.roomShellGeometry(dim, room)),
        pod: keep(pod.hard), felt: keep(pod.fabric), bossWood: keep(boss.wood), boss: keep(boss.hard),
        chair: keep(furniture.chairGeometry()), chairFar: keep(furniture.chairGeometry(true)), bulb: keep(furniture.bulbGeometry()),
        base: keep(laptop.laptopBaseGeometry()), lid: keep(laptop.laptopLidGeometry()), display: keep(laptop.displayGeometry()),
        board: keep(board.face), boardFrame: keep(board.frame), flat: keep(flat), glow: keep(new THREE.PlaneGeometry(2, 2)),
        pick: keep(new THREE.BoxGeometry(0.42, 0.3, 0.38).translate(0, 0.14, 0.06)),
        stickers: [0, 1].map((v) => keep(stickerGeometry(v, laptop.LID_FACE).translate(0, 0, laptop.LID_FACE.z))),
        props: Object.fromEntries(Object.entries(PROPS).map(([name, p]) => [name, keep(p.make())])),
      },
    };
  }

  function setLayout(layout) {
    clear();
    assets ??= makeAssets(layout);
    const { geo, dim } = assets;
    const { rooms } = layout;
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    root.add(group);
    const owned = []; // freed on the next setLayout
    const batches = [];
    const place = (x, y, z, ry) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const batch = (geometry, material, places, options) => {
      const b = new RoomBatch(geometry, material, places, options);
      batches.push(b);
      group.add(b.mesh);
      return b;
    };
    const fixed = (geometry, material, parent = group) => {
      const m = new THREE.Mesh(geometry, material);
      m.matrixAutoUpdate = false;
      parent.add(m);
      return m;
    };

    // ---- rooms. Left rooms are the right room turned half round, so one bake fits both.
    const turned = (r) => (r.s > 0 ? 0 : Math.PI);
    const perRoom = rooms.map((r, i) => ({ room: i, matrix: place(r.cx, 0, r.cz, turned(r)) }));
    batch(geo.shell, assets.walls, perRoom);
    batch(geo.floor, assets.carpet, perRoom);
    batch(geo.boardFrame, assets.solid, perRoom);
    const pods = rooms.flatMap((r, i) => r.pods.map((p) => ({ room: i, matrix: place(p.x, 0, p.z, turned(r)) })));
    batch(geo.pod, assets.solidBaked, pods);
    batch(geo.felt, assets.felt, pods);

    const seats = rooms.flatMap((r, i) => r.seats.map((seat) => ({ seat, room: i, turn: turned(r) })));
    const bosses = seats.filter((s) => s.seat.kind === 'manager').map(({ seat, room, turn }) => ({ room, matrix: place(seat.desk.x, 0, seat.desk.z, turn) }));
    batch(geo.bossWood, assets.wood, bosses);
    batch(geo.boss, assets.solid, bosses);
    const chairs = seats.map(({ seat, room }) => ({ room, matrix: place(seat.x, 0, seat.z, seat.ry) }));
    batch(geo.chair, assets.solid, chairs, { when: 'near' });
    batch(geo.chairFar, assets.solid, chairs, { when: 'far' });

    // ---- things on desks
    const props = Object.fromEntries(Object.keys(PROPS).map((name) => [name, []]));
    const spots = [];
    for (const { seat, room } of seats) {
      const at = place(seat.desk.x, dim.deskH, seat.desk.z, seat.ry);
      for (const p of pickProps(seat)) {
        const local = place(p.x, 0, p.z, p.turn);
        props[p.name].push({ room, matrix: local.premultiply(at), color: new THREE.Color(p.tone) });
        const { foot, shift = 0 } = PROPS[p.name];
        const size = foot * 2;
        spots.push({ room, matrix: new THREE.Matrix4().makeScale(size, 1, size).setPosition(p.x + Math.sin(p.turn) * shift, 0.0012, p.z + Math.cos(p.turn) * shift).premultiply(at) });
      }
    }
    for (const [name, list] of Object.entries(props)) if (list.length) batch(geo.props[name], assets.solid, list, { when: name === 'plant' ? 'always' : 'near' });
    batch(geo.flat, assets.contact, spots, { order: 1, when: 'near' });

    // ---- laptops and status lamps
    const state = new Map(); // seatId -> everything that can change at this desk
    const body = seats.map(({ seat, room }) => {
      const matrix = place(seat.laptop.x, seat.kind === 'manager' ? seat.laptop.y + 0.004 : seat.laptop.y, seat.laptop.z, seat.laptop.ry);
      return { room, matrix, color: hashColor(seat) };
    });
    batch(geo.base, assets.laptop, body);
    const lid = new THREE.Matrix4();
    const lids = batch(geo.lid, assets.laptop, body.map((b) => ({ ...b, matrix: laptop.setLid(lid, b.matrix, 0).clone() })));
    // Not on the managers' laptops, and not on everyone's.
    const stuck = [0, 1].map((v) => seats.map((s, i) => ({ ...s, i })).filter(({ seat }) => seat.kind !== 'manager' && Math.floor(hash(seat.id, 31) * 3) === v));
    const stickers = stuck.map((list, v) => list.length && batch(geo.stickers[v], assets.solid, list.map(({ i }) => ({ room: body[i].room, matrix: laptop.setLid(lid, body[i].matrix, 0).clone() })), { when: 'near' }));
    const lamps = seats.map(({ seat, room, turn }) => ({ room, matrix: lampPlace(seat, dim, turn, place), color: new THREE.Color() }));
    const bulbs = batch(geo.bulb, assets.bulb, lamps);
    const glows = batch(geo.glow, assets.glow, lamps.flatMap((l) => {
      const air = l.matrix.clone();
      air.elements[13] += furniture.BULB_H / 2;
      const pool = new THREE.Matrix4().makeScale(0.6, 1, 0.6).setPosition(l.matrix.elements[12], dim.deskH + 0.0035, l.matrix.elements[14]);
      return [{ room: l.room, matrix: air }, { room: l.room, matrix: pool }];
    }), { extra: { tint: 4, flat_: 1 }, order: 2 });

    seats.forEach(({ seat, room }, i) => {
      state.set(seat.id, { i, room, open: 0, light: '', body: body[i].matrix, screen: null });
      const pick = new THREE.Mesh(geo.pick);
      pick.matrixAutoUpdate = false;
      pick.matrixWorld.copy(body[i].matrix); // never drawn, only hit by rays, so it stays out of the scene
      pick.userData.seatId = seat.id;
      pickables.push(pick);
    });

    stuck.forEach((list, v) => list.forEach(({ seat }, i) => { state.get(seat.id).stickers = { batch: stickers[v], i }; }));

    // ---- corridor and elevator
    const hall = new THREE.Group();
    hall.matrixAutoUpdate = false;
    group.add(hall);
    const own = (x) => { owned.push(x); return x; };
    fixed(own(shell.corridorGeometry(layout, assets.corridor)), assets.corridorWalls, hall);
    fixed(own(shell.corridorFloorGeometry(layout, assets.corridor)), own(mat.corridorFloorMaterial({ lightMap: assets.corridorLight, cloud, layout })), hall);
    const paintings = shell.paintingsGeometry(layout);
    fixed(own(paintings.art), assets.paintings, hall);
    const car = shell.elevatorGeometry(layout);
    fixed(own(car.steel), assets.steel, hall);
    fixed(own(car.show), assets.indicator, hall);
    const leaf = own(shell.elevatorDoorGeometry(dim));
    const doors = [-1, 1].map((s) => {
      const m = fixed(leaf, assets.steel, hall);
      m.userData.side = s;
      return m;
    });

    // ---- signs and boards
    const signs = new Map();
    const signParts = [];
    rooms.forEach((r, i) => {
      const { faces, bodies } = shell.signGeometry(layout, r);
      signParts.push(...bodies);
      const sign = tex.makePanelCanvas(tex.SIGN);
      const board = tex.makePanelCanvas(tex.BOARD);
      const signMesh = fixed(own(faces), own(new THREE.MeshBasicMaterial({ map: own(sign.texture) })), hall);
      const boardMesh = fixed(geo.board, own(new THREE.MeshBasicMaterial({ map: own(board.texture), color: new THREE.Color(0.94, 0.96, 0.94) })));
      boardMesh.matrix.copy(perRoom[i].matrix);
      signs.set(r.id, { number: String(i + 1).padStart(2, '0'), sign, board, signMesh, boardMesh, room: i, text: null });
    });
    // Everything solid in the corridor is one mesh.
    fixed(own(merge([shell.doorFramesGeometry(layout), ...paintings.frames, ...signParts, car.plain])), assets.hall, hall);

    floor = { layout, group, owned, batches, state, lids, bulbs, glows, hall, doors, signs, view: createVisibility(layout), fresh: true };
    for (const id of state.keys()) setSeatLight(id, 'off');
    for (const r of rooms) setRoomBoard(r.id, { title: r.name, lines: [] });
    setElevatorOpen(0);
    group.updateMatrixWorld(true);
  }

  const seatState = (seatId) => floor?.state.get(seatId);
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();

  function setLaptopOpen(seatId, amount) {
    const s = seatState(seatId);
    const open = Math.max(0, Math.min(1, amount));
    if (!s || s.open === open) return;
    s.open = open;
    laptop.setLid(m4, s.body, open);
    floor.lids.set(s.i, { matrix: m4 });
    s.stickers?.batch.set(s.stickers.i, { matrix: m4 });
    if (s.screen) placeScreen(s);
  }

  function placeScreen(s) {
    laptop.setLid(m4, s.body, s.open);
    s.screen.mesh.matrix.multiplyMatrices(m4, laptop.DISPLAY_IN_LID);
    s.screen.mesh.matrixWorld.copy(s.screen.mesh.matrix);
    s.screen.mesh.visible = s.open > 0.12 && !!floor.view.rooms[s.room];
  }

  /** Made on first use, so desks nobody sits at cost nothing. */
  function screen(seatId) {
    const s = seatState(seatId);
    if (!s) return null;
    if (!s.screen) {
      const material = new THREE.MeshBasicMaterial({ map: assets.idle, color: new THREE.Color(1.3, 1.3, 1.3), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const mesh = new THREE.Mesh(assets.geo.display, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      floor.owned.push(material);
      floor.group.add(mesh);
      // Where it is at full open, whatever the lid does right now.
      laptop.setLid(m4, s.body, 1).multiply(laptop.DISPLAY_IN_LID);
      const e = m4.elements;
      s.screen = {
        mesh, width: laptop.DISPLAY.w, height: laptop.DISPLAY.h,
        center: new THREE.Vector3(e[12], e[13], e[14]), normal: new THREE.Vector3(e[8], e[9], e[10]).normalize(),
      };
      placeScreen(s);
    }
    return s.screen;
  }

  /** The next person at this desk must not open the lid on someone else's work. */
  function clearScreen(seatId) {
    const material = seatState(seatId)?.screen?.mesh.material;
    if (material) material.map = assets.idle;
  }

  function setSeatLight(seatId, name) {
    const s = seatState(seatId);
    if (!s || s.light === name) return;
    s.light = name;
    const l = LIGHTS[name] || LIGHTS.off;
    floor.bulbs.set(s.i, { color: tint.set(l.bulb).multiplyScalar(l.power) });
    tint.set(l.bulb);
    const strength = l.glow;
    const colour = [tint.r * strength, tint.g * strength, tint.b * strength, l.pulse];
    floor.glows.set(s.i * 2, { on: l.glow > 0, tint: colour, flat_: [0] });
    floor.glows.set(s.i * 2 + 1, { on: l.glow > 0.2, tint: colour, flat_: [1] });
  }

  function setRoomBoard(roomId, { title, lines }) {
    const b = floor?.signs.get(roomId);
    const text = JSON.stringify([title, lines]);
    if (!b || b.text === text) return;
    if (!b.text || JSON.parse(b.text)[0] !== title) {
      tex.drawSign(b.sign.ctx, b.number, title);
      b.sign.texture.needsUpdate = true;
    }
    b.text = text;
    tex.drawBoard(b.board.ctx, title, lines);
    b.board.texture.needsUpdate = true;
  }

  function setElevatorOpen(amount) {
    if (!floor) return;
    const k = Math.max(0, Math.min(1, amount));
    for (const door of floor.doors) {
      door.matrix.setPosition(door.userData.side * (0.376 + 0.735 * k), 0, assets.dim.lobbyZ + 0.075);
      door.matrixWorldNeedsUpdate = true;
    }
  }

  const viewProjection = new THREE.Matrix4();
  function update(dt, time, camera) {
    if (!floor) return;
    assets.glow.uniforms.time.value = time;
    camera.updateMatrixWorld();
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const { view, batches, state, signs, hall } = floor;
    const changed = view.update(viewProjection.elements, camera.matrixWorld.elements[12], camera.matrixWorld.elements[14]) || floor.fresh;
    for (const b of batches) if (changed || b.dirty) b.pack(view.rooms);
    if (!changed) return;
    floor.fresh = false;
    hall.visible = view.corridor;
    for (const b of signs.values()) b.boardMesh.visible = !!view.rooms[b.room];
    for (const s of state.values()) if (s.screen) s.screen.mesh.visible = s.open > 0.12 && !!view.rooms[s.room];
  }

  /** True when the camera might see into this room. Handy for skipping people behind walls. */
  function isRoomVisible(roomId) {
    const b = floor?.signs.get(roomId);
    return !!b && !!floor.view.rooms[b.room];
  }

  function clear() {
    pickables.length = 0;
    if (!floor) return;
    for (const b of floor.batches) b.dispose();
    for (const x of floor.owned) x.dispose();
    floor.group.removeFromParent();
    floor = null;
  }

  function dispose() {
    clear();
    for (const x of kept) x.dispose();
    kept.length = 0;
    assets = null;
    root.removeFromParent();
  }

  return { setLayout, setLaptopOpen, setSeatLight, setRoomBoard, screen, clearScreen, pickables, setElevatorOpen, isRoomVisible, update, dispose };
}

/** What polished things in the corridor mirror: white walls, a pale floor and a line of ceiling lights. */
function hallReflections(renderer) {
  const env = new THREE.Scene();
  const add = (w, h, d, x, y, z, tone, r = 1, b = 1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(tone * r, tone, tone * b), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    env.add(m);
  };
  add(3, 0.1, 24, 0, -1.4, 0, 0.62);
  add(3, 0.1, 24, 0, 1.2, 0, 0.85);
  for (const x of [-1.4, 1.4]) add(0.1, 3, 24, x, 0, 0, 0.95);
  for (const z of [-12, 12]) add(3, 3, 0.1, 0, 0, z, 0.35, 1.1, 0.85);
  for (let z = -11; z < 12; z += 2.2) add(0.9, 0.04, 1.3, 0, 1.1, z, 6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

/** Mostly space black, some silver. */
function hashColor(seat) {
  return hash(seat.id, 20) < 0.36 ? SILVER : SPACE_BLACK;
}

/** Status lamps clip onto the divider at the person's right hand. A manager's stands on the desk. */
function lampPlace(seat, dim, turn, place) {
  if (seat.kind === 'manager') {
    const { x, y, z } = furniture.BOSS_STATUS;
    const c = Math.cos(turn);
    return place(seat.desk.x + x * c, dim.deskH + y, seat.desk.z + z * c, 0);
  }
  const fx = Math.sin(seat.ry); // desks face along x, and +-1 of that is also the side of the right hand
  return place(seat.desk.x + fx * (dim.deskD / 2 + 0.02), dim.partitionH + 0.034, seat.desk.z + fx * 0.5, 0);
}
