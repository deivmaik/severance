// The way up: the button panels in the car, the ride, and its sounds. Knows nothing about main.js.
//
//   const human = createHumanCheck({ root: document.body });           // human.js
//   const below = createElevatorPanel(); scene.add(below.group);       // one for each scene, same place in both
//   const above = createElevatorPanel({ light: 0.6 }); upstairs.scene.add(above.group);   // dim, and of bronze
//   const elevator = createElevator({
//     human, panels: [below, above],
//     setDoors(k) {},       // 0 shut, 1 open: the doors of the scene you are in
//     onArrive(floor) {},   // 'up' | 'down': show the other scene now. The doors are shut, so a long first frame is not seen.
//     isReady(floor) {},    // false: the car keeps going until the scene is there
//   });
//   elevator.add(above)     // a panel that was made later
//   elevator.standAt('up')  // no ride: you are on that floor, for example after the page was loaded again
//   elevator.call('up')     // a click on something in panel.pickables: call(mesh.userData.elevator). Only for someone in the car.
//   elevator.press('up')    // the same click from outside, before you walk in: the button gives way, lights up and clicks. No ride yet.
//   elevator.update(dt, open)   // every frame. open: should the doors stand open while nobody rides?
//   elevator.offset         // add to the camera's height
//   elevator.light          // 0..1, how bright the picture should be: it dips for a moment while the scene changes
//   elevator.locked         // true: the player stays where they are
//   elevator.floor, elevator.state   // 'idle' | 'closing' | 'asking' | 'riding' | 'opening'
//
// Every ride asks human.ask(floor) first, behind shut doors. A no opens them again where you were. It only moves in update(), so a hidden
// tab holds the ride, and one long step afterwards still goes through every state.
import * as THREE from 'three';
import { DIM } from './layout.js';
import { slab, softBox, roundedRect, turned, finish, mapUv, merge } from './world/geo.js';
import { brushedTexture } from './world/textures.js';

const LEVEL = { down: -4, up: 60 }; // B4, and high enough to look down on the clouds
const TIME = { press: 0.3, close: 1.25, ride: 3.1, settle: 0.35, open: 1.5 };
const DIP = 0.011; // metres

const ease = (t) => t * t * (3 - 2 * t);
const bump = (t) => (t > 0 && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0);

/** What the display says for a level. There is no floor 0. */
export const levelName = (level) => (level < 0 ? `B${-level}` : String(level));

/** The level you pass at this part (0..1) of the ride: slow, fast, slow. */
export function levelAt(k, from, to) {
  const at = Math.round(from + (to - from) * ease(k));
  return at === 0 ? Math.sign(to - from) : at;
}

/** How far your eyes lag behind the car, t seconds into the ride: down a little when it starts to climb, up when it stops. */
export const sway = (t, up) => (up ? 1 : -1) * DIP * (bump((TIME.ride - t) / 0.7) - bump(t / 0.8));

/** The lights go down for a moment half way, t seconds into the ride. One car is brighter than the other, and nobody has to see that. */
export const glow = (t) => 1 - 0.86 * Math.max(0, 1 - Math.abs(t - TIME.ride / 2) / 0.5) ** 0.7;

