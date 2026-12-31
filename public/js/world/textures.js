// Every surface detail is drawn here at start-up. Nothing is downloaded.
import * as THREE from 'three';

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

/** Repeatable random numbers, so the office looks the same after every reload. */
function random(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** Smooth noise that tiles every `period` cells. */
function tileNoise(period, seed) {
  const r = random(seed);
  const grid = Float32Array.from({ length: period * period }, r);
  const ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = ease(x - x0);
    const ty = ease(y - y0);
    const at = (i, j) => grid[(((j % period) + period) % period) * period + (((i % period) + period) % period)];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
}

function dataTexture(data, size, { repeat = true, h = size, type = THREE.UnsignedByteType, mips = true, aniso = 8 } = {}) {
  const t = new THREE.DataTexture(data, size, h, THREE.RGBAFormat, type);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/** A baked light map. Half floats keep slow gradients on white walls free of bands. */
export function lightTexture({ data, w, h }, wrapS = THREE.ClampToEdgeWrapping) {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const t = dataTexture(half, w, { repeat: false, h, type: THREE.HalfFloatType, mips: false, aniso: 1 });
  t.wrapS = wrapS;
  t.channel = 1; // read through uv1
  return t;
}

/**
 * Loop pile carpet, 40 cm a side. r: how high the pile stands (light), g and b: which way it leans, a: yarn tone.
 */
export function carpetTexture() {
  const size = 512;
  const loops = 92;
  const r = random(7);
  const jitter = Array.from({ length: loops * loops }, () => [r() * 0.55 + 0.22, r() * 0.55 + 0.22, r(), r() * Math.PI, 0.8 + r() * 0.35]);
  const height = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * loops;
      const gy = (y / size) * loops;
      const cx = Math.floor(gx);
      const cy = Math.floor(gy);
      let best = 0;
      let bestTone = 0.5;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const [ox, oy, t, a, s] = jitter[((cy + j + loops) % loops) * loops + ((cx + i + loops) % loops)];
          const dx = gx - (cx + i + ox);
          const dy = gy - (cy + j + oy);
          const u = dx * Math.cos(a) + dy * Math.sin(a);
          const v = -dx * Math.sin(a) + dy * Math.cos(a);
          const h = s * (1 - (u * u) / 0.62 - (v * v) / 0.3);
          if (h > best) { best = h; bestTone = t; }
        }
      }
      height[y * size + x] = Math.sqrt(best);
      tone[y * size + x] = bestTone;
    }
  }
  const out = new Uint8Array(size * size * 4);
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      out[i * 4] = height[i] * 235;
      out[i * 4 + 1] = 127.5 + (at(x - 1, y) - at(x + 1, y)) * 120;
      out[i * 4 + 2] = 127.5 + (at(x, y - 1) - at(x, y + 1)) * 120;
      out[i * 4 + 3] = tone[i] * 255;
    }
  }
  return dataTexture(out, size);
}

/** Soft cloudy variation. r and g are two independent fields, used for paint, wear and polish. */
export function cloudTexture() {
  const size = 256;
  const a = [tileNoise(4, 1), tileNoise(16, 2), tileNoise(64, 3)];
  const b = [tileNoise(8, 4), tileNoise(32, 5), tileNoise(128, 6)];
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      out[i] = 255 * (a[0](u * 4, v * 4) * 0.5 + a[1](u * 16, v * 16) * 0.32 + a[2](u * 64, v * 64) * 0.18);
      out[i + 1] = 255 * (b[0](u * 8, v * 8) * 0.4 + b[1](u * 32, v * 32) * 0.3 + b[2](u * 128, v * 128) * 0.3);
      out[i + 2] = out[i];
      out[i + 3] = 255;
    }
  }
  return dataTexture(out, size);
}

