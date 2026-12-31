// Small things on desks and laptop lids. Each one has its origin where it stands. White parts take the instance colour.
import * as THREE from 'three';
import { roundedRect, slab, plate, softBox, rod, turned, deform, finish, merge, hash } from './geo.js';

// ---- what the people bring: Gen Z things, against a cold old office

/** An iced drink in a clear cup. The liquid is painted from the bottom colour to the milky top. */
function icedDrink(low, high, straw) {
  const from = new THREE.Color(low);
  const to = new THREE.Color(high);
  const cup = finish(turned([[0, 0], [0.029, 0], [0.0305, 0.002], [0.039, 0.108], [0.0395, 0.122], [0.041, 0.124], [0.041, 0.127]], 20), { rough: 0.08 });
  const { position, color } = cup.attributes;
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const swirl = Math.sin(Math.atan2(position.getZ(i), position.getX(i)) * 3 + y * 60) * 0.12;
    c.copy(from).lerp(to, THREE.MathUtils.clamp(y / 0.1 + swirl, 0, 1));
    if (y > 0.112) c.set('#e8efec');
    color.setXYZ(i, c.r, c.g, c.b);
  }
  return merge([
    cup,
    finish(turned([[0.0415, 0.126], [0.0415, 0.131], [0.036, 0.135], [0, 0.1355]], 20), { color: '#eef4f1', rough: 0.12 }),
    finish(rod([0.004, 0.13, 0], [0.013, 0.205, 0.004], 0.0036, 0.0036, 8), { color: straw, rough: 0.4 }),
  ]);
}

function tumbler() {
  const handle = new THREE.TorusGeometry(0.044, 0.0072, 8, 14, Math.PI).rotateZ(-Math.PI / 2).scale(0.85, 1.15, 1).translate(0.043, 0.145, 0);
  return merge([
    finish(turned([[0, 0], [0.034, 0], [0.036, 0.003], [0.037, 0.085], [0.049, 0.108], [0.051, 0.21], [0.05, 0.214]], 24), { rough: 0.42, metal: 0.1, shade: (x, y) => 0.68 + 0.32 * Math.min(1, y / 0.07) }),
    finish(handle, { rough: 0.45, shade: () => 0.92 }),
    finish(turned([[0.0505, 0.213], [0.0505, 0.222], [0.044, 0.228], [0, 0.229]], 24), { color: '#e9ece8', rough: 0.3 }),
    finish(rod([0.012, 0.225, 0], [0.018, 0.305, 0], 0.0042, 0.0042, 8), { color: '#f4f4ee', rough: 0.35 }),
  ]);
}

/** Lying flat: the band is an arch on the desk with a thick cup at each end. */
function headphones() {
  const parts = [
    finish(new THREE.TorusGeometry(0.083, 0.0075, 6, 18, Math.PI).rotateX(-Math.PI / 2).scale(1, 1.5, 1.05).translate(0, 0.028, -0.01), { rough: 0.5 }),
  ];
  for (const x of [-0.083, 0.083]) {
    parts.push(finish(softBox(0.036, 0.05, 0.078, 0.016, { seg: 2 }).translate(x, 0.027, 0.018), { rough: 0.38, metal: 0.15 }));
    parts.push(finish(softBox(0.018, 0.047, 0.072, 0.009, { seg: 2 }).translate(x - Math.sign(x) * 0.022, 0.0255, 0.018), { color: '#2a2c2e', rough: 0.85 }));
  }
  return merge(parts);
}

function earbuds() {
  return merge([
    finish(softBox(0.06, 0.024, 0.046, 0.0115, { seg: 3 }).translate(0, 0.012, 0), { rough: 0.2 }),
    finish(softBox(0.0605, 0.0008, 0.0465, 0).translate(0, 0.0155, 0), { color: '#9aa09c', rough: 0.6 }),
  ]);
}