export function createElevator({ human, panels, setDoors, onArrive, isReady = () => true, sound = createElevatorSound(), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') }) {
  let floor = 'down';
  let goal = 'down';
  let state = 'idle';
  let t = 0; // seconds in this state
  let door = 0; // 0 shut, 1 open, before easing
  let level = LEVEL.down;
  let way = 0; // 1 up, -1 down, while the car moves
  let hasArrived = false;

  /** Until the doors are wide enough to walk out. From then on it also takes the next press. */
  const isBusy = () => state !== 'idle' && !(state === 'opening' && door > 0.55);
  const show = () => { for (const p of panels) p.setFloor(goal, level, way); };
  function go(next) {
    state = next;
    t = 0;
    if (next === 'riding') { way = goal === 'up' ? 1 : -1; hasArrived = false; sound.ride(TIME.ride); }
    if (next === 'opening') { way = 0; level = LEVEL[floor]; goal = floor; sound.doors(TIME.open); }
    if (next === 'asking') ask();
    show();
  }
  async function ask() {
    let yes = false;
    try { yes = await human.ask(goal); } catch (error) { console.error(error); }
    go(yes ? 'riding' : 'opening');
  }
  function arrive() {
    hasArrived = true;
    try { onArrive(goal); floor = goal; } catch (error) { // nothing to show up there: the car brings you back
      console.error(error);
      goal = floor;
      way = -way;
    }
    setDoors(ease(door)); // the other scene has doors of its own
  }

  /** Moves the doors for at most dt seconds and returns what is left of them. */
  function slide(to, seconds, dt) {
    const need = Math.abs(to - door) * seconds;
    const next = need <= dt ? to : door + (Math.sign(to - door) * dt) / seconds;
    if (next !== door) { door = next; setDoors(ease(door)); }
    return Math.max(0, dt - need);
  }

  /** One state for at most dt seconds. Returns the seconds that belong to the next one. */
  function step(dt, open) {
    const before = t;
    t += dt;
    if (state === 'idle') { slide(open ? 1 : 0, TIME.open, dt); return 0; }
    if (state === 'closing') {
      if (t <= TIME.press) return 0;
      if (before <= TIME.press && door) sound.doors(TIME.close);
      const left = slide(0, TIME.close, Math.min(dt, t - TIME.press));
      if (!door) go('asking');
      return left;
    }
    if (state === 'riding') {
      if (!hasArrived && t >= TIME.ride / 2) { if (!isReady(goal)) { t = before; return 0; } arrive(); }
      const now = levelAt(Math.min(1, t / TIME.ride), way > 0 ? LEVEL.down : LEVEL.up, LEVEL[goal]);
      if (now !== level) { level = now; show(); }
      if (before < TIME.ride && t >= TIME.ride) sound.chime(way > 0);
      if (t < TIME.ride + TIME.settle) return 0;
      const left = t - TIME.ride - TIME.settle;
      go('opening');
      return left;
    }
    if (state === 'opening') {
      const left = slide(1, TIME.open, dt);
      if (door === 1) go('idle');
      return left;
    }
    return 0; // asking: only an answer ends it
  }

  function press(to) {
    for (const p of panels) p.press(to);
    sound.click();
  }

  show();
  setDoors(0);
  return {
    press,
    /** Returns true when a ride begins. Another press during one, or on the floor you are on, changes nothing. */
    call(to) {
      press(to);
      if (isBusy() || to === floor) return false;
      goal = to;
      go('closing');
      return true;
    },
    add(panel) { panels.push(panel); show(); },
    standAt(where) {
      floor = goal = where;
      state = 'idle';
      door = way = 0;
      level = LEVEL[where];
      show();
      setDoors(0);
    },
    update(dt, open = true) {
      for (let left = dt; left > 0;) left = step(left, open);
      for (const p of panels) p.update(dt);
    },
    get state() { return state; },
    get floor() { return floor; },
    get locked() { return isBusy(); },
    get light() { return state === 'riding' ? glow(t) : 1; },
    get offset() { return state === 'riding' && !calm?.matches ? sway(t, way > 0) : 0; },
  };
}

// ---------------------------------------------------------------- the panels

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const FRONT = DIM.lobbyZ + DIM.wallT; // the inside of the wall with the doors
const STEEL = { color: '#dcdad3', rough: 0.34, metal: 1 };
const BRONZE = { color: '#b5834f', rough: 0.34, metal: 1 };
const GLASS = { color: '#050404', rough: 0.12 };
const LIT = [3.8, 1.75, 0.5];
const WAITING = [0.42, 0.19, 0.07]; // a ring that waits is dim, never dead
const NUMBER = [1.75, 0.86, 0.28];
const CAP = 0.027; // radius of a button
const INVITING = 0.3; // how much the button outside glows while nobody has pressed it

/** Where things are in the printed sheet: x, y, w, h in pixels from the top left. */
const SHEET = { w: 1024, h: 512 };
const PRINT = {
  up: [0, 0, 512, 100], down: [512, 0, 512, 100], load: [420, 300, 400, 120],
  glyph: [0, 168, 70, 116], glow: [0, 296, 200, 200], plain: [240, 320, 40, 40], none: [300, 320, 40, 40],
};
const GLYPHS = 'B0123456789▲▼';

/**
 * Three plates of brushed metal in one group, in the car's own place: the tall one beside the doors for someone who looks out,
 * the low one on the side wall for someone who comes in, and the one outside with a single button that takes you to the other
 * floor. The displays over the doors, inside and outside, count too. All of it covers what is painted on the car there.
 * light: how bright the car is. The one upstairs is dim, and made of bronze.
 */
export function createElevatorPanel({ light = 1, isUp = light < 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'elevator panel';
  const metal = isUp ? BRONZE : STEEL;
  const solid = [];
  const print = createPrint(isUp ? { ink: '#f4e3c6', edge: 'rgb(20 10 2 / 0.6)' } : { ink: '#1b1814', edge: 'rgb(255 252 244 / 0.5)' });
  const buttons = []; // { to, matrix, rest, glow, push }. rest: how much it glows when nobody has pressed it. push: 0..1 through one press
  const pickables = [];
  const unit = new THREE.PlaneGeometry(1, 1);

  const place = (at) => new THREE.Matrix4().makeRotationY(at.ry).setPosition(at.x, at.y, at.z);
  const brush = (g) => mapUv(g, (x, y) => [x * 1.7, y * 0.4]);
  /** off: metres between its back and the wall. */
  function plate(at, w, h, off = 0) {
    const m = place(at);
    const add = (g) => solid.push(g.applyMatrix4(m));
    // A dark seat a little smaller than the plate, so that a line of shadow runs around it.
    add(finish(softBox(w - 0.008, h - 0.008, 0.006 + off, 0.001).translate(0, 0, 0.003 - off / 2), { color: '#0c0b0a', rough: 1 }));
    add(brush(finish(slab(roundedRect(w, h, 0.009, 4), 0.007, 0.0024, { seg: 2 }).translate(0, 0, 0.007), metal)));
    return { m, add };
  }
  function button({ m, add }, to, x, y, labelY, labelW, rest = 0) {
    // Outside in: a turned collar, the ring of light, the cap.
    add(finish(turned([[0.0318, 0.0102], [0.0322, 0.0132], [0.0334, 0.014], [0.0352, 0.0136], [0.0366, 0.0098]], 40).rotateX(Math.PI / 2).translate(x, y, 0), { ...metal, rough: 0.12 }));
    print.ring(m, x, y);
    print.quad(m, PRINT[to], x, y + labelY, 0.0108, labelW, (labelW * 100) / 512);
    buttons.push({ to, matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0)), rest, glow: rest, push: 1 });
    const pick = new THREE.Mesh(unit);
    pick.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y + labelY * 0.4, 0.02)));
    pick.scale.set(labelW * 0.96, 0.15, 1);
    pick.visible = false; // the ray finds it all the same
    pick.userData.elevator = to;
    pickables.push(pick);
    group.add(pick);
  }
  function display({ m, add }, x, y, w) {
    const h = w * 0.46;
    add(finish(slab(roundedRect(w, h, 0.004, 3), 0.004, 0.001, { seg: 1 }).translate(x, y, 0.0105), GLASS));
    print.number(m, x, y, 0.0131, h * 0.62);
  }
  /** The display over the doors. */
  function sign(at) {
    const m = place(at);
    solid.push(finish(slab(roundedRect(0.216, 0.091, 0.005, 3), 0.012, 0.0004, { seg: 1 }).translate(0, 0, 0.003), GLASS).applyMatrix4(m));
    print.number(m, 0, 0, 0.0098, 0.05);
  }

  const tall = plate({ x: -0.917, y: 1.56, z: FRONT + 0.0145, ry: 0 }, 0.27, 0.62);
  display(tall, 0, 0.222, 0.19);
  button(tall, 'up', 0, 0.085, -0.064, 0.246);
  button(tall, 'down', 0, -0.092, -0.064, 0.246);
  print.quad(tall.m, PRINT.load, 0, -0.25, 0.0108, 0.2, 0.06);

  const low = plate({ x: DIM.elevatorW / 2 - 0.0205, y: 1.25, z: FRONT + (DIM.elevatorD - DIM.wallT) / 2, ry: -Math.PI / 2 }, 0.62, 0.22);
  button(low, 'up', -0.15, 0.032, -0.076, 0.286);
  button(low, 'down', 0.15, 0.032, -0.076, 0.286);

  const off = isUp ? 0.013 : 0.0075; // upstairs the wall there is 12 mm of walnut, downstairs a small painted button has to disappear
  const call = plate({ x: 1.085, y: 1.12, z: DIM.lobbyZ - off, ry: Math.PI }, 0.27, 0.26, off);
  button(call, isUp ? 'down' : 'up', 0, 0.036, -0.082, 0.246, INVITING);

  sign({ x: 0, y: DIM.doorH + 0.13, z: FRONT + 0.0162, ry: 0 });
  sign({ x: 0, y: DIM.doorH + 0.065, z: DIM.lobbyZ - 0.0238, ry: Math.PI });

  const steel = carMaterial(brushedTexture(), light);
  const body = new THREE.Mesh(merge(solid), steel);
  // Turned on a lathe: rings as fine as a record's, and the two bright wedges such a disc always has.
  const wedges = (x, y) => (Math.hypot(x, y) < 0.0252 ? 0.72 + 0.42 * Math.cos(Math.atan2(y, x) - 1.1) ** 6 : 0.9);
  const cap = finish(turned([[0, 0.0142], [0.013, 0.0143], [0.0225, 0.0149], [0.0252, 0.0148], [CAP, 0.0132], [CAP, 0.006]].reverse(), 40).rotateX(Math.PI / 2), { ...metal, shade: wedges });
  mapUv(cap, (x, y) => [Math.hypot(x, y) * 9, 0.5]);
  const caps = new THREE.InstancedMesh(cap, steel, buttons.length);
  buttons.forEach((b, i) => caps.setMatrixAt(i, b.matrix));
  const ink = print.mesh();
  group.add(body, caps, ink);

  buttons.forEach((b, i) => print.light(i, b.glow));
  let lit = null;
  const down = new THREE.Matrix4();
  const moved = new THREE.Matrix4();
  return {
    group, pickables,
    /** floor: the button that is lit. way: 1 or -1 while the car moves. */
    setFloor(floor, level = LEVEL[floor], way = 0) {
      lit = floor;
      print.write(way, levelName(level));
    },
    press(to) { for (const b of buttons) if (b.to === to) { b.push = 0; b.glow = Math.max(b.glow, 0.99); } },
    update(dt) {
      buttons.forEach((b, i) => {
        const to = lit === b.to ? 1 : b.rest;
        if (b.glow !== to) {
          const d = to - b.glow;
          b.glow = Math.abs(d) < 0.004 ? to : b.glow + d * Math.min(1, dt * (d > 0 ? 9 : 3)); // a lamp goes out slower than it comes on
          print.light(i, b.glow);
        }
        if (b.push === 1) return;
        b.push = Math.min(1, b.push + dt / 0.3);
        down.makeTranslation(0, 0, -0.0034 * bump(b.push ** 0.6));
        caps.setMatrixAt(i, moved.multiplyMatrices(b.matrix, down));
        caps.instanceMatrix.needsUpdate = true;
      });
    },
  };
}