/** Plain weave for the dividers, 6 cm a side, close to white so the vertex colour decides the hue. */
export function weaveTexture() {
  const size = 128;
  const threads = 32;
  const r = random(21);
  const warp = Array.from({ length: threads }, () => 0.86 + r() * 0.14);
  const weft = Array.from({ length: threads }, () => 0.86 + r() * 0.14);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * threads;
      const v = (y / size) * threads;
      const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
      const across = over ? u % 1 : v % 1;
      const along = over ? v % 1 : u % 1;
      const round = Math.sin(across * Math.PI) ** 0.6 * (0.7 + 0.3 * Math.sin(along * Math.PI));
      const k = 255 * (0.62 + 0.38 * round) * (over ? warp[Math.floor(u)] : weft[Math.floor(v)]);
      out.set([k, k, k, 255], (y * size + x) * 4);
    }
  }
  return dataTexture(out, size);
}

/** Off-white laminate with a very fine grey fleck, 25 cm a side. */
export function laminateTexture() {
  const size = 256;
  const r = random(51);
  const out = new Uint8Array(size * size * 4).fill(250);
  for (let i = 0; i < 2600; i++) {
    const x = Math.floor(r() * size);
    const y = Math.floor(r() * size);
    const k = 232 + r() * 14;
    const long = r() > 0.6 ? 1 : 0;
    for (let d = 0; d <= long; d++) out.set([k, k + 1, k, 255], (((y + d) % size) * size + x) * 4);
  }
  return dataTexture(out, size);
}

/** Dark walnut, about 0.9 m a side, long straight grain running along u. */
export function woodTexture() {
  const size = 512;
  const broad = tileNoise(8, 31);
  const fine = tileNoise(128, 32);
  const pores = tileNoise(256, 33);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Slow drift along the board, so the lines wander but never curl.
      const bend = broad(u * 2, v * 8) * 0.7 + broad(u * 4 + 3, v * 8) * 0.3;
      const ring = 0.5 + 0.5 * Math.sin((v * 16 + bend * 1.6) * Math.PI * 2);
      const streak = fine(u * 4, v * 128) * 0.6 + fine(u * 8, v * 64 + 9) * 0.4;
      const pore = pores(u * 12, v * 256) > 0.8 ? 0.7 : 1;
      const k = (0.34 + 0.2 * ring ** 2 + 0.46 * streak) * pore;
      out.set([255 * (0.12 + 0.31 * k), 255 * (0.075 + 0.2 * k), 255 * (0.055 + 0.135 * k), 255], (y * size + x) * 4);
    }
  }
  const t = dataTexture(out, size);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Vertical brush marks for the elevator's steel. */
export function brushedTexture() {
  const size = 256;
  const r = random(41);
  const line = Float32Array.from({ length: size }, r);
  const drift = tileNoise(8, 42);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = 255 * (0.8 + 0.07 * drift((x / size) * 8, (y / size) * 2) + 0.09 * line[x] + 0.04 * r());
      out.set([k, k, k, 255], (y * size + x) * 4);
    }
  }
  return dataTexture(out, size);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function canvasTexture(c, { srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

// ---------------------------------------------------------------- laptop

/** Where the parts sit in the laptop's texture. v runs down from the top, as on a canvas. */
export const LAPTOP_ART = {
  size: 1536, deckH: 1036 / 1536, lidTop: 1052 / 1536, lidScale: 0.45,
  glassUv: [0.7, 0.12], metalUv: [0.9, 0.12], // plain patches for black glass and bare metal
};

const KEY_ROWS = [
  [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1]), ['', 1]],
  [...'`1234567890-='].map((k) => [k, 1]).concat([['delete', 1.5]]),
  [['tab', 1.5], ...[...'QWERTYUIOP[]\\'].map((k) => [k, 1])],
  [['caps lock', 1.75], ...[..."ASDFGHJKL;'"].map((k) => [k, 1]), ['return', 1.75]],
  [['shift', 2.25], ...[...'ZXCVBNM,./'].map((k) => [k, 1]), ['shift', 2.25]],
  [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], ['', 5], ['command', 1.25], ['option', 1]],
];

