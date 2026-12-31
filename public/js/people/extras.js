// Things people wear or carry on top of their clothes. The lanyard is the one thing everybody has.
import * as THREE from 'three';
import { BONE } from './frame.js';
import { LAYER } from './layers.js';
import { scalp } from './head.js';
import { handPoint } from './hands.js';
import { around, cord } from './tops.js';
import { clamp, lerp, smooth } from './util.js';
import { bind, dim, rgb } from './mesh.js';

const PI = Math.PI;
const solid = (v, col, rough = 0.5, kind = 0) => { v.layer = LAYER.plain; v.col = col; v.rough = rough; v.skin = kind; };

/** Where the card hangs: on the chest, just in front of the clothes. */
export function badgePoint(m, top) {
  const y = m.shoulderY - 0.262 * m.k;
  const p = {};
  around(m, top.sil, y, 0, (top.o.puff ? 0.024 : 0.014) + (top.o.extra || 0), p);
  return { y, z: p.z };
}

export function buildLanyard(body, m, look, top, far) {
  const at = m.badge;
  const col = rgb(look.lanyard);
  const rows = far ? 4 : 10;
  const p = {};
  for (const s of [1, -1]) body.grid({
    rows, cols: 2, flip: true,
    vert(i, j, v) {
      const t = i / rows; // from the side of the neck to the clip
      const y = lerp(m.neckY + (look.top.hooded ? 0.03 : 0.008), at.y + 0.012, t);
      const x = lerp(look.top.hooded ? 0.083 : 0.071, 0.006, t ** 0.82) * m.k;
      const half = top.sil.half(y);
      around(m, top.sil, Math.min(y, m.neckY), Math.asin(clamp(x / half)), 0.0085 + (top.o.extra || 0) + (top.o.puff ? 0.012 : 0), p);
      const drop = 0.026 * m.k * smooth(m.shoulderY + 0.01, m.neckY, y);
      const z = i === rows ? at.z : Math.max(p.z, (look.top.hooded ? 0.058 : 0.03) * (1 - t) + p.z * t) + 0.004 * (j === 1 ? 1 : 0) + 0.003 * (1 - t);
      const across = (j - 1) * 0.0062;
      v.x = s * x + across * 0.95; v.y = y - drop + across * 0.35 * s; v.z = z;
      solid(v, col, 0.7);
      v.shade = j === 1 ? 1.05 : 0.8;
      const k = smooth(0.72, 1, t);
      bind(v, BONE.chest, 1 - k, BONE.badge, k);
    },
  });
  const plate = (w, y0, y1, z, d, paint) => body.grid({
    rows: 3, cols: 3,
    vert(i, j, v) {
      const rx = j === 0 || j === 3; const ry = i === 0 || i === 3;
      v.x = (j < 2 ? -1 : 1) * w; v.y = at.y + (i < 2 ? y0 : y1); v.z = at.z + z + (rx || ry ? 0 : d);
      paint(v, j < 2 ? 0 : 1, i < 2 ? 0 : 1, rx || ry);
      bind(v, BONE.badge, 1);
    },
  });
  plate(0.0062, -0.012, 0.012, 0.003, 0.004, (v) => solid(v, [0.55, 0.57, 0.6], 0.28, -1));
  plate(0.0295, -0.095, -0.01, 0.001, 0.0035, (v, u, w, rim) => {
    v.layer = LAYER.card; v.rough = 0.16; v.col = [0.8, 0.82, 0.82];
    v.u = rim ? 0.02 : lerp(0.004, 0.496, u); v.v = rim ? 0.6 : lerp(0.254, 0.996, w); v.shade = 1;
  });
}

// ------------------------------------------------------------------ head and neck

