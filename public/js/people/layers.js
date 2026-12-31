// One small stack of painted textures shared by everybody: cloth weaves, hair, tee graphics, the ID card,
// eyes and faces. Three kinds of layer:
//   cloth  repeats; grey shades the vertex colour and is also the height used for relief
//   decal  sits once on the surface; alpha says where it covers the vertex colour
//   face   multiplies the skin colour; alpha 0 is the opening for the eye
import * as THREE from 'three';
import { random } from './util.js';

const SIZE = 512;

export const LAYER = {
  plain: 0, jersey: 1, denim: 2, knit: 3, rib: 4, woven: 5, strand: 6, braid: 7, curl: 8, nylon: 9, leather: 10, wrinkle: 11, stripe: 12,
  teeSun: 13, teeWave: 14, teeType: 15, card: 16, eye: 17,
  faceSoft: 18, faceLiner: 19, faceBare: 20, faceStache: 21, faceCalm: 22,
};
export const FIRST_DECAL = 13;
export const FIRST_FACE = 18;
const COUNT = 23;

/** Edge of one repeat in metres, and how deep the relief is, for the cloth layers. */
export const TILE = [0.2, 0.06, 0.05, 0.075, 0.05, 0.05, 0.06, 0.035, 0.06, 0.12, 0.08, 0.46, 0.058];
export const RELIEF = [0, 0.0005, 0.0005, 0.0022, 0.0016, 0.0004, 0.0002, 0.0028, 0.0016, 0.0008, 0.0004, 1, 0];

/** The part of the head that the face paintings cover, in head space metres. */
export const FACE_BOX = { x: -0.1, y: -0.01, size: 0.2 };

function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return c.getContext('2d', { willReadFrequently: true });
}

export function createLayers() {
  const data = new Uint8Array(SIZE * SIZE * 4 * COUNT);
  const put = (layer, colour, alpha) => {
    const c = colour.getImageData(0, 0, SIZE, SIZE).data;
    const a = alpha?.getImageData(0, 0, SIZE, SIZE).data;
    const base = layer * SIZE * SIZE * 4;
    for (let y = 0; y < SIZE; y++) { // canvas rows run down, texture rows run up
      const from = (SIZE - 1 - y) * SIZE * 4;
      const to = base + y * SIZE * 4;
      for (let k = 0; k < SIZE * 4; k += 4) {
        data[to + k] = c[from + k]; data[to + k + 1] = c[from + k + 1]; data[to + k + 2] = c[from + k + 2];
        data[to + k + 3] = a ? a[from + k] : c[from + k + 3];
      }
    }
  };
  const cloth = (layer, paint, strength) => {
    const height = canvas();
    height.fillStyle = '#808080';
    height.fillRect(0, 0, SIZE, SIZE);
    paint(height, random(`layer${layer}`));
    const colour = canvas();
    colour.fillStyle = '#808080';
    colour.fillRect(0, 0, SIZE, SIZE);
    colour.globalAlpha = strength;
    colour.drawImage(height.canvas, 0, 0);
    put(layer, colour, height);
  };

  cloth(LAYER.plain, () => {}, 0);
  cloth(LAYER.jersey, (g, r) => { speckle(g, r, 9000, 5, 0.16); lines(g, 64, 0.1, 0); }, 0.5);
  cloth(LAYER.denim, denim, 0.75);
  cloth(LAYER.knit, knit, 0.55);
  cloth(LAYER.rib, (g) => ribs(g, 12), 0.5);
  cloth(LAYER.woven, (g, r) => { speckle(g, r, 14000, 7, 0.2); lines(g, 90, 0.08, 1); }, 0.6);
  cloth(LAYER.strand, strands, 0.85);
  cloth(LAYER.braid, braid, 0.8);
  cloth(LAYER.curl, curls, 0.6);
  cloth(LAYER.nylon, (g, r) => cloudy(g, r, 90, 46, 0.22), 0.25);
  cloth(LAYER.leather, (g, r) => speckle(g, r, 7000, 4, 0.18), 0.35);
  cloth(LAYER.wrinkle, wrinkles, 0);
  put(LAYER.stripe, stripes());

  const decal = (layer, paint) => { const g = canvas(); paint(g); put(layer, g); };
  decal(LAYER.teeSun, teeSun);
  decal(LAYER.teeWave, teeWave);
  decal(LAYER.teeType, teeType);
  decal(LAYER.card, card);
  decal(LAYER.eye, eye);

  const face = (layer, look) => { const colour = canvas(); const cut = canvas(); paintFace(colour, cut, look); put(layer, colour, cut); };
  face(LAYER.faceSoft, { lash: 1.25, wing: 0.5, lip: [238, 186, 178], lipSize: 1.06, brow: 0.9, blush: 0.75 });
  face(LAYER.faceLiner, { lash: 1.5, wing: 1, lip: [228, 160, 158], lipSize: 1.12, brow: 0.95, blush: 0.9, freckles: true });
  face(LAYER.faceBare, { lash: 0.8, wing: 0, lip: [244, 208, 198], lipSize: 0.92, brow: 1.2, blush: 0.2 });
  face(LAYER.faceStache, { lash: 0.8, wing: 0, lip: [242, 204, 194], lipSize: 0.92, brow: 1.25, blush: 0.22, stache: true });
  face(LAYER.faceCalm, { lash: 1.15, wing: 0.3, lip: [233, 178, 170], lipSize: 1, brow: 1.05, blush: 0.6, calm: true });

  const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, COUNT);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// ------------------------------------------------------------------ cloth