/**
 * The open deck (keyboard, speaker holes, trackpad) and the back of the lid.
 * map: colour. mask: green is roughness, blue is metalness, and blue also marks what takes the body colour.
 */
export function laptopTextures(w, d) {
  const S = LAPTOP_ART.size;
  const k = S / w; // pixels per metre
  const [c, g] = canvas(S, S);
  const [m, q] = canvas(S / 2, S / 2);
  q.scale(0.5, 0.5);
  const ALU = 'rgb(0,118,240)';
  const KEY = 'rgb(0,150,0)';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, S, S);
  q.fillStyle = ALU;
  q.fillRect(0, 0, S, S);

  const area = (ctx, x, y, ww, hh, r) => { ctx.beginPath(); ctx.roundRect(x * k, y * k, ww * k, hh * k, r * k); };
  const kbW = 0.2805;
  const x0 = (w - kbW) / 2;
  const y0 = 0.0165;
  const pitch = 0.01925;
  const rowH = 0.0186;

  // The black well the keys sit in, with a bright lower lip where the milled edge catches the light.
  area(g, x0 - 0.0022, y0 - 0.0022, kbW + 0.0044, rowH * 6 + 0.0044, 0.0035);
  g.fillStyle = '#0b0b0d';
  g.fill();
  area(q, x0 - 0.0022, y0 - 0.0022, kbW + 0.0044, rowH * 6 + 0.0044, 0.0035);
  q.fillStyle = 'rgb(0,170,0)';
  q.fill();

  const key = (x, y, ww, hh, label) => {
    const gap = 0.00125;
    const shade = g.createLinearGradient(0, y * k, 0, (y + hh) * k);
    shade.addColorStop(0, '#2b2b2e');
    shade.addColorStop(0.14, '#1d1d20');
    shade.addColorStop(1, '#17171a');
    area(g, x + gap, y + gap, ww - 2 * gap, hh - 2 * gap, 0.0019);
    g.fillStyle = shade;
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.stroke();
    area(q, x + gap, y + gap, ww - 2 * gap, hh - 2 * gap, 0.0019);
    q.fillStyle = KEY;
    q.fill();
    if (!label) return;
    const word = label.length > 1;
    g.fillStyle = '#d9dadc';
    g.font = `${word ? 400 : 500} ${(word ? 0.0031 : 0.0056) * k}px ${FONT}`;
    g.textBaseline = 'middle';
    if (word) {
      const right = x > w / 2;
      g.textAlign = right ? 'right' : 'left';
      g.fillText(label, (right ? x + ww - 0.0032 : x + 0.0032) * k, (y + hh - 0.0045) * k);
    } else {
      g.textAlign = 'center';
      g.fillText(label, (x + ww / 2) * k, (y + hh / 2 + 0.0003) * k);
    }
  };
  KEY_ROWS.forEach((row, j) => {
    const units = row.reduce((s, [, u]) => s + u, 0);
    const arrows = j === 5 ? 3 * pitch : 0;
    const scale = (kbW - arrows) / units;
    let x = x0;
    for (const [label, u] of row) { key(x, y0 + j * rowH, u * scale, rowH, label); x += u * scale; }
    if (arrows) {
      const half = rowH / 2;
      const y = y0 + j * rowH;
      key(x, y + half, pitch, half, '');
      key(x + pitch, y, pitch, half, '');
      key(x + pitch, y + half, pitch, half, '');
      key(x + 2 * pitch, y + half, pitch, half, '');
    }
  });

  // Speaker holes on both sides of the keyboard.
  g.fillStyle = 'rgba(0,0,0,0.62)';
  for (const side of [0, 1]) {
    const from = side ? x0 + kbW + 0.006 : 0.0095;
    const to = side ? w - 0.0095 : x0 - 0.006;
    for (let y = y0; y < y0 + rowH * 6; y += 0.00165) for (let x = from; x < to; x += 0.00165) g.fillRect(x * k, y * k, 0.0008 * k, 0.0008 * k);
  }

  // Trackpad: one glass plate flush with the deck, so only its outline and polish show.
  const tw = 0.158;
  const th = 0.0965;
  const ty = y0 + rowH * 6 + 0.0082;
  area(g, (w - tw) / 2, ty, tw, th, 0.0042);
  g.fillStyle = 'rgba(238,240,243,1)';
  g.fill();
  g.lineWidth = 0.0005 * k;
  g.strokeStyle = 'rgba(0,0,0,0.42)';
  g.stroke();
  area(q, (w - tw) / 2, ty, tw, th, 0.0042);
  q.fillStyle = 'rgb(0,84,225)';
  q.fill();

  // Finger notch at the front edge.
  const lip = g.createLinearGradient(0, (d - 0.005) * k, 0, d * k);
  lip.addColorStop(0, 'rgba(0,0,0,0)');
  lip.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = lip;
  g.fillRect((w / 2 - 0.028) * k, (d - 0.005) * k, 0.056 * k, 0.005 * k);

  // Black display glass, for the bezel, the notch and the hinge.
  g.fillStyle = '#060607';
  g.fillRect(S * 0.6, S * 0.76, S * 0.2, S * 0.24);
  q.fillStyle = 'rgb(0,44,0)';
  q.fillRect(S * 0.6, S * 0.76, S * 0.2, S * 0.24);

  // Back of the lid: plain metal with a small mirror-like fruit mark.
  const lid = LAPTOP_ART.lidScale;
  const ox = (w / 2) * k * lid;
  const oy = LAPTOP_ART.lidTop * S + (d / 2) * k * lid;
  for (const [ctx, fill] of [[g, '#6d6f74'], [q, 'rgb(0,40,255)']]) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(k * lid * 0.021, -k * lid * 0.021); // the lid is seen from behind, so the mark is drawn upside down
    ctx.scale(1, -1);
    ctx.rotate(Math.PI);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, -0.42);
    ctx.bezierCurveTo(0.25, -0.62, 0.72, -0.6, 0.86, -0.22);
    ctx.bezierCurveTo(0.5, 0, 0.55, 0.5, 0.9, 0.62);
    ctx.bezierCurveTo(0.75, 1.02, 0.5, 1.3, 0.28, 1.18);
    ctx.bezierCurveTo(0.1, 1.08, -0.1, 1.08, -0.28, 1.18);
    ctx.bezierCurveTo(-0.62, 1.3, -1.0, 0.6, -0.95, 0.12);
    ctx.bezierCurveTo(-0.9, -0.5, -0.35, -0.66, 0, -0.42);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0.16, -0.76, 0.12, 0.27, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const map = canvasTexture(c);
  const mask = canvasTexture(m, { srgb: false });
  return { map, mask };
}