/** Face down, so the case shows. */
function mobile() {
  const parts = [finish(plate(roundedRect(0.074, 0.15, 0.013, 4), 0.0098, 0.003, { seg: 2 }).translate(0, 0.0049, 0), { rough: 0.5 })];
  parts.push(finish(plate(roundedRect(0.032, 0.034, 0.008, 3), 0.0024, 0.0006, { seg: 1 }).translate(-0.0165, 0.0106, -0.053), { color: '#25282a', rough: 0.3 }));
  for (const [x, z] of [[-0.023, -0.06], [-0.023, -0.046], [-0.0095, -0.053]]) parts.push(finish(turned([[0.0055, 0], [0.0055, 0.0016], [0.0042, 0.002], [0, 0.0018]], 12).translate(x, 0.0117, z), { color: '#0c0f12', rough: 0.08 }));
  return merge(parts);
}

/** A small collectable figure of our own: a round-headed creature with folded ears and a scarf. */
function figure() {
  const ball = (r, sx, sy, sz, x, y, z) => new THREE.SphereGeometry(r, 12, 8).scale(sx, sy, sz).translate(x, y, z);
  const parts = [
    finish(turned([[0, 0], [0.03, 0], [0.031, 0.002], [0.031, 0.005], [0, 0.006]], 18), { color: '#dfe3df', rough: 0.4 }),
    finish(ball(0.021, 1, 1.05, 0.9, 0, 0.026, 0), { rough: 0.45, shade: () => 0.86 }),
    finish(new THREE.TorusGeometry(0.0155, 0.0045, 8, 16).rotateX(Math.PI / 2).translate(0, 0.043, 0), { color: '#f0f0e8', rough: 0.8 }),
    finish(ball(0.031, 1.08, 0.92, 0.95, 0, 0.069, 0), { rough: 0.4 }),
  ];
  for (const s of [-1, 1]) {
    parts.push(finish(ball(0.0105, 0.75, 1.9, 0.6, 0, 0, 0).rotateZ(-s * 0.55).translate(s * 0.024, 0.1, -0.002), { rough: 0.45, shade: () => 0.93 }));
    parts.push(finish(ball(0.0042, 1, 1.25, 0.6, s * 0.0118, 0.069, 0.0275), { color: '#15181a', rough: 0.12 }));
    parts.push(finish(ball(0.0095, 1, 0.8, 1.2, s * 0.012, 0.009, 0.006), { rough: 0.45, shade: () => 0.8 }));
  }
  return merge(parts);
}

function filmCamera() {
  return merge([
    finish(softBox(0.122, 0.05, 0.036, 0.006, { seg: 2 }).translate(0, 0.027, 0), { color: '#24272a', rough: 0.8 }),
    finish(softBox(0.124, 0.018, 0.037, 0.005, { seg: 2 }).translate(0, 0.061, 0), { color: '#c9cbc8', rough: 0.3, metal: 0.8 }),
    finish(softBox(0.032, 0.016, 0.03, 0.004).translate(0, 0.075, 0), { color: '#c9cbc8', rough: 0.3, metal: 0.8 }),
    finish(turned([[0.0255, 0], [0.0255, 0.016], [0.023, 0.028], [0.02, 0.029], [0.018, 0.022], [0, 0.021]], 20).rotateX(Math.PI / 2).translate(0, 0.032, 0.016), { color: '#17191b', rough: 0.25 }),
    finish(turned([[0.008, 0], [0.008, 0.007], [0, 0.0075]], 12).translate(0.044, 0.07, 0), { color: '#b9bbb8', rough: 0.3, metal: 0.8 }),
  ]);
}

// ---- what the office supplies