const grey = (l, a = 1) => `rgba(${l},${l},${l},${a})`;

/** Draws something nine times so it continues over the edges of the tile. */
function wrapped(g, x, y, r, draw) {
  for (const dx of [-SIZE, 0, SIZE]) {
    if (x + dx + r < 0 || x + dx - r > SIZE) continue;
    for (const dy of [-SIZE, 0, SIZE]) {
      if (y + dy + r < 0 || y + dy - r > SIZE) continue;
      g.save(); g.translate(x + dx, y + dy); draw(); g.restore();
    }
  }
}

function speckle(g, r, n, size, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r.chance(0.5) ? grey(255, a * r.next()) : grey(0, a * r.next());
    g.fillRect(r.next() * SIZE, r.next() * SIZE, 1 + r.next() * size, 1 + r.next() * 2);
  }
}

function lines(g, n, a, across) {
  g.fillStyle = grey(0, a);
  for (let i = 0; i < n; i++) { const p = (i / n) * SIZE; g.fillRect(across ? 0 : p, across ? p : 0, across ? SIZE : SIZE / n / 2, across ? SIZE / n / 2 : SIZE); }
}

function cloudy(g, r, n, size, a) {
  for (let i = 0; i < n; i++) {
    const s = size * r.range(0.6, 1.8);
    const l = r.chance(0.5) ? 255 : 0;
    wrapped(g, r.next() * SIZE, r.next() * SIZE, s, () => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, s);
      f.addColorStop(0, grey(l, a)); f.addColorStop(1, grey(l, 0));
      g.fillStyle = f; g.fillRect(-s, -s, 2 * s, 2 * s);
    });
  }
}

function denim(g, r) {
  cloudy(g, r, 60, 70, 0.1);
  g.lineWidth = 3.2;
  for (let i = -64; i < 64; i++) { // twill, 64 threads across so the diagonal meets itself
    g.strokeStyle = grey(i % 2 ? 40 : 225, 0.32);
    g.beginPath(); g.moveTo(i * 8, 0); g.lineTo(i * 8 + SIZE, SIZE); g.stroke();
  }
  for (let i = 0; i < 700; i++) { g.fillStyle = grey(r.chance(0.6) ? 255 : 20, 0.13); g.fillRect(r.next() * SIZE, r.next() * SIZE, 2, 20 + r.next() * 60); }
}