/** What an idle display shows before the lead puts something on it: a soft, dim blue-green field. */
export function idleScreenTexture() {
  const [c, g] = canvas(256, 160);
  const bg = g.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#0d2b33');
  bg.addColorStop(1, '#071418');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 160);
  return canvasTexture(c, { aniso: 1 });
}

// ---------------------------------------------------------------- corridor paintings

export const PAINTINGS = 3;

/** Three moody landscapes stacked in one texture, painted with ridges, haze and a lot of short strokes. */
export function paintingTexture() {
  const W = 640;
  const H = 400;
  const [c, g] = canvas(W, H * PAINTINGS);
  const scenes = [
    { sky: ['#4d5f66', '#9aa39a', '#cbbf9f'], hills: ['#7d8c88', '#55696a', '#33484a', '#182927'], water: true, seed: 5, sun: [0.68, 0.45] },
    { sky: ['#22303a', '#4e5f68', '#a78f74'], hills: ['#5d6a6d', '#3a4c4f', '#22342f', '#0f1d18'], water: false, seed: 12, sun: [0.3, 0.52] },
    { sky: ['#6b7a7a', '#aeb5a8', '#d9d2ba'], hills: ['#93a097', '#6c7f71', '#46604f', '#223a2b'], water: false, seed: 23, sun: [0.52, 0.4] },
  ];
  scenes.forEach((s, n) => {
    const r = random(s.seed);
    const wave = tileNoise(32, s.seed + 100);
    g.save();
    g.translate(0, n * H);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    const sky = g.createLinearGradient(0, 0, 0, H * 0.62);
    s.sky.forEach((col, i) => sky.addColorStop(i / 2, col));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * s.sun[0], H * s.sun[1], 4, W * s.sun[0], H * s.sun[1], W * 0.38);
    glow.addColorStop(0, 'rgba(255,240,205,0.75)');
    glow.addColorStop(1, 'rgba(255,235,200,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    // Cloud strokes follow slow bands of noise.
    for (let i = 0; i < 900; i++) {
      const x = r() * W;
      const y = r() * H * 0.55;
      const v = wave(x / 60, y / 14);
      if (v < 0.45) continue;
      g.globalAlpha = 0.05 + (v - 0.45) * 0.22;
      g.fillStyle = r() > 0.5 ? '#e9e4d2' : s.sky[0];
      g.beginPath();
      g.ellipse(x, y, 16 + r() * 40, 2 + r() * 5, (r() - 0.5) * 0.25, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    const ridge = (level, rough, k) => (x) => H * level - (wave(x / 130 + k * 7, k * 3.3) * 0.62 + wave(x / 34 + k * 11, k) * 0.24 + wave(x / 9, k * 5) * 0.09) * H * rough;
    s.hills.forEach((col, i) => {
      const top = ridge(0.62 + i * 0.105, 0.34 - i * 0.055, i + 1);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 3) g.lineTo(x, top(x));
      g.lineTo(W, H);
      g.fill();
      for (let j = 0; j < 520; j++) { // short strokes along the slope
        const x = r() * W;
        const y = top(x) + r() * r() * H * 0.22;
        g.globalAlpha = 0.09;
        g.fillStyle = r() > 0.55 ? '#dfe0cc' : '#0a1413';
        g.fillRect(x, y, 5 + r() * 18, 1 + r() * 2);
      }
      g.globalAlpha = 1;
      if (i >= 2) { // conifers on the near ridges
        g.fillStyle = s.hills[Math.min(3, i + 1)];
        for (let j = 0; j < (i === 2 ? 46 : 22); j++) {
          const x = r() * W;
          const h = (i === 2 ? 12 : 34) * (0.6 + r() * 0.8);
          const y = top(x) + 3;
          g.beginPath();
          g.moveTo(x, y - h);
          g.lineTo(x + h * 0.2, y);
          g.lineTo(x - h * 0.2, y);
          g.fill();
        }
      }
      if (i < 3) { // haze settles between the ridges
        const haze = g.createLinearGradient(0, H * (0.52 + i * 0.1), 0, H * (0.74 + i * 0.1));
        haze.addColorStop(0, 'rgba(214,214,196,0)');
        haze.addColorStop(1, `rgba(214,214,196,${0.42 - i * 0.12})`);
        g.fillStyle = haze;
        g.fillRect(0, 0, W, H);
      }
    });
    if (s.water) {
      const lake = g.createLinearGradient(0, H * 0.76, 0, H);
      lake.addColorStop(0, '#a9ac9a');
      lake.addColorStop(0.5, '#5c6d6c');
      lake.addColorStop(1, '#20312f');
      g.fillStyle = lake;
      g.fillRect(0, H * 0.79, W, H * 0.21);
      for (let j = 0; j < 260; j++) {
        g.globalAlpha = 0.13;
        g.fillStyle = r() > 0.5 ? '#ece6cf' : '#12201f';
        g.fillRect(r() * W, H * 0.79 + r() * H * 0.21, 20 + r() * 70, 1 + r() * 1.5);
      }
      g.globalAlpha = 1;
      g.fillStyle = '#0b1211'; // one small figure in a very large place
      g.fillRect(W * 0.31, H * 0.755, 4, 19);
      g.beginPath();
      g.arc(W * 0.31 + 2, H * 0.75, 3.2, 0, 7);
      g.fill();
    }
    // Old varnish: darker towards the frame.
    const age = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62);
    age.addColorStop(0, 'rgba(30,22,8,0)');
    age.addColorStop(1, 'rgba(30,22,8,0.5)');
    g.fillStyle = age;
    g.fillRect(0, 0, W, H);
    g.restore();
  });
  return canvasTexture(c);
}