function papers() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const turn = [0.05, -0.03, 0.02, -0.07][i];
    parts.push(finish(plate(roundedRect(0.21, 0.297, 0.0008, 1), 0.0042, 0.0004, { seg: 1 }).rotateY(turn).translate(0.002 * i, 0.0022 + i * 0.0044, 0), { color: '#edeee6', rough: 0.85, shade: () => 0.86 + i * 0.045 }));
  }
  const y = 4 * 0.0044 + 0.0004;
  const bar = (w, d, x, z, ink) => finish(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z).rotateY(-0.07).translate(0.006, 0, 0), { color: ink, rough: 0.9 });
  parts.push(bar(0.07, 0.006, -0.05, -0.118, '#2b4a3a'));
  for (let i = 0; i < 11; i++) parts.push(bar(i % 4 === 3 ? 0.09 : 0.155 - (i % 3) * 0.008, 0.0021, i % 4 === 3 ? -0.04 : -0.008 - (i % 3) * 0.004, -0.092 + i * 0.0165, '#8f958f'));
  return merge(parts);
}

function phone() {
  const dark = { color: '#d6d4c8', rough: 0.42 };
  const wedge = (x, y, z) => [x, y > 0 ? y + (0.028 * -z) / 0.1 + 0.006 : y, z];
  const parts = [finish(deform(softBox(0.19, 0.042, 0.2, 0.011, { seg: 2 }), wedge).translate(0, 0.022, 0), { ...dark, shade: (x, y) => 0.6 + 0.4 * Math.min(1, y / 0.03) })];
  const tilt = (g, x, z, lift) => g.rotateX(0.27).translate(x, 0.05 + (0.028 * -z) / 0.1 + lift, z);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) parts.push(finish(tilt(softBox(0.0165, 0.006, 0.0125, 0), 0.012 + c * 0.0225, -0.02 + r * 0.0185, 0), { color: '#f1f0e8', rough: 0.5 }));
  parts.push(finish(tilt(softBox(0.066, 0.003, 0.022, 0), 0.034, -0.062, 0), { color: '#27312c', rough: 0.2 }));
  // Handset in its cradle.
  const bow = (x, y, z) => [x, y + 0.012 * Math.cos((z / 0.105) * 1.5), z];
  parts.push(finish(deform(softBox(0.036, 0.022, 0.206, 0.01, { seg: 2, mid: [1, 1, 4] }), bow).translate(-0.058, 0.073, 0), dark));
  for (const z of [-0.082, 0.082]) parts.push(finish(softBox(0.047, 0.03, 0.047, 0.013, { seg: 1 }).translate(-0.058, 0.066, z), dark));
  const cord = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = t * Math.PI * 2 * 12;
    cord.push(new THREE.Vector3(-0.1 - Math.sin(t * Math.PI) * 0.035 + Math.cos(a) * 0.0045, 0.007 + Math.sin(a) * 0.0045, 0.08 - t * 0.15));
  }
  parts.push(finish(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 84, 0.0014, 3), dark));
  return merge(parts);
}

function plant() {
  const parts = [
    finish(turned([[0, 0], [0.038, 0], [0.042, 0.004], [0.053, 0.082], [0.054, 0.09], [0.05, 0.091], [0.048, 0.08], [0, 0.079]], 18), { rough: 0.55, shade: (x, y) => 0.62 + 0.38 * Math.min(1, y / 0.05) }),
    finish(turned([[0.0482, 0.0795], [0, 0.082]], 12), { color: '#1d140d', rough: 1 }),
  ];
  for (let i = 0; i < 13; i++) {
    const inner = i < 5;
    const long = inner ? 0.2 + (i % 3) * 0.028 : 0.15 + (i % 4) * 0.02;
    const wide = 0.028 + (i % 3) * 0.005;
    const reach = inner ? 0.35 : 0.95 + (i % 3) * 0.16;
    const shape = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const s = Math.sin(a);
      shape.push({ x: Math.cos(a) * wide * (0.62 - 0.3 * s), y: (s * long) / 2, nx: Math.cos(a), ny: s });
    }
    const leaf = slab(shape, 0.0016, 0, { seg: 0, rings: 2 }).translate(0, long / 2, 0);
    deform(leaf, (x, y, z) => { // each leaf arches over by its own weight and folds along the midrib
      const a = reach * (y / long) ** 1.35;
      return [x, y * Math.cos(a * 0.62), z + y * Math.sin(a * 0.62) + Math.abs(x) * -0.32];
    });
    leaf.rotateY(i * 2.399).translate(Math.sin(i * 2.399) * 0.012, 0.078, Math.cos(i * 2.399) * 0.012);
    parts.push(finish(leaf, { color: ['#2f6b3f', '#3c7a45', '#285c3a'][i % 3], rough: 0.5, shade: (x, y) => 0.4 + 0.6 * Math.min(1, (y - 0.07) / 0.12) }));
  }
  return merge(parts);
}