function knit(g) { // columns of small V stitches
  const n = 8;
  const w = SIZE / n;
  const h = SIZE / 10;
  g.fillStyle = grey(60); g.fillRect(0, 0, SIZE, SIZE);
  for (let c = 0; c < n; c++) for (let k = -1; k <= 10; k++) for (const s of [-1, 1]) {
    g.save();
    g.translate((c + 0.5) * w + s * w * 0.24, k * h + h / 2);
    g.rotate(s * -0.55);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.75);
    f.addColorStop(0, grey(225)); f.addColorStop(0.6, grey(170)); f.addColorStop(1, grey(90, 0.2));
    g.fillStyle = f;
    g.beginPath(); g.ellipse(0, 0, w * 0.21, h * 0.72, 0, 0, 7); g.fill();
    g.restore();
  }
}

function ribs(g, n) {
  for (let x = 0; x < SIZE; x++) { g.fillStyle = grey(Math.round(128 + 110 * Math.sin((x / SIZE) * n * Math.PI * 2))); g.fillRect(x, 0, 1, SIZE); }
}

function strands(g, r) { // hair runs along v
  for (let i = 0; i < 420; i++) {
    const x = r.next() * SIZE;
    const w = r.range(1.5, 13);
    const l = r.chance(0.5) ? r.range(150, 255) : r.range(0, 90);
    const sway = r.range(-10, 10);
    g.strokeStyle = grey(Math.round(l), r.range(0.12, 0.4));
    g.lineWidth = w;
    for (const dx of [-SIZE, 0, SIZE]) { g.beginPath(); g.moveTo(x + dx, -4); g.bezierCurveTo(x + dx + sway, SIZE * 0.33, x + dx - sway, SIZE * 0.66, x + dx, SIZE + 4); g.stroke(); }
  }
}

function braid(g) { // one plait per tile width
  g.fillStyle = grey(30); g.fillRect(0, 0, SIZE, SIZE);
  const n = 4;
  const h = SIZE / n;
  for (let k = -1; k <= n; k++) for (const s of [-1, 1]) {
    wrapped(g, SIZE / 2 + s * SIZE * 0.21, k * h + (s > 0 ? h / 2 : 0) + h / 2, SIZE / 2, () => {
      g.rotate(s * -0.75);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, SIZE * 0.36);
      f.addColorStop(0, grey(240)); f.addColorStop(0.55, grey(150)); f.addColorStop(1, grey(40, 0));
      g.fillStyle = f; g.beginPath(); g.ellipse(0, 0, SIZE * 0.17, SIZE * 0.36, 0, 0, 7); g.fill();
    });
  }
}

function curls(g, r) { // ringlets seen from outside: arcs inside arcs
  g.fillStyle = grey(96); g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 150; i++) {
    const s = r.range(30, 60);
    const turn = r.next() * 7;
    wrapped(g, r.next() * SIZE, r.next() * SIZE, s * 1.3, () => {
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = grey(84 + k * 22, 0.7); g.lineWidth = s * 0.34 * (1 - k * 0.18); g.lineCap = 'round';
        g.beginPath(); g.arc(0, 0, s * (0.95 - k * 0.03), turn + k * 0.1, turn + 3.6 - k * 0.1); g.stroke();
      }
    });
  }
}

function stripes() { // navy bands on a striped sleeve, one per tile
  const g = canvas();
  g.fillStyle = '#808080'; g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = '#12182a'; g.fillRect(0, 0, SIZE, SIZE * 0.42);
  return g;
}

function wrinkles(g, r) { // a few long, soft creases, mostly across the limb
  for (let i = 0; i < 26; i++) {
    const len = r.range(200, 420);
    const w = r.range(26, 64);
    const turn = r.range(-0.5, 0.5);
    const bow = r.range(-70, 70);
    const up = r.chance(0.5);
    wrapped(g, r.next() * SIZE, r.next() * SIZE, len, () => {
      g.rotate(turn);
      g.lineCap = 'round';
      for (let k = 0; k < 9; k++) {
        const f = 1 - k / 9;
        g.strokeStyle = grey(up ? 255 : 0, 0.055); g.lineWidth = w * f;
        g.beginPath(); g.moveTo((-len / 2) * (0.6 + 0.4 * f), 0); g.quadraticCurveTo(0, bow, (len / 2) * (0.6 + 0.4 * f), 0); g.stroke();
      }
    });
  }
}