// ---------------------------------------------------------------- signs

/** Shrink the type until the text fits, then cut it with an ellipsis as the last resort. */
function fit(g, text, max, size, weight, smallest) {
  let s = size;
  const set = () => { g.font = `${weight} ${s}px ${FONT}`; };
  set();
  while (s > smallest && g.measureText(text).width > max) { s -= 2; set(); }
  if (g.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && g.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export const SIGN = { w: 768, h: 224 };
export const BOARD = { w: 1280, h: 512 };

/** Door sign: near-black enamel, a room number and the name. */
export function drawSign(ctx, number, title) {
  const { w, h } = SIGN;
  ctx.fillStyle = '#0f1614';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fb8a4';
  ctx.font = `500 62px ${FONT}`;
  ctx.fillText(number, 44, h / 2 + 3);
  ctx.fillStyle = '#f3f6f2';
  // A long name goes on two lines, so it can still be read from down the corridor.
  const words = title.split(' ');
  ctx.font = `500 70px ${FONT}`;
  if (words.length > 1 && ctx.measureText(title).width > w - 196) {
    const wide = (n) => Math.max(ctx.measureText(words.slice(0, n).join(' ')).width, ctx.measureText(words.slice(n).join(' ')).width);
    const at = words.slice(1).map((_, i) => i + 1).reduce((a, b) => (wide(b) < wide(a) ? b : a));
    ctx.fillText(fit(ctx, words.slice(0, at).join(' '), w - 180, 82, 500, 48), 150, h / 2 - 42);
    ctx.fillText(fit(ctx, words.slice(at).join(' '), w - 180, 82, 500, 48), 150, h / 2 + 50);
    return;
  }
  ctx.fillText(fit(ctx, title, w - 196, 96, 500, 48), 150, h / 2 + 4);
}

/** Wall board inside the room: the same enamel as the door sign, with the name and what is going on. */
export function drawBoard(ctx, title, lines) {
  const { w, h } = BOARD;
  ctx.fillStyle = '#1a3527';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f1f5ef';
  ctx.fillText(fit(ctx, title, w - 140, 128, 600, 60), 70, 178);
  ctx.fillStyle = '#3f5b4b';
  ctx.fillRect(72, 222, w - 144, 3);
  // Two columns once there are more than three facts.
  const cols = lines.length > 3 ? 2 : 1;
  const colW = (w - 140) / cols;
  lines.slice(0, 6).forEach((line, i) => {
    const x = 72 + colW * (cols === 2 ? i % 2 : 0);
    const y = 304 + 76 * (cols === 2 ? Math.floor(i / 2) : i);
    ctx.fillStyle = '#b9cfc0';
    ctx.fillText(fit(ctx, line, colW - 30, 58, 400, 34), x, y);
  });
}

/** Floor indicator above the elevator doors. */
export function indicatorTexture() {
  const [c, g] = canvas(256, 96);
  g.fillStyle = '#080706';
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#ffb45c';
  g.beginPath();
  g.moveTo(66, 66);
  g.lineTo(44, 34);
  g.lineTo(88, 34);
  g.fill();
  g.font = `500 62px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('B4', 160, 51);
  return canvasTexture(c);
}

export function makePanelCanvas({ w, h }) {
  const [c, ctx] = canvas(w, h);
  return { ctx, texture: canvasTexture(c) };
}