/** A line of hills for the photo: down to the picture's lower edge from the given points. */
function ridge(points) {
  const shape = new THREE.Shape([[-0.038, -0.052], [0.038, -0.052], ...points.toReversed()].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape);
}

function photo() {
  const lean = (g) => g.rotateX(-0.2).translate(0, 0.083, -0.012);
  return merge([
    finish(lean(slab(roundedRect(0.13, 0.165, 0.003, 2), 0.012, 0.003, { seg: 2 })), { color: '#3a2a1c', rough: 0.4 }),
    finish(lean(new THREE.PlaneGeometry(0.106, 0.141).translate(0, 0, 0.0064)), { color: '#e8e6dc', rough: 0.3 }),
    finish(lean(new THREE.PlaneGeometry(0.076, 0.104).translate(0, 0.004, 0.0068)), { color: '#7c8d86', rough: 0.25, shade: (x, y) => 0.45 + y * 6 }),
    finish(lean(ridge([[-0.038, -0.01], [-0.02, 0.012], [-0.006, -0.002], [0.014, 0.024], [0.038, 0.002]]).translate(0, 0.004, 0.0071)), { color: '#4a5f5a', rough: 0.3 }),
    finish(lean(ridge([[-0.038, -0.03], [-0.012, -0.018], [0.012, -0.028], [0.038, -0.014]]).translate(0, 0.004, 0.0074)), { color: '#22332d', rough: 0.3 }),
    finish(softBox(0.04, 0.13, 0.003, 0.001).rotateX(0.36).translate(0, 0.063, -0.051), { color: '#1f1813', rough: 0.8 }),
  ]);
}

// One clear accent per desk, muted enough for this room.
const ACCENTS = ['#3a62c4', '#d9583f', '#ecc85a', '#b7a3dc', '#9dbb6c', '#ecebe3'];
export const PROPS = {
  coffee: { make: () => icedDrink('#4a2a18', '#c9a27a', '#2f6b4a'), foot: 0.056, tones: ['#ffffff'] },
  matcha: { make: () => icedDrink('#e9e6d6', '#86a850', '#f4f4ee'), foot: 0.056, tones: ['#ffffff'] },
  tumbler: { make: tumbler, foot: 0.066, tones: ACCENTS },
  headphones: { make: headphones, foot: 0.12, tones: ACCENTS },
  earbuds: { make: earbuds, foot: 0.045, tones: ACCENTS },
  mobile: { make: mobile, foot: 0.075, tones: ACCENTS },
  figure: { make: figure, foot: 0.048, tones: ACCENTS },
  camera: { make: filmCamera, foot: 0.075, tones: ['#ffffff'] },
  papers: { make: papers, foot: 0.17, tones: ['#ffffff'] },
  phone: { make: phone, foot: 0.15, tones: ['#ffffff', '#9fb0a6', '#6f7c7c'] },
  plant: { make: plant, foot: 0.085, tones: ['#e6e3d8', '#c9c2b0', '#56635c'] },
  photo: { make: photo, foot: 0.1, shift: -0.03, tones: ['#ffffff'] },
};
const OWN = ['coffee', 'matcha', 'tumbler', 'headphones', 'earbuds', 'mobile', 'figure', 'camera'];
const OFFICE = ['papers', 'phone', 'plant', 'photo'];

// Free places on a desk, seen from the chair: x to the person's left, z towards the divider.
const PLACES = {
  desk: [[0.5, 0.2], [-0.48, 0.21], [0.42, -0.12], [-0.43, -0.13]],
  manager: [[0.36, 0.2], [-0.42, 0.18], [-0.5, -0.14], [0.52, -0.16]],
};