// ------------------------------------------------------------------ made-up graphics

function teeSun(g) { // a sun going down behind stripes
  g.translate(256, 250);
  g.fillStyle = '#e2683f';
  g.beginPath(); g.arc(0, 0, 170, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) g.fillRect(-200, 4 + i * 24, 400, 4 + i * 2.4);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#23314d';
  g.font = '700 38px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center';
  g.fillText('SLOW  HOURS', 0, 222);
}

function teeWave(g) { // warped checkerboard
  g.fillStyle = '#28344f';
  const n = 9;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if ((i + j) % 2) continue;
    const at = (a, b) => { const x = 70 + (a / n) * 372; const y = 60 + (b / n) * 392; return [x + Math.sin(b * 0.9) * 26, y + Math.sin(a * 0.8) * 22]; };
    g.beginPath();
    for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) g.lineTo(...at(a, b));
    g.fill();
  }
}

function teeType(g) { // stacked words, printed small
  g.fillStyle = '#e8e2d2';
  g.textAlign = 'center';
  g.font = '800 92px "Helvetica Neue", Arial, sans-serif';
  ['soft', 'reset', 'club'].forEach((w, i) => g.fillText(w, 256, 150 + i * 88));
  g.lineWidth = 7; g.strokeStyle = '#e8e2d2';
  g.beginPath(); g.ellipse(256, 398, 120, 30, 0, 0, 7); g.stroke();
  g.beginPath(); g.ellipse(256, 398, 44, 30, 0, 0, 7); g.stroke();
}

/** Left half: the ID card. Right half: the tablet screen above, a cup label below. */
function card(g) {
  g.fillStyle = '#eef1ee'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#2d4f86'; g.fillRect(0, 0, 256, 74);
  g.fillStyle = '#eef1ee'; g.font = '700 27px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('FLOOR PASS', 128, 48);
  g.fillStyle = '#c7d2d3'; g.fillRect(64, 94, 128, 140);
  g.fillStyle = '#5b6b78'; g.beginPath(); g.arc(128, 146, 30, 0, 7); g.fill(); g.beginPath(); g.ellipse(128, 234, 52, 48, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#34404c'; g.fillRect(48, 256, 160, 15);
  g.fillStyle = '#9aa7ad'; g.fillRect(68, 284, 120, 10);
  for (let i = 0; i < 30; i++) { g.fillStyle = '#34404c'; g.fillRect(48 + i * 5.4, 316, (i * 7) % 4 + 1, 40); }

  g.fillStyle = '#10202b'; g.fillRect(256, 0, 256, 384);
  g.fillStyle = '#8fd3dd'; g.fillRect(282, 34, 130, 14);
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? '#3f6f7c' : '#7dbfca'; g.fillRect(282, 76 + i * 31, 90 + ((i * 53) % 110), 9); }
  g.fillStyle = '#ffffff'; g.fillRect(0, 384, 512, 128);
}