/**
 * Steel and glass that see only the car: a bright warm ceiling, metal walls, a dark floor. So the panel looks the same in
 * both scenes, whatever lights they have, and the sun upstairs cannot shine on it through the wall.
 */
function carMaterial(map, light) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, light: { value: light } },
    vertexShader: /* glsl */`
      attribute vec3 color;
      attribute vec2 surf;
      varying vec3 vColor, vEye;
      centroid varying vec3 vNormal_; // a thin edge must not take its shine from beside itself
      varying vec2 vUv_, vSurf;
      void main() {
        vec4 at = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
          n = mat3(instanceMatrix) * n;
        #endif
        at = modelMatrix * at;
        vColor = color;
        vNormal_ = mat3(modelMatrix) * n;
        vEye = at.xyz - cameraPosition;
        vUv_ = uv;
        vSurf = surf;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map;
      uniform float light;
      varying vec3 vColor, vEye;
      centroid varying vec3 vNormal_;
      varying vec2 vUv_, vSurf;
      // What a ray meets in the car. soft: how far a rough surface blurs it.
      vec3 car(vec3 d, float soft) {
        vec3 c = mix(vec3(0.05, 0.045, 0.04), vec3(0.34, 0.31, 0.26), smoothstep(-0.42 - soft, -0.42 + soft, d.y));
        c = mix(c, vec3(0.7, 0.655, 0.575), smoothstep(-0.12 - soft, 0.2 + soft, d.y));
        c = mix(c, vec3(2.6, 2.2, 1.65), smoothstep(0.62 - soft, 0.62 + soft, d.y));
        return c * (0.9 + 0.16 * sin(d.x * 4.2 + d.z * 2.7)); // corners and joints of the walls, out of focus
      }
      void main() {
        vec3 n = normalize(vNormal_);
        vec3 eye = normalize(vEye);
        vec3 grain = texture2D(map, vUv_).rgb;
        float metal = vSurf.y;
        float edge = pow(1.0 - clamp(dot(-eye, n), 0.0, 1.0), 5.0);
        vec3 mirror = mix(vec3(0.04), vColor * mix(vec3(1.0), grain * 1.12, metal), metal);
        mirror += (1.0 - mirror) * edge * (1.0 - vSurf.x);
        vec3 matte = car(n, 1.0) * vColor * (1.0 - metal);
        gl_FragColor = vec4((matte + car(reflect(eye, n), 0.06 + vSurf.x) * mirror) * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Everything that is printed or glows, as one mesh: labels, numbers, the rings and the light they throw on the steel. */
function createPrint(colors) {
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const rings = []; // one for each button, in the same order: the first vertex of its glow and of its ring, and the one after them
  const numbers = []; // first vertex of each display: an arrow and two characters
  const v = new THREE.Vector3();
  const u = (x) => x / SHEET.w;
  const t = (y) => 1 - y / SHEET.h;
  const cell = (char) => { const i = GLYPHS.indexOf(char); return i < 0 ? PRINT.none : [i * PRINT.glyph[2], PRINT.glyph[1], PRINT.glyph[2], PRINT.glyph[3]]; };
  const vertex = (m, x, y, z, a, b, rgba) => { v.set(x, y, z).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push(u(a), t(b)); col.push(...rgba); };
  const count = () => pos.length / 3;
  let geometry = null;

  function quad(m, [px, py, pw, ph], x, y, z, w, h, rgba = [1, 1, 1, 1]) {
    const a = count();
    vertex(m, x - w / 2, y - h / 2, z, px, py + ph, rgba);
    vertex(m, x + w / 2, y - h / 2, z, px + pw, py + ph, rgba);
    vertex(m, x + w / 2, y + h / 2, z, px + pw, py, rgba);
    vertex(m, x - w / 2, y + h / 2, z, px, py, rgba);
    idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
    return a;
  }
  function ring(m, x, y) {
    const glow = quad(m, PRINT.glow, x, y, 0.0106, 0.17, 0.17, [LIT[0] * 0.3, LIT[1] * 0.3, LIT[2] * 0.3, 0]);
    const from = count();
    const [px, py, pw, ph] = PRINT.plain;
    const n = 48;
    for (let i = 0; i <= n; i++) for (const r of [CAP - 0.0006, 0.0295, 0.0323]) vertex(m, x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r, 0.0112, px + pw / 2, py + ph / 2, [0, 0, 0, 1]);
    for (let i = 0; i < n; i++) for (const a of [from + i * 3, from + i * 3 + 1]) idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
    rings.push({ glow, from, to: count() });
  }
  return {
    quad, ring,
    number(m, x, y, z, h) {
      const w = (h * PRINT.glyph[2]) / PRINT.glyph[3];
      const amber = [...NUMBER, 1];
      numbers.push(quad(m, PRINT.none, x - w * 1.75, y, z, w, h, amber));
      quad(m, PRINT.none, x - w * 0.45, y, z, w, h, amber);
      quad(m, PRINT.none, x + w * 0.45, y, z, w, h, amber);
    },
    mesh() {
      geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
      geometry.setIndex(idx);
      return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: sheetTexture(colors), vertexColors: true, transparent: true, depthWrite: false }));
    },
    write(way, text) {
      const { uv: at } = geometry.attributes;
      for (const first of numbers) {
        for (let i = 0; i < 3; i++) {
          const [px, py, pw, ph] = cell(i === 0 ? ['▼', ' ', '▲'][way + 1] : text[text.length - 3 + i] ?? ' ');
          const a = first + i * 4;
          at.setXY(a, u(px), t(py + ph));
          at.setXY(a + 1, u(px + pw), t(py + ph));
          at.setXY(a + 2, u(px + pw), t(py));
          at.setXY(a + 3, u(px), t(py));
        }
      }
      at.needsUpdate = true;
    },
    light(i, k) {
      const { color } = geometry.attributes;
      const { glow, from, to } = rings[i];
      for (let j = glow; j < glow + 4; j++) color.setW(j, k * 0.5);
      for (let j = from; j < to; j++) {
        const round = (j - from) % 3 === 1 ? 1 : 0.42; // like a glass tube: bright along its middle
        color.setXYZ(j, ...WAITING.map((dim, c) => (dim + (LIT[c] - dim) * k) * round));
      }
      color.needsUpdate = true;
    },
  };
}

/** ink: what the letters are filled with. edge: the light or the shadow on their lower edge. */
function sheetTexture({ ink, edge }) {
  const c = document.createElement('canvas');
  c.width = SHEET.w;
  c.height = SHEET.h;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Cut into the metal and filled with paint. The lower edge of a letter stays visible.
  const engrave = ([x, y, w, h], text, font) => {
    g.font = font;
    g.fillStyle = edge;
    g.fillText(text, x + w / 2, y + h / 2 + parseInt(font.slice(4), 10) / 26);
    g.fillStyle = ink;
    g.fillText(text, x + w / 2, y + h / 2);
  };
  engrave(PRINT.up, 'Your office', `600 76px ${FONT}`);
  engrave(PRINT.down, 'Severed floor', `600 76px ${FONT}`);
  const [lx, ly, lw, lh] = PRINT.load;
  engrave([lx, ly, lw, lh / 2], '8 people or', `600 50px ${FONT}`);
  engrave([lx, ly + lh / 2, lw, lh / 2], '4,000 agents', `600 50px ${FONT}`);
  g.fillStyle = '#fff';
  g.font = `500 100px ${FONT}`;
  const [, gy, gw, gh] = PRINT.glyph;
  [...GLYPHS].forEach((char, i) => {
    const x = i * gw + gw / 2;
    const y = gy + gh / 2;
    const s = char === '▲' ? -1 : 1;
    if (i < 11) { g.fillText(char, x, y + 6, gw - 4); return; }
    g.beginPath();
    g.moveTo(x, y + s * 24);
    g.lineTo(x - 28, y - s * 20);
    g.lineTo(x + 28, y - s * 20);
    g.fill();
  });
  const [sx, sy, sw] = PRINT.glow;
  const soft = g.createRadialGradient(sx + sw / 2, sy + sw / 2, sw * 0.18, sx + sw / 2, sy + sw / 2, sw / 2);
  for (const [k, a] of [[0, 1], [0.25, 0.5], [0.55, 0.16], [1, 0]]) soft.addColorStop(k, `rgb(255 255 255 / ${a})`);
  g.fillStyle = soft;
  g.fillRect(sx, sy, sw, sw);
  g.fillStyle = '#fff';
  g.fillRect(...PRINT.plain);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// ---------------------------------------------------------------- sounds

/**
 * Soft, and all from a few oscillators and one second of noise. They follow the phone's sound switch. No peak is above 0.2, and
 * everything has a part above 200 Hz: a laptop's own speakers do not play the rest.
 */
export function createElevatorSound() {
  let audio = null;
  let noise = null;
  let playing = 0;

  /** Runs make(at, out) when sound is on. Everything it starts must end by itself. */
  function play(make) {
    if (localStorage.getItem('phone-sound') === 'off' || !navigator.userActivation?.hasBeenActive) return;
    if (!audio) {
      audio = new AudioContext();
      noise = new AudioBuffer({ length: audio.sampleRate, sampleRate: audio.sampleRate });
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    audio.resume();
    make(audio.currentTime + 0.03);
  }
  function run(source, from, seconds) {
    playing++;
    source.start(from);
    source.stop(from + seconds);
    source.onended = () => { if (!--playing) audio.suspend(); }; // an open line to the speakers costs power
  }
  /** A level over time: [[seconds, gain], ...], starting from silence. */
  function level(at, points) {
    const node = new GainNode(audio, { gain: 0 });
    node.gain.setValueAtTime(0, at);
    for (const [s, gain] of points) node.gain.linearRampToValueAtTime(gain, at + s);
    node.connect(audio.destination);
    return node;
  }
  function hiss(at, seconds, filter, points) {
    const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
    source.connect(new BiquadFilterNode(audio, filter)).connect(level(at, points));
    run(source, at, seconds);
  }
  function tone(at, seconds, frequency, points, glide = []) {
    const source = new OscillatorNode(audio, { frequency });
    for (const [s, f] of glide) source.frequency.linearRampToValueAtTime(f, at + s);
    source.connect(level(at, points));
    run(source, at, seconds);
  }

  return {
    click() {
      play((at) => {
        hiss(at, 0.05, { type: 'bandpass', frequency: 1900, Q: 1.2 }, [[0.002, 0.16], [0.03, 0]]);
        tone(at, 0.12, 150, [[0.004, 0.09], [0.1, 0]]);
      });
    },
    doors(seconds) {
      play((at) => {
        const end = seconds * 0.96;
        hiss(at, seconds, { type: 'bandpass', frequency: 480, Q: 0.8 }, [[0.25, 0.17], [end * 0.6, 0.13], [end, 0]]);
        tone(at, seconds, 62, [[0.15, 0.045], [end * 0.7, 0.035], [end, 0]]);
        tone(at + end, 0.24, 84, [[0.006, 0.1], [0.2, 0]]); // felt meets felt
        hiss(at + end, 0.16, { type: 'lowpass', frequency: 420 }, [[0.008, 0.16], [0.14, 0]]);
      });
    },
    ride(seconds) {
      play((at) => {
        const hold = [[0.6, 1], [seconds - 0.7, 1], [seconds, 0]];
        const loud = (k) => hold.map(([s, g]) => [s, g * k]);
        for (const [part, k] of [[1, 0.065], [2.01, 0.04], [4.03, 0.016]]) tone(at, seconds, 48 * part, loud(k), [[0.9, 68 * part], [seconds - 0.9, 68 * part], [seconds, 46 * part]]);
        hiss(at, seconds, { type: 'bandpass', frequency: 330, Q: 0.6 }, loud(0.1));
      });
    },
    chime(isUp) {
      play((at) => {
        (isUp ? [523.25, 659.25] : [659.25, 523.25]).forEach((f, i) => {
          const from = at + i * 0.32;
          tone(from, 1.5, f, [[0.008, 0.1], [0.25, 0.045], [1.45, 0]]);
          tone(from, 0.5, f * 2.76, [[0.004, 0.014], [0.45, 0]]); // the metal of the bell
        });
      });
    },
  };
}