/** Two or three things for this desk, always the same ones for the same seat id: some brought in, one supplied. */
export function pickProps(seat) {
  const pick = (list, salt) => list[Math.floor(hash(seat.id, salt) * list.length)];
  const own = pick(OWN, 1);
  const chosen = [own];
  if (hash(seat.id, 3) < 0.6) chosen.push(pick(OWN.filter((n) => n !== own), 2));
  if (hash(seat.id, 7) < 0.55) chosen.push(pick(OFFICE, 8));
  const places = PLACES[seat.kind];
  const start = Math.floor(hash(seat.id, 4) * places.length);
  const accent = pick(ACCENTS, 9);
  return chosen.map((name, i) => {
    const [x, z] = places[(start + i) % places.length];
    const { tones } = PROPS[name];
    const askew = hash(seat.id, 10 + i) - 0.5;
    // Photos, phones and papers face their owner. So do figures and cameras, more or less.
    const turn = name === 'photo' ? Math.PI + x * 0.9 : ['papers', 'phone'].includes(name) ? Math.PI + askew * 0.45 : Math.PI + askew * 1.6;
    return { name, x, z: name === 'papers' ? Math.min(z, 0.17) : z, turn, tone: tones === ACCENTS ? accent : tones[Math.floor(hash(seat.id, 20 + i) * tones.length)] };
  });
}

// ---- stickers on laptop lids

const STICKER = ['#d9583f', '#ecc85a', '#3a62c4', '#b7a3dc', '#9dbb6c', '#f1efe6'];

/** Outline of a sticker as points around the origin, about `r` in size. */
function outline(kind, r) {
  const points = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = { dot: 1, flower: 0.78 + 0.22 * Math.cos(a * 5), burst: 0.86 + 0.14 * Math.sign(Math.cos(a * 9)), blob: 0.88 + 0.12 * Math.sin(a * 3 + 1) }[kind];
    points.push(new THREE.Vector2(Math.cos(a) * r * k, Math.sin(a) * r * k));
  }
  return new THREE.Shape(points);
}

/**
 * A handful of stickers for one lid, flat in the lid's own plane (x across, z deep). Shapes only, no brands.
 * w, d: size of the lid, y: height just above its outer face.
 */
export function stickerGeometry(variant, { w, d, y }) {
  const parts = [];
  const put = (shape, x, z, turn, ink, lift) => parts.push(finish(new THREE.ShapeGeometry(shape).rotateZ(turn).rotateX(-Math.PI / 2).translate(x, y + lift * 0.00012, z), { color: ink, rough: 0.35 }));
  const sets = [
    [['flower', -0.32, -0.22, 0.03], ['dot', -0.14, -0.3, 0.021], ['burst', 0.34, 0.24, 0.032]],
    [['blob', 0.31, -0.24, 0.034], ['flower', 0.33, 0.12, 0.022], ['dot', -0.33, 0.27, 0.026], ['burst', -0.17, 0.3, 0.019]],
  ];
  sets[variant].forEach(([kind, u, v, r], i) => {
    const x = u * w;
    const z = v * d + d / 2;
    const turn = i * 1.3 + variant;
    put(outline(kind, r * 1.12), x, z, turn, '#f7f6f0', i * 3); // the white border of a die-cut sticker
    put(outline(kind, r), x, z, turn, STICKER[(i * 2 + variant * 3) % STICKER.length], i * 3 + 1);
    if (kind === 'dot') { // a face
      for (const s of [-1, 1]) put(outline('dot', r * 0.12), x + s * r * 0.32, z - r * 0.2, 0, '#16211c', i * 3 + 2);
      put(new THREE.Shape().absarc(0, 0, r * 0.5, Math.PI * 1.15, Math.PI * 1.85, false), x, z + r * 0.02, 0, '#16211c', i * 3 + 2);
    }
    if (kind === 'flower') put(outline('dot', r * 0.32), x, z, 0, '#f7f6f0', i * 3 + 2);
  });
  return merge(parts);
}