function eye(g) { // the vertex colour shows through the ring of the iris
  g.fillStyle = '#efe9e4'; g.fillRect(0, 0, SIZE, SIZE);
  const c = 256;
  const R = 110;
  const edge = g.createRadialGradient(c, c, 120, c, c, 256);
  edge.addColorStop(0, 'rgba(120,70,60,0)'); edge.addColorStop(1, 'rgba(120,70,60,0.35)');
  g.fillStyle = edge; g.fillRect(0, 0, SIZE, SIZE);
  g.save(); g.beginPath(); g.arc(c, c, R, 0, 7); g.clip();
  g.clearRect(0, 0, SIZE, SIZE);
  const ring = g.createRadialGradient(c, c, 32, c, c, R);
  ring.addColorStop(0, 'rgba(10,6,5,0.65)'); ring.addColorStop(0.45, 'rgba(10,6,5,0.1)'); ring.addColorStop(0.78, 'rgba(10,6,5,0.14)'); ring.addColorStop(1, 'rgba(10,6,5,0.85)');
  g.fillStyle = ring; g.fillRect(0, 0, SIZE, SIZE);
  const lid = g.createLinearGradient(0, c - R, 0, c + 20);
  lid.addColorStop(0, 'rgba(10,6,5,0.75)'); lid.addColorStop(1, 'rgba(10,6,5,0)');
  g.fillStyle = lid; g.fillRect(0, 0, SIZE, SIZE);
  g.restore();
  g.fillStyle = '#080506'; g.beginPath(); g.arc(c, c, 41, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.ellipse(c - 28, c - 37, 17, 19, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(c + 36, c + 34, 11, 0, 7); g.fill();
}

// ------------------------------------------------------------------ faces

function paintFace(g, cut, look) {
  const r = random(JSON.stringify(look));
  const k = SIZE / FACE_BOX.size;
  for (const c of [g, cut]) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, SIZE, SIZE);
    c.setTransform(k, 0, 0, -k, -FACE_BOX.x * k, SIZE + FACE_BOX.y * k); // from here on: metres, y up
    c.lineCap = 'round'; c.lineJoin = 'round';
  }
  const soft = (x, y, rx, ry, colour, a) => {
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, `rgba(${colour},${a})`); f.addColorStop(0.5, `rgba(${colour},${a * 0.55})`); f.addColorStop(1, `rgba(${colour},0)`);
    g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  // Warmth where blood sits close to the skin.
  soft(0, 0.081, 0.016, 0.012, '232,140,116', 0.16 + look.blush * 0.2);
  for (const s of [-1, 1]) {
    soft(s * 0.044, 0.086, 0.026, 0.019, '224,108,96', 0.4 * look.blush);
    soft(s * 0.019, 0.111, 0.014, 0.016, '120,62,56', 0.17); // inner corner of the socket
    soft(s * 0.034, 0.1225, 0.021, 0.0085, '130,72,62', 0.17); // under the brow
    soft(s * 0.03, 0.1015, 0.016, 0.006, '150,84,84', 0.07);
    soft(s * 0.0165, 0.0745, 0.006, 0.008, '120,60,50', 0.16); // crease beside the nostril
  }
  if (look.freckles) for (let i = 0; i < 70; i++) {
    const x = (r.next() + r.next() - 1) * 0.056;
    soft(x, 0.092 + (r.next() - 0.5) * 0.024 - Math.abs(x) * 0.1, 0.0009 + r.next() * 0.0006, 0.0009, '120,62,40', 0.5);
  }
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1); cut.save(); cut.scale(s, 1);
    paintEye(g, cut, look);
    paintBrow(g, look, r);
    g.fillStyle = 'rgba(70,32,26,0.55)'; // nostril
    g.beginPath(); g.ellipse(0.0068, 0.0712, 0.0031, 0.0014, 0.3, 0, 7); g.fill();
    g.restore(); cut.restore();
  }
  soft(0, 0.0675, 0.012, 0.004, '120,60,50', 0.2);
  paintMouth(g, look);
  if (look.stache) for (let i = 0; i < 330; i++) {
    const x = (r.next() * 2 - 1) * 0.0235;
    const y = 0.0592 + r.next() * 0.0058 - Math.abs(x) * 0.16;
    g.strokeStyle = 'rgba(40,24,18,0.42)'; g.lineWidth = 0.0004;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sign(x) * 0.0022, y - 0.0021); g.stroke();
  }
}

function eyeShape(look) {
  const top = look.calm ? 0.1163 : 0.1174; // the lid rests on the iris, or everybody looks startled
  const tilt = look.wing ? 0.0014 : 0.0004;
  return { in: [0.0168, 0.1086], out: [0.0466, 0.1112 + tilt], top: top + 0.0006, bottom: 0.1036 };
}