/** Over-ear headphones, built round their own middle, then put on the head or round the neck. */
export function buildHeadphones(body, m, look, far) {
  const base = body.pos.length / 3;
  const { where, col, pad } = look.headphones;
  const worn = where === 'head';
  const c = rgb(col);
  const dark = rgb(pad);
  const lift = worn ? look.hairLift : 0;
  const W = 0.0835 + lift * 0.5;
  const H = 0.147 + lift;
  const share = worn ? (v) => bind(v, BONE.head, 1) : (v) => bind(v, BONE.chest, 0.8, BONE.neck, 0.2);
  const arc = far ? 5 : 10;
  body.grid({
    rows: arc, cols: far ? 3 : 4, closed: true,
    vert(i, j, v) {
      const a = lerp(0.12, PI - 0.12, i / arc);
      const e = (j / (far ? 3 : 4)) * 2 * PI;
      const mid = smooth(0.5, 1.1, a) * smooth(PI - 0.5, PI - 1.1, a);
      const r = Math.cos(e) * lerp(0.003, 0.0062, mid);
      v.x = Math.cos(a) * (W + 0.006 + r); v.y = Math.sin(a) * (H + r); v.z = -Math.sin(e) * lerp(0.0065, 0.013, mid);
      solid(v, mid > 0.5 ? dark : c, 0.45); share(v);
    },
  });
  // Cup: soft pad towards the ear, shell outside.
  const ring = [[0.014, 0], [0.012, 0.024], [-0.005, 0.027], [-0.004, 0.036], [0.011, 0.038], [0.025, 0.0355], [0.031, 0.026], [0.032, 0]];
  const cols = far ? 6 : 10;
  for (const s of [1, -1]) body.grid({
    rows: ring.length - 1, cols, closed: true, flip: s > 0,
    vert(i, j, v) {
      const a = (j / cols) * 2 * PI;
      const [x, r] = ring[i];
      v.x = s * (W - 0.012 + x); v.y = Math.cos(a) * r * 1.12 + 0.002; v.z = -Math.sin(a) * r * 0.94;
      solid(v, i < 4 ? dark : c, i < 4 ? 0.8 : 0.36); v.shade = [0.3, 0.4, 0.5, 1, 0.65, 1, 1.05, 1.05][i]; share(v);
    },
  });
  const M = new THREE.Matrix4();
  if (worn) M.compose(new THREE.Vector3(0, m.chinY + 0.1 * m.head, m.headZ - 0.008), new THREE.Quaternion(), new THREE.Vector3(m.head, m.head, m.head));
  else {
    const h = look.top.hooded;
    M.compose(new THREE.Vector3(0, m.neckY + (h ? 0.026 : 0.012), h ? 0.058 : 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.32, 0, 0)), new THREE.Vector3(h ? 1.17 : 1.02, h ? 1.14 : 0.94, 1));
  }
  body.transform(base, M);
}

export function buildGlasses(body, m, look) {
  const S = m.head;
  const col = look.glasses === 'wire' ? [0.62, 0.55, 0.42] : rgb('#17171a');
  const kind = look.glasses === 'wire' ? -1 : 0;
  const r = look.glasses === 'wire' ? 0.00085 : 0.0016;
  const paint = (v) => { solid(v, col, 0.3, kind); bind(v, BONE.head, 1); };
  const pt = (x, y, z) => [x * S, m.chinY + y * S, m.headZ + z * S];
  const rx = 0.0215;
  const ry = look.glasses === 'wire' ? 0.0168 : 0.0142;
  for (const s of [1, -1]) {
    const loop = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * 2 * PI;
      const x = 0.0328 + Math.cos(a) * rx;
      loop.push(pt(s * x, 0.1085 + Math.sin(a) * ry, 0.0965 - ((x - 0.01) / 0.05) ** 2 * 0.0105));
    }
    cord(body, loop, r, 3, paint);
    cord(body, [pt(s * 0.0543, 0.1125, 0.0885), pt(s * 0.0665, 0.1135, 0.072), pt(s * 0.0765, 0.113, 0.03), pt(s * 0.079, 0.11, -0.008)], r, 3, paint);
  }
  cord(body, [pt(-0.0115, 0.1105, 0.0965), pt(-0.005, 0.1135, 0.099), pt(0.005, 0.1135, 0.099), pt(0.0115, 0.1105, 0.0965)], r, 3, paint);
}

export function buildJewellery(body, m, look) {
  const gold = look.jewel === 'gold' ? [0.83, 0.6, 0.28] : [0.72, 0.73, 0.75];
  if (look.hoops && !look.earsHidden) for (const s of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const a = (i / 12) * 2 * PI; pts.push([s * (0.0775 + Math.sin(a) * 0.002) * m.head, m.chinY + (0.0625 + Math.cos(a) * 0.0098) * m.head, m.headZ + (-0.008 + Math.sin(a) * 0.0098) * m.head]); }
    cord(body, pts, 0.0011, 3, (v) => { solid(v, gold, 0.22, -1); bind(v, BONE.head, 1); });
  }
  if (look.chain) {
    const pts = [];
    for (let i = 0; i <= 14; i++) { const a = lerp(-1.75, 1.75, i / 14); pts.push([Math.sin(a) * 0.0625 * m.k, m.neckY + 0.012 - 0.036 * Math.max(0, Math.cos(a)) ** 1.6, -0.018 + Math.cos(a) * 0.07 * m.k]); }
    cord(body, pts, 0.0013, 3, (v) => { solid(v, gold, 0.25, -1); bind(v, BONE.chest, 0.6, BONE.neck, 0.4); });
  }
}

export function buildHat(body, m, look, far) {
  const col = rgb(look.hat.col);
  const p = {};
  const S = m.head;
  const put = (v) => { v.x = p.x * S; v.y = m.chinY + p.y * S; v.z = m.headZ + p.z * S; bind(v, BONE.head, 1); };
  const C = far ? 10 : 24;
  if (look.hat.kind === 'beanie') {
    // Folded brim, then a soft crown that stands a little off the head.
    const rows = [[10.9, 0.008, 0.4], [10.75, 0.017, 0.75], [10.9, 0.021, 1], [11.9, 0.022, 1], [12.4, 0.0205, 0.95], [12.5, 0.015, 0.62], [12.9, 0.0155, 0.9], [13.6, 0.02, 1], [14.4, 0.027, 1], [15.2, 0.0285, 1.02], [16, 0.0235, 1.02]];
    body.grid({
      rows: rows.length - 1, cols: C, closed: true,
      vert(i, j, v) {
        const th = (j / C) * 2 * PI - PI;
        const [at, lift, shade] = rows[i];
        const lean = i === rows.length - 1 ? 0 : Math.cos(th); // worn low at the back, the crown is one point
        const back = Math.max(0, -Math.cos(th));
        scalp(Math.min(16, at + lean * (0.95 - 0.3 * Math.max(0, at - 13))), th, lift + 0.012 * back * smooth(12.5, 15, at), look.face, p);
        put(v);
        v.layer = LAYER.rib; v.u = (j / C) * 10; v.v = i * 0.5; v.rough = 0.95; v.col = i < 6 ? col : dim(col, 0.95); v.shade = shade;
      },
    });
    return;
  }
  const rows = [[11.5, 0.003, 0.5], [11.55, 0.0115, 0.9], [12.6, 0.0145, 1], [13.6, 0.0175, 1], [14.5, 0.0185, 1], [15.3, 0.0175, 1.02], [16, 0.0175, 1.02]];
  body.grid({ // six panels
    rows: rows.length - 1, cols: C, closed: true,
    vert(i, j, v) {
      const th = (j / C) * 2 * PI - PI;
      const [at, lift, shade] = rows[i];
      scalp(Math.min(16, at + 0.5 * Math.cos(th) * (i < 4 ? 1 : 0)), th, lift, look.face, p);
      put(v);
      v.layer = LAYER.woven; v.u = (j / C) * 11; v.v = at; v.rough = 0.92; v.col = col; v.shade = shade * (j % 4 === 0 && i > 0 ? 0.86 : 1);
    },
  });
  const B = far ? 5 : 12;
  for (const under of [0, 1]) body.grid({ // curved brim, top and underside
    rows: 3, cols: B, flip: !under,
    vert(i, j, v) {
      const th = lerp(-1.02, 1.02, j / B);
      scalp(11.75 + 0.42 * Math.cos(th), th, 0.0105, look.face, p);
      const out = (i / 3) * 0.066 * Math.cos(th * 1.32) ** 0.6;
      p.x *= 1 + out * 1.2; p.z += out; p.y -= out * 0.22 + (p.x * p.x) * 4.2 * (i / 3) - (under ? -0.003 : 0);
      put(v);
      v.layer = LAYER.woven; v.u = j * 0.6; v.v = i * 0.5; v.rough = 0.92; v.col = under ? dim(col, 0.6) : col; v.shade = 1;
    },
  });
}

// ------------------------------------------------------------------ things in the hands

const straw = rgb('#e9ece8');