function paintEye(g, cut, look) {
  const e = eyeShape(look);
  const upper = (c, dy = 0) => c.bezierCurveTo(0.0205, e.top + dy, 0.0385, e.top + 0.0022 + dy, e.out[0], e.out[1]);
  const lower = (c) => c.bezierCurveTo(0.041, e.bottom - 0.001, 0.0245, e.bottom - 0.0006, e.in[0], e.in[1]);
  cut.fillStyle = '#000000';
  cut.beginPath(); cut.moveTo(...e.in); upper(cut); lower(cut); cut.fill();
  // Under the cut the paint is dark, so its filtered edge reads as lashes and not as a pale rim.
  g.fillStyle = 'rgb(60,34,30)';
  g.beginPath(); g.moveTo(...e.in); upper(g); lower(g); g.fill();
  g.strokeStyle = 'rgba(110,56,50,0.5)'; g.lineWidth = 0.0012;
  g.beginPath(); g.moveTo(...e.out); lower(g); g.stroke();
  g.strokeStyle = `rgba(96,52,44,${look.calm ? 0.3 : 0.5})`; g.lineWidth = 0.0009; // crease of the lid
  g.beginPath(); g.moveTo(e.in[0] + 0.002, e.in[1] + 0.004); g.bezierCurveTo(0.022, e.top + 0.0036, 0.038, e.top + 0.0058, e.out[0] + 0.0015, e.out[1] + 0.0035); g.stroke();
  g.fillStyle = 'rgba(22,13,12,0.96)'; // upper lashes: a line that grows towards the outer corner
  const t = 0.0011 * look.lash;
  g.beginPath(); g.moveTo(...e.in); upper(g);
  g.lineTo(e.out[0] + 0.0045 * look.wing, e.out[1] + 0.0036 * look.wing);
  g.bezierCurveTo(0.0405, e.top + 0.0022 + t * 2.2, 0.0215, e.top + t * 1.4, e.in[0], e.in[1]); g.fill();
}

function paintBrow(g, look, r) {
  const y = look.calm ? 0.1345 : 0.1335;
  const arch = look.calm ? 0.0022 : 0.0045;
  const line = (t) => [0.0125 + t * 0.0385, y + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * arch - Math.max(0, t - 0.62) * 0.011];
  const thick = (t) => 0.0021 * look.brow * (t < 0.15 ? 0.7 + t * 2 : 1 - Math.max(0, t - 0.55) * 1.55);
  g.fillStyle = 'rgba(44,27,22,0.5)';
  g.beginPath();
  for (let i = 0; i <= 14; i++) { const p = line(i / 14); g.lineTo(p[0], p[1] + thick(i / 14)); }
  for (let i = 14; i >= 0; i--) { const p = line(i / 14); g.lineTo(p[0], p[1] - thick(i / 14)); }
  g.fill();
  for (let i = 0; i < 90; i++) {
    const t = r.next();
    const p = line(t);
    const h = thick(t);
    const o = r.next() * 2 - 1;
    g.strokeStyle = 'rgba(34,20,16,0.6)'; g.lineWidth = 0.00045;
    g.beginPath(); g.moveTo(p[0], p[1] + o * h); g.lineTo(p[0] + 0.0028, p[1] + o * h * 0.6 + 0.0012 * (1 - t)); g.stroke();
  }
}

function paintMouth(g, look) {
  const w = 0.0215;
  const m = 0.0498; // where the lips meet
  const up = 0.0083 * look.lipSize;
  const down = 0.0092 * look.lipSize;
  g.save();
  g.filter = 'blur(1.6px)';
  g.fillStyle = `rgb(${look.lip})`;
  g.beginPath(); g.moveTo(-w, m + 0.0006);
  g.bezierCurveTo(-0.014, m + up * 0.75, -0.009, m + up, -0.0048, m + up);
  g.quadraticCurveTo(0, m + up * 0.78, 0.0048, m + up);
  g.bezierCurveTo(0.009, m + up, 0.014, m + up * 0.75, w, m + 0.0006);
  g.bezierCurveTo(0.016, m - down * 0.92, 0.008, m - down, 0, m - down);
  g.bezierCurveTo(-0.008, m - down, -0.016, m - down * 0.92, -w, m + 0.0006);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(92,34,34,0.8)'; g.lineWidth = 0.0009;
  g.beginPath(); g.moveTo(-w - 0.0006, m + 0.0009);
  g.bezierCurveTo(-0.012, m - 0.0006, -0.006, m + 0.001, 0, m - 0.0003);
  g.bezierCurveTo(0.006, m + 0.001, 0.012, m - 0.0006, w + 0.0006, m + 0.0009); g.stroke();
}