/** A drink in the right hand. It stands along the thumb side, so a level hand holds it upright. */
export function buildCup(body, m, look, far) {
  const c = look.cup;
  const col = rgb(c.col);
  const at = (v, r, a, h) => { // r round the middle of the cup, h up from its foot
    handPoint(m, -1, 0.072 + Math.cos(a) * r, h - 0.058, -0.05 + Math.sin(a) * r, v);
    bind(v, BONE.cup, 1);
  };
  const cols = far ? 6 : 9;
  const profile = c.kind === 'latte'
    ? [[0, 0, '#2c1a12'], [0.029, 0, '#2c1a12'], [0.031, 0.02, '#4a2c1c'], [0.034, 0.06, '#8a5d3e'], [0.0365, 0.088, '#d9bd9b'], [0.0375, 0.104, '#efe6d8'], [0.04, 0.105, '#f4f5f2'], [0.04, 0.112, '#f4f5f2'], [0.034, 0.122, '#eef0ee'], [0, 0.124, '#eef0ee']]
    : [[0, 0, null], [0.027, 0, null], [0.03, 0.006, null], [0.034, 0.07, null], [0.041, 0.085, null], [0.042, 0.15, null], [0.041, 0.153, '#d8dcda'], [0.038, 0.16, '#d8dcda'], [0, 0.162, '#d8dcda']];
  body.grid({
    rows: profile.length - 1, cols, closed: true,
    vert(i, j, v) {
      const [r, h, tint] = profile[i];
      at(v, r, (j / cols) * 2 * PI, h);
      solid(v, tint ? rgb(tint) : col, c.kind === 'latte' ? 0.14 : 0.4);
      v.shade = i < 2 ? 0.6 : 1;
    },
  });
  if (far) return;
  const top = c.kind === 'latte' ? 0.12 : 0.158;
  body.grid({
    rows: 1, cols: 5, closed: true,
    vert(i, j, v) {
      const a = (j / 5) * 2 * PI;
      handPoint(m, -1, 0.072 + Math.cos(a) * 0.0032 + 0.008 + i * 0.012, top - 0.058 + i * 0.07, -0.05 + Math.sin(a) * 0.0032, v);
      bind(v, BONE.cup, 1);
      solid(v, c.kind === 'latte' ? rgb('#2e5a45') : straw, 0.4);
    },
  });
}

/** A tablet or a clipboard lying on the open left hand. */
export function buildTablet(body, m, look) {
  const clip = look.tablet === 'clipboard';
  const W = 0.0975;
  const H = clip ? 0.142 : 0.132;
  const at = (v, x, y, up) => { handPoint(m, 1, 0.055 + y, x, -0.026 - up, v); bind(v, BONE.tablet, 1); };
  const slab = (w, h, z0, z1, y, paint) => {
    for (const top of [1, 0]) body.grid({
      rows: 3, cols: 3, flip: !!top,
      vert(i, j, v) {
        const rim = i === 0 || j === 0 || i === 3 || j === 3;
        at(v, (j < 2 ? -1 : 1) * w, y + (i < 2 ? -1 : 1) * h, rim ? (z0 + z1) / 2 : top ? z1 : z0);
        paint(v, j < 2 ? 0 : 1, i < 2 ? 0 : 1, top && !rim);
      },
    });
  };
  if (clip) {
    slab(W + 0.008, H + 0.012, 0, 0.004, 0, (v) => solid(v, rgb('#7a573a'), 0.7));
    slab(W - 0.004, H - 0.006, 0.004, 0.006, -0.006, (v) => solid(v, rgb('#eceee9'), 0.9));
    slab(0.032, 0.009, 0.004, 0.014, H, (v) => solid(v, [0.6, 0.62, 0.65], 0.3, -1));
  } else {
    slab(W, H, 0, 0.007, 0, (v) => solid(v, rgb('#23262b'), 0.35));
    slab(W - 0.007, H - 0.007, 0.0066, 0.0074, 0, (v, u, w, face) => {
      solid(v, rgb('#10202b'), 0.12);
      if (face) v.layer = LAYER.card;
      v.u = lerp(0.505, 0.995, u); v.v = lerp(0.254, 0.996, w);
      if (!face) { v.layer = LAYER.card; v.u = 0.51; v.v = 0.99; }
    });
  }
}
